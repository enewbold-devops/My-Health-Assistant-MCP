import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { createTopicHttpServer } from '../src/adapters/node/server.js';

async function listen(t, fetchImpl) {
  const server = createTopicHttpServer({ fetchImpl });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => {
    server.close(resolve);
    server.closeAllConnections();
  }));
  return new URL(`http://127.0.0.1:${server.address().port}/mcp`);
}

async function connect(t, url, mode = 'legacy') {
  const client = new Client({ name: 'protocol-test', version: '1.0.0' }, {
    versionNegotiation: { mode },
  });
  await client.connect(new StreamableHTTPClientTransport(url));
  t.after(() => client.close());
  return client;
}

function call(client, name, args = {}) {
  return client.callTool({ name, arguments: args });
}

function fixture(url) {
  const language = url.searchParams.get('lang');
  const spanish = language === 'es';
  const result = { Error: 'False', Language: spanish ? 'Spanish' : 'English', Total: 1 };
  const topic = { Id: '25', Type: 'Topic', Title: spanish ? 'Tema oficial' : 'Official topic' };

  if (url.pathname.endsWith('itemlist.json')) {
    const category = { Id: '10', Type: 'Category', Title: spanish ? 'Categoría oficial' : 'Official category' };
    result.Items = { Item: [url.searchParams.get('type') === 'category' ? category : topic] };
  } else if (url.searchParams.get('topicId') === '30602' && spanish) {
    result.Total = 0;
  } else {
    const articlePrefix = spanish ? '/espanol/myhealthfinder/' : '/myhealthfinder/';
    result.Resources = { Resource: [{
      ...topic,
      AccessibleVersion: `${url.origin}${articlePrefix}official-topic`,
      LastUpdate: '1700000000',
      Sections: { section: [{ Content: '<p>Publisher article body</p>' }] },
    }] };
  }
  return Response.json({ Result: result });
}

test('discovers four tools and routes catalog, categories, search and article to the publisher', async t => {
  const requests = [];
  const url = await listen(t, (upstream, options) => {
    requests.push(upstream);
    assert.equal(upstream.origin, 'https://odphp.health.gov');
    assert.equal(options.method, 'GET');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    return fixture(upstream);
  });
  const legacyClient = await connect(t, url);
  const modernClient = await connect(t, url, { pin: '2026-07-28' });
  const { tools } = await legacyClient.listTools();
  assert.deepEqual(tools.map(tool => tool.name).sort(), [
    'get_health_topic', 'list_health_categories', 'list_health_topics', 'search_health_topics',
  ]);
  assert.equal(requests.length, 0);

  const [catalog, categories, search] = await Promise.all([
    call(legacyClient, 'list_health_topics', { language: 'es', limit: 1 }),
    call(legacyClient, 'list_health_categories', { language: 'es' }),
    call(modernClient, 'search_health_topics', { term: 'disease-prevention' }),
  ]);
  assert.equal(catalog.structuredContent.topics[0].title, 'Tema oficial');
  assert.deepEqual(categories.structuredContent.categories, [{ categoryId: '10', title: 'Categoría oficial' }]);
  assert.deepEqual(search.structuredContent.topics, [{ topicId: '25', title: 'Official topic' }]);

  const results = await Promise.all([catalog, search].map(({ structuredContent }) =>
    call(modernClient, 'get_health_topic', {
      language: structuredContent.language,
      topicId: structuredContent.topics[0].topicId,
    }),
  ));
  assert.deepEqual(results[0].structuredContent, {
    language: 'es',
    topicId: '25',
    status: 'found',
    title: 'Tema oficial',
    sourceUrl: 'https://odphp.health.gov/espanol/myhealthfinder/official-topic',
    lastUpdated: '2023-11-14T22:13:20.000Z',
  });
  assert.equal(results[1].structuredContent.status, 'found');
  assert.equal(results[1].structuredContent.language, 'en');
  assert.doesNotMatch(JSON.stringify(results), /Publisher article body|sections/);
  const apiRoot = '/myhealthfinder/api/v4/';
  assert.deepEqual(requests.map(request => request.pathname + request.search).sort(), [
    `${apiRoot}itemlist.json?type=category&lang=es`,
    `${apiRoot}itemlist.json?type=topic&lang=en`,
    `${apiRoot}itemlist.json?type=topic&lang=es`,
    `${apiRoot}topicsearch.json?topicId=25&lang=en`,
    `${apiRoot}topicsearch.json?topicId=25&lang=es`,
  ]);
});

test('rejects invalid arguments before egress and preserves a missing translation', async t => {
  const requests = [];
  const url = await listen(t, upstream => {
    requests.push(upstream);
    return fixture(upstream);
  });
  const client = await connect(t, url);
  for (const [name, args] of [
    ['list_health_topics', { language: 'fr' }],
    ['list_health_categories', { limit: 51 }],
    ['search_health_topics', { term: 'unapproved search string' }],
    ['get_health_topic', { topicId: 'https://example.com' }],
  ]) {
    assert.equal((await call(client, name, args)).isError, true);
  }
  assert.equal(requests.length, 0);
  const missing = await call(client, 'get_health_topic', { language: 'es', topicId: '30602' });
  assert.deepEqual(missing.structuredContent, { language: 'es', topicId: '30602', status: 'not_found' });
  assert.equal(requests.length, 1);
  assert.equal(requests[0].searchParams.get('lang'), 'es');
});

test('returns stable errors for upstream failures and recovers on a later call', async t => {
  const responses = [
    () => new Response('upstream diagnostic', { status: 503 }),
    () => new Response(null, { status: 429 }),
    () => Response.redirect('https://example.com'),
    () => Response.json({ Result: { Language: 'Spanish', Error: 'False', Total: 0 } }),
    () => new Response(' '.repeat(512 * 1024 + 1), { headers: { 'content-type': 'application/json' } }),
    () => { throw new DOMException('upstream diagnostic', 'TimeoutError'); },
    () => { throw new TypeError('upstream diagnostic'); },
    fixture,
  ];
  const url = await listen(t, upstream => responses.shift()(upstream));
  const client = await connect(t, url);
  for (const code of [
    'UPSTREAM_FAILURE', 'RATE_LIMITED', 'INVALID_UPSTREAM', 'INVALID_UPSTREAM',
    'INVALID_UPSTREAM', 'UPSTREAM_TIMEOUT', 'UPSTREAM_FAILURE',
  ]) {
    const result = await call(client, 'list_health_topics');
    assert.equal(result.isError, true);
    assert.equal(result._meta.errorCode, code);
    assert.doesNotMatch(JSON.stringify(result), /upstream diagnostic|example\.com/);
  }
  const recovered = await call(client, 'list_health_topics');
  assert.equal(recovered.structuredContent.total, 1);
});
