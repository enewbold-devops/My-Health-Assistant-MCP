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

async function mount(t, initialState, hostCapabilities = { serverTools: {} }) {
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
  deliver({ id: 1, result: { protocolVersion: '2026-01-26', hostCapabilities } });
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

test('category card pages safely and starts a group search only after explicit selection', async t => {
  const widget = await mount(t);
  const doc = widget.dom.window.document;
  const categories = { structuredContent: { language: 'es', categories: [{ categoryId: '96', title: 'Categoría oficial' }], total: 2, nextOffset: 1 } };
  widget.deliver({ method: 'ui/notifications/tool-result', params: categories });
  await until(() => doc.querySelector('.mhf-category-row'));
  assert.equal(doc.querySelectorAll('.mhf-category-row button').length, 0);
  assert.match(doc.body.textContent, /búsqueda por categoría aún no está disponible/);
  const buttons = () => [...doc.querySelectorAll('.mhf-card button')];
  buttons().find(x => x.textContent === 'Ver más categorías').click();
  await until(() => widget.sent.some(x => x.method === 'tools/call'));
  const pageCall = widget.sent.find(x => x.method === 'tools/call');
  assert.deepEqual(JSON.parse(JSON.stringify(pageCall.params)), { name: 'list_health_categories', arguments: { language: 'es', offset: 1, limit: 1 } });
  assert.equal(doc.querySelector('[aria-busy]').getAttribute('aria-busy'), 'true');
  widget.deliver({ id: pageCall.id, result: { structuredContent: { language: 'es', categories: [{ categoryId: '97', title: 'Otra categoría' }], total: 2, nextOffset: null } } });
  await until(() => doc.querySelector('.mhf-category-row')?.textContent === 'Otra categoría');
  buttons().find(x => x.textContent === 'Explorar grupos de temas').click();
  await until(() => doc.querySelector('#category-group'));
  assert.equal(widget.sent.filter(x => x.method === 'tools/call').length, 1);
  const select = doc.querySelector('#category-group');
  select.value = 'healthy-living';
  select.dispatchEvent(new widget.dom.window.Event('change', { bubbles: true }));
  await until(() => !doc.querySelector('.mhf-search-form button[type=submit]').disabled);
  doc.querySelector('.mhf-search-form').dispatchEvent(new widget.dom.window.Event('submit', { bubbles: true, cancelable: true }));
  await until(() => widget.sent.filter(x => x.method === 'tools/call').length === 2);
  assert.deepEqual(JSON.parse(JSON.stringify(widget.sent.filter(x => x.method === 'tools/call')[1].params)), { name: 'search_health_topics', arguments: { language: 'es', term: 'healthy-living' } });
});

test('search card preserves result group and language when paging and opens a selected topic', async t => {
  const widget = await mount(t);
  const doc = widget.dom.window.document;
  const result = { structuredContent: { language: 'es', term: 'healthy-living', topics: [{ topicId: '527', title: 'Tema oficial' }], total: 2, nextOffset: 1 } };
  widget.deliver({ method: 'ui/notifications/tool-result', params: result });
  await until(() => doc.querySelector('#discovery-group'));
  assert.match(doc.body.textContent, /pueden estar incompletos/);
  const select = doc.querySelector('#discovery-group');
  select.value = 'mental-health';
  select.dispatchEvent(new widget.dom.window.Event('change', { bubbles: true }));
  await new Promise(resolve => setTimeout(resolve, 20));
  [...doc.querySelectorAll('.mhf-card button')].find(x => x.textContent === 'Ver más temas').click();
  await until(() => widget.sent.some(x => x.method === 'tools/call'));
  const page = widget.sent.find(x => x.method === 'tools/call');
  assert.deepEqual(JSON.parse(JSON.stringify(page.params)), { name: 'search_health_topics', arguments: { language: 'es', term: 'healthy-living', offset: 1, limit: 1 } });
  widget.deliver({ id: page.id, result: { structuredContent: { language: 'es', term: 'healthy-living', topics: [{ topicId: '25', title: 'Otro tema' }], total: 2, nextOffset: null } } });
  await until(() => doc.querySelector('.mhf-row')?.textContent.includes('Otro tema'));
  doc.querySelector('button.mhf-row').click();
  await until(() => widget.sent.filter(x => x.method === 'tools/call').length === 2);
  assert.deepEqual(JSON.parse(JSON.stringify(widget.sent.filter(x => x.method === 'tools/call')[1].params)), { name: 'get_health_topic', arguments: { topicId: '25', language: 'es' } });
});

test('search submit, failed retry and remount retain the last successful public result', async t => {
  const widget = await mount(t);
  const doc = widget.dom.window.document;
  const result = { structuredContent: { language: 'en', term: 'healthy-living', topics: [{ topicId: '25', title: 'Topic' }], total: 1, nextOffset: null } };
  widget.deliver({ method: 'ui/notifications/tool-result', params: result });
  await until(() => doc.querySelector('#discovery-group'));
  const select = doc.querySelector('#discovery-group');
  select.value = 'mental-health';
  select.dispatchEvent(new widget.dom.window.Event('change', { bubbles: true }));
  await new Promise(resolve => setTimeout(resolve, 20));
  doc.querySelector('.mhf-search-form').dispatchEvent(new widget.dom.window.Event('submit', { bubbles: true, cancelable: true }));
  await until(() => widget.sent.some(x => x.method === 'tools/call'));
  const first = widget.sent.find(x => x.method === 'tools/call');
  assert.deepEqual(JSON.parse(JSON.stringify(first.params)), { name: 'search_health_topics', arguments: { language: 'en', term: 'mental-health', offset: 0 } });
  widget.deliver({ id: first.id, result: { isError: true } });
  await until(() => doc.querySelector('[role="alert"] button'));
  assert.match(doc.body.textContent, /Topic/);
  doc.querySelector('[role="alert"] button').click();
  await until(() => widget.sent.filter(x => x.method === 'tools/call').length === 2);
  const retry = widget.sent.filter(x => x.method === 'tools/call')[1];
  assert.deepEqual(JSON.parse(JSON.stringify(retry.params)), JSON.parse(JSON.stringify(first.params)));
  widget.deliver({ id: retry.id, result: { structuredContent: { language: 'en', term: 'mental-health', topics: [], total: 0, nextOffset: null } } });
  await until(() => doc.body.textContent.includes('No topics were found'));
  await until(() => doc.activeElement === doc.querySelector('.mhf-card h2'));
  const restored = await mount(t, widget.snapshot());
  restored.deliver({ method: 'ui/notifications/tool-result', params: result });
  await until(() => restored.dom.window.document.body.textContent.includes('No topics were found'));
  assert.equal(restored.dom.window.document.querySelector('#discovery-group').value, 'mental-health');
});

test('a host without tool-call capability shows data and text guidance without live controls', async t => {
  const widget = await mount(t, undefined, {});
  const doc = widget.dom.window.document;
  widget.deliver({ method: 'ui/notifications/tool-result', params: { structuredContent: { language: 'en', term: 'healthy-aging', topics: [{ topicId: '25', title: 'Public title' }], total: 1, nextOffset: null } } });
  await until(() => doc.body.textContent.includes('Public title'));
  assert.equal(doc.querySelector('button.mhf-row'), null);
  assert.match(doc.body.textContent, /request another result in chat/i);
  assert.equal(widget.sent.filter(x => x.method === 'tools/call').length, 0);
});

test('category snapshot restores the public category view on remount', async t => {
  const first = await mount(t);
  const categories = { structuredContent: { language: 'es', categories: [{ categoryId: '96', title: 'Categoría oficial' }], total: 1, nextOffset: null } };
  first.deliver({ method: 'ui/notifications/tool-result', params: categories });
  await until(() => first.dom.window.document.querySelector('.mhf-category-row'));
  assert.match(first.snapshot().modelContent, /category page/);
  const restored = await mount(t, first.snapshot());
  restored.deliver({ method: 'ui/notifications/tool-result', params: catalog });
  await until(() => restored.dom.window.document.querySelector('.mhf-category-row'));
  assert.match(restored.dom.window.document.body.textContent, /Categoría oficial/);
  assert.doesNotMatch(restored.dom.window.document.body.textContent, /Tema oficial/);
});

test('a canceled search returns to the previous result with an explicit retry', async t => {
  const widget = await mount(t);
  const doc = widget.dom.window.document;
  widget.deliver({ method: 'ui/notifications/tool-result', params: { structuredContent: { language: 'en', term: 'healthy-aging', topics: [{ topicId: '25', title: 'Public title' }], total: 1, nextOffset: null } } });
  await until(() => doc.querySelector('button.mhf-row'));
  doc.querySelector('button.mhf-row').click();
  await until(() => widget.sent.some(x => x.method === 'tools/call'));
  widget.deliver({ method: 'ui/notifications/tool-cancelled' });
  await until(() => doc.querySelector('[role="alert"] button'));
  assert.match(doc.body.textContent, /Public title/);
  assert.equal(doc.querySelector('[aria-busy]').getAttribute('aria-busy'), 'false');
  doc.querySelector('[role="alert"] button').click();
  await until(() => widget.sent.filter(x => x.method === 'tools/call').length === 2);
  assert.deepEqual(JSON.parse(JSON.stringify(widget.sent.filter(x => x.method === 'tools/call')[1].params)), { name: 'get_health_topic', arguments: { topicId: '25', language: 'en' } });
});
