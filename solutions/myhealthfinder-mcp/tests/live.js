import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { createTopicHttpServer } from '../src/adapters/node/server.js';

test('the Node MCP server reads the live MyHealthfinder API', async t => {
  const server = createTopicHttpServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = new URL(`http://127.0.0.1:${server.address().port}/mcp`);
  const client = new Client({ name: 'myhealthfinder-live-smoke', version: '1.0.0' }, {
    versionNegotiation: { mode: 'legacy' },
  });
  t.after(async () => {
    await client.close();
    await new Promise(resolve => {
      server.close(resolve);
      server.closeAllConnections();
    });
  });
  await client.connect(new StreamableHTTPClientTransport(url));

  async function call(name, args) {
    const result = await client.callTool({ name, arguments: args });
    assert.ok(!result.isError, `${name} failed: ${result._meta?.errorCode ?? result.content[0]?.text}`);
    assert.ok(result.structuredContent, `${name} returned no structured content`);
    return result.structuredContent;
  }

  const [catalog, categories, search] = await Promise.all([
    call('list_health_topics', { language: 'es', limit: 1 }),
    call('list_health_categories', { language: 'en', limit: 1 }),
    call('search_health_topics', { language: 'en', term: 'disease-prevention', limit: 1 }),
  ]);
  assert.equal(catalog.topics.length, 1);
  assert.equal(categories.categories.length, 1);
  assert.equal(search.topics.length, 1);

  const { topicId } = catalog.topics[0];
  const article = await call('get_health_topic', { language: catalog.language, topicId });
  assert.equal(article.status, 'found');
  assert.equal(article.topicId, topicId);
  assert.equal(article.language, 'es');
  assert.equal(new URL(article.sourceUrl).origin, 'https://odphp.health.gov');
  assert.ok(Number.isFinite(Date.parse(article.lastUpdated)));
  const related = await call('get_related_health_topics', { topicId: '527', language: 'es' });
  assert.equal(related.status, 'found');
  assert.equal(related.language, 'es');
  assert.equal(related.topicId, '527');
  assert.ok(related.topics.length <= 10);
});
