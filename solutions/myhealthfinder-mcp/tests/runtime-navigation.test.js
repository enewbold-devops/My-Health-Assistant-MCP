import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { z } from 'zod';
import * as schemas from '../src/contracts/topicSchemas.js';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const registryText = read('contracts/api-orchestration-registry.json');
const registry = JSON.parse(registryText);
const navigation = JSON.parse(read('contracts/runtime-navigation.json'));
const runtimeSchemas = new Map([
  ['list_health_topics', [schemas.listInput, schemas.listOutput]],
  ['list_health_categories', [schemas.listInput, schemas.categoryOutput]],
  ['search_health_topics', [schemas.searchInput, schemas.searchOutput]],
  ['get_health_topic', [schemas.topicInput, schemas.topicOutput]],
  ['get_related_health_topics', [schemas.topicInput, schemas.relatedOutput]],
]);

test('the approved registry matches the shipped tool schemas and packaged skill routes', () => {
  const hash = createHash('sha256').update(registryText).digest('hex');
  assert.equal(registry.status, 'approved');
  assert.equal(navigation.status, 'approved');
  assert.equal(navigation.contractRegistryRevision, `sha256:${hash}`);
  const ids = collection => collection.map(item => item.id).sort();
  assert.deepEqual(ids(registry.tools), [...runtimeSchemas.keys()].sort());
  assert.deepEqual(ids(navigation.routes), ids(registry.intents));

  for (const tool of registry.tools) {
    const [input, output] = runtimeSchemas.get(tool.id);
    assert.deepEqual(tool.inputSchema, z.toJSONSchema(input, { io: 'input' }));
    assert.deepEqual(tool.outputSchema, z.toJSONSchema(output));
  }

  const skills = readdirSync(new URL('plugin/skills/', root), { withFileTypes: true })
    .filter(file => file.isDirectory()).map(file => file.name).sort();
  assert.deepEqual(skills, [...new Set(navigation.routes.map(route => route.skillId))].sort());
  const plugin = JSON.parse(read('plugin/plugin.json'));
  const mcp = JSON.parse(read('plugin/mcp.json'));
  const server = mcp.mcpServers[plugin.name];
  assert.equal(server.type, 'streamable-http');
  assert.equal(new URL(server.url).protocol, 'https:');
  assert.equal(new URL(server.url).pathname, '/mcp');

  const tools = new Map(registry.tools.map(tool => [tool.id, tool]));
  const intents = new Map(registry.intents.map(intent => [intent.id, intent]));
  const handoffs = new Map(registry.handoffs.map(handoff => [handoff.id, handoff]));
  for (const route of navigation.routes) {
    const skill = read(`plugin/skills/${route.skillId}/SKILL.md`);
    assert.ok(skill.startsWith(`---\nname: ${route.skillId}\ndescription: `));
    assert.equal(route.skillVersion, plugin.version);
    const intent = intents.get(route.intent);
    assert.deepEqual(route.steps.map(step => step.toolId), intent.toolIds);
    assert.equal(route.maxToolCalls, intent.maxSteps);
    assert.equal(route.maxUpstreamCalls, intent.maxUpstreamCalls);
    assert.equal(new Set(intent.toolIds).size, intent.toolIds.length);
    assert.ok(route.steps.length <= route.maxToolCalls && route.steps.length <= route.maxUpstreamCalls);

    for (const [index, step] of route.steps.entries()) {
      assert.equal(step.toolVersion, tools.get(step.toolId).version);
      assert.ok(skill.includes(`\`${step.toolId}\``));
      if (index === 0) {
        assert.equal(step.inputFrom, 'user');
        assert.equal(step.handoffId, null);
        continue;
      }
      assert.equal(step.inputFrom, 'handoff');
      const handoff = handoffs.get(step.handoffId);
      const previous = route.steps[index - 1];
      assert.deepEqual(handoff.producer, { toolId: previous.toolId, version: previous.toolVersion });
      assert.deepEqual(handoff.consumer, { toolId: step.toolId, version: step.toolVersion });
    }
  }
});
