import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import { SEARCH_TERMS } from '../src/navigation/searchTerms.js';

async function createPreview(t) {
  const bundle = await build({ entryPoints: ['ui/design/preview.jsx'], bundle: true, write: false, format: 'iife', outdir: 'ui/design/build', loader: { '.jsx': 'jsx' } });
  const js = bundle.outputFiles.find(file => file.path.endsWith('.js')).text;
  const dom = new JSDOM(`<div id="root"></div><script>${js.replaceAll('</script', '<\\/script')}</script>`, { runScripts: 'dangerously', url: 'https://preview.example/' });
  t.after(() => dom.window.close());
  await until(() => dom.window.document.querySelector('.mhf-card'));
  return dom.window;
}
async function until(check) {
  for (let i = 0; i < 100; i++) { if (check()) return; await new Promise(resolve => setTimeout(resolve, 10)); }
  assert.fail('Preview did not reach expected state');
}
function select(win, selector, value) {
  const element = win.document.querySelector(selector);
  element.value = value;
  element.dispatchEvent(new win.Event('change', { bubbles: true }));
}

test('category preview keeps rows noninteractive and pages with a distinct topic-group action', async t => {
  const win = await createPreview(t);
  const doc = win.document;
  assert.equal(doc.querySelectorAll('.mhf-category-row').length, 3);
  assert.equal(doc.querySelectorAll('.mhf-category-row button').length, 0);
  assert.match(doc.querySelector('.mhf-discovery-note').textContent, /not available/);
  [...doc.querySelectorAll('.mhf-card button')].find(x => x.textContent === 'See more categories').click();
  await until(() => doc.querySelector('.mhf-category-row')?.textContent === 'Sample category D');
  [...doc.querySelectorAll('.mhf-card button')].find(x => x.textContent === 'Explore topic groups').click();
  await until(() => doc.querySelector('#category-group'));
  assert.equal(doc.querySelector('.mhf-search-form button[type=submit]').disabled, true);
  select(win, '#category-group', 'healthy-living');
  await until(() => !doc.querySelector('.mhf-search-form button[type=submit]').disabled);
  doc.querySelector('.mhf-search-form').dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
  await until(() => doc.querySelector('#discovery-group'));
  assert.deepEqual([...doc.querySelectorAll('#discovery-group option')].map(x => x.value).sort(), Object.keys(SEARCH_TERMS).sort());
});

test('search preview changes group, opens selection and supports Spanish and empty/error states', async t => {
  const win = await createPreview(t);
  const doc = win.document;
  [...doc.querySelectorAll('.preview-tabs button')].find(x => x.textContent === 'Topic search').click();
  await until(() => doc.querySelector('#discovery-group'));
  select(win, '#discovery-group', 'mental-health');
  doc.querySelector('.mhf-search-form').dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
  await until(() => doc.querySelector('.mhf-results-heading h3')?.textContent === 'Mental health');
  doc.querySelector('.mhf-row').click();
  await until(() => doc.querySelector('.mhf-card h2')?.textContent === 'Sample topic A');
  select(win, '#preview-language', 'es');
  await until(() => doc.querySelector('.mhf-card h2')?.textContent === 'Encuentre temas de salud');
  assert.match(doc.querySelector('.mhf-discovery-note').textContent, /incompletos/);
  select(win, '#preview-state', 'empty');
  await until(() => doc.querySelector('.mhf-card')?.textContent.includes('No se encontraron temas'));
  select(win, '#preview-state', 'error');
  await until(() => doc.querySelector('[role="alert"]'));
  assert.match(doc.querySelector('[role="alert"]').textContent, /Inténtelo/);
});
