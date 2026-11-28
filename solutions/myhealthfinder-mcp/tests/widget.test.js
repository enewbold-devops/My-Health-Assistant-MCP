import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const html = readFileSync(new URL('../ui/topics.html', import.meta.url), 'utf8');
const catalog = { structuredContent: { language: 'es', topics: [{ topicId: '527', title: 'Tema oficial' }], total: 2, nextOffset: 1 } };
const detail = { structuredContent: { language: 'es', topicId: '527', status: 'found', title: 'Artículo oficial', sourceUrl: 'https://odphp.health.gov/myhealthfinder/example', lastUpdated: '2026-06-11T12:00:00.000Z' }, _meta: { article: [{ title: 'Consejos', nodes: [{ tag: 'p', children: ['Texto del editor.'] }, { tag: 'script', children: ['not displayed'] }] }] } };

async function until(check) {
  for (let i = 0; i < 100; i++) { if (check()) return; await new Promise(resolve => setTimeout(resolve, 10)); }
  assert.fail('UI did not reach expected state');
}

async function mount(t, initialState) {
  const sent = [];
  let snapshot = initialState;
  const parent = { postMessage: message => sent.push(message) };
  const dom = new JSDOM(html, { url: 'https://widget.example/', runScripts: 'dangerously', beforeParse(window) {
    Object.defineProperty(window, 'parent', { value: parent });
    window.openai = { widgetState: initialState, setWidgetState: value => { snapshot = value; } };
    window.ResizeObserver = class { observe() {} disconnect() {} };
  } });
  t.after(() => dom.window.close());
  const deliver = message => dom.window.dispatchEvent(new dom.window.MessageEvent('message', { data: { jsonrpc: '2.0', ...message }, source: parent, origin: 'https://host.example' }));
  await until(() => sent.some(x => x.method === 'ui/initialize'));
  deliver({ id: 1, result: { protocolVersion: '2026-01-26', hostCapabilities: { serverTools: {} } } });
  await until(() => sent.some(x => x.method === 'ui/notifications/initialized'));
  return { dom, sent, deliver, snapshot: () => snapshot };
}

test('catalog selection renders publisher article and restores the selected result on remount', async t => {
  const first = await mount(t);
  first.deliver({ method: 'ui/notifications/tool-result', params: catalog });
  await until(() => first.dom.window.document.querySelector('.mhf-row'));
  const doc = first.dom.window.document;
  assert.equal(doc.querySelector('img').alt, 'MyHealthfinder');
  assert.equal(doc.querySelector('img').closest('a').href, 'https://odphp.health.gov/myhealthfinder');
  doc.querySelector('.mhf-row').click();
  await until(() => first.sent.some(x => x.method === 'tools/call'));
  const call = first.sent.find(x => x.method === 'tools/call');
  assert.deepEqual(JSON.parse(JSON.stringify(call.params)), { name: 'get_health_topic', arguments: { topicId: '527', language: 'es' } });
  first.deliver({ id: call.id, result: detail });
  await until(() => doc.querySelector('article')?.textContent.includes('Texto del editor.'));
  assert.ok(!doc.querySelector('article').textContent.includes('not displayed'));
  assert.match(first.snapshot().modelContent, /527.*es/);
  assert.equal(first.snapshot().privateContent.result.structuredContent.title, 'Artículo oficial');
  const restored = await mount(t, first.snapshot());
  restored.deliver({ method: 'ui/notifications/tool-result', params: catalog });
  await until(() => restored.dom.window.document.querySelector('article'));
  assert.match(restored.dom.window.document.body.textContent, /Artículo oficial/);
  assert.doesNotMatch(restored.dom.window.document.body.textContent, /Tema oficial/);
});

test('missing Spanish translation is changed only by an explicit choice', async t => {
  const widget = await mount(t);
  widget.deliver({ method: 'ui/notifications/tool-result', params: { structuredContent: { language: 'es', topicId: '30602', status: 'not_found' } } });
  await until(() => widget.dom.window.document.querySelector('.mhf-button'));
  assert.equal(widget.sent.filter(x => x.method === 'tools/call').length, 0);
  widget.dom.window.document.querySelector('.mhf-button').click();
  await until(() => widget.sent.some(x => x.method === 'tools/call'));
  assert.equal(widget.sent.find(x => x.method === 'tools/call').params.arguments.language, 'en');
});

test('pagination uses the supplied offset and a failed call keeps the previous card usable', async t => {
  const widget = await mount(t);
  widget.deliver({ method: 'ui/notifications/tool-result', params: catalog });
  await until(() => widget.dom.window.document.querySelector('.mhf-button'));
  widget.dom.window.document.querySelector('.mhf-button').click();
  await until(() => widget.sent.some(x => x.method === 'tools/call'));
  const call = widget.sent.find(x => x.method === 'tools/call');
  assert.deepEqual(JSON.parse(JSON.stringify(call.params)), { name: 'list_health_topics', arguments: { language: 'es', offset: 1, limit: 1 } });
  widget.deliver({ id: call.id, result: { isError: true, content: [{ type: 'text', text: 'unavailable' }] } });
  await until(() => widget.dom.window.document.querySelector('[role="alert"]'));
  assert.match(widget.dom.window.document.body.textContent, /Tema oficial/);
  assert.ok(widget.dom.window.document.querySelector('button.mhf-row'));
  assert.equal(widget.snapshot().privateContent.result.structuredContent.topics[0].topicId, '527');
});
