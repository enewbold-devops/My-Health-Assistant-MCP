import assert from 'node:assert/strict';
import test from 'node:test';
import { MyHealthfinderAdapter } from '../src/adapters/myhealthfinder/MyHealthfinderAdapter.js';

test('the provider adapter rejects unapproved operations and parameters before network access', async () => {
  let calls = 0;
  const adapter = new MyHealthfinderAdapter(() => { calls++; throw new Error('unexpected request'); });
  const attempts = [
    ['myhealthfinder', 'en', { age: 30 }],
    ['itemlist', 'en', { type: 'tool' }],
    ['itemlist', 'en', { type: 'topic', url: 'https://example.org' }],
    ['topicsearch', 'en', { keyword: 'private' }],
    ['topicsearch', 'en', { topicId: '527', categoryId: '1' }],
    ['topicsearch', 'en', { topicId: '0' }],
    ['topicsearch', 'fr', { topicId: '527' }],
    ['itemlist', 'en', null],
    ['itemlist', 'en', []]
  ];
  for (const args of attempts) await assert.rejects(adapter.request(...args), { code: 'INVALID_INPUT' });
  assert.equal(calls, 0);
});
