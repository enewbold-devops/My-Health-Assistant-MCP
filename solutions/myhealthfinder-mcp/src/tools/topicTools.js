import {
  listInput,
  topicInput,
  listOutput,
  topicOutput,
  searchInput,
  searchOutput,
  categoryOutput,
} from "../contracts/topicSchemas.js";
import {
  presentList,
  presentTopic,
  presentSearch,
  presentCategories,
  topicToolMeta,
} from "../presentation/topics.js";

const annotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
const publicErrors = new Map([
  ["INVALID_INPUT", "Check the topic ID, language and paging arguments."],
  ["UPSTREAM_TIMEOUT", "MyHealthfinder did not respond in time."],
  ["RATE_LIMITED", "MyHealthfinder is busy. Try again later."],
  ["UPSTREAM_FAILURE", "MyHealthfinder is temporarily unavailable."],
  ["INVALID_UPSTREAM", "The publisher returned an unverifiable response."],
]);

/** Keep transport failures and upstream diagnostics out of tool results. */
async function runTool(operation) {
  try {
    return await operation();
  } catch (error) {
    const code = publicErrors.has(error?.code) ? error.code : "INTERNAL_ERROR";
    return {
      isError: true,
      content: [
        {
          type: "text",
          text:
            publicErrors.get(code) ??
            "The topic service could not complete this request.",
        },
      ],
      _meta: { errorCode: code },
    };
  }
}

/** Register the established read-only topic tools. */
export function registerTopicTools(server, service) {
  server.registerTool(
    "list_health_topics",
    {
      title: "List health topics",
      description:
        "Browse a page of official MyHealthfinder topic IDs and titles in English or Spanish. Start at offset 0. Use nextOffset for the next page, and pass the chosen ID and language to get_health_topic.",
      inputSchema: listInput,
      outputSchema: listOutput,
      annotations,
      _meta: topicToolMeta,
    },
    (input) => runTool(async () => presentList(await service.list(input))),
  );

  server.registerTool(
    "get_health_topic",
    {
      title: "Get a health topic",
      description:
        "Open one official MyHealthfinder topic by ID in the requested language. Use the source link or view for the article, publisher attribution, and last update. An unavailable topic returns not_found for that language.",
      inputSchema: topicInput,
      outputSchema: topicOutput,
      annotations,
      _meta: topicToolMeta,
    },
    (input) => runTool(async () => presentTopic(await service.get(input))),
  );
  server.registerTool(
    "list_health_categories",
    {
      title: "List health categories",
      description:
        "Browse official MyHealthfinder categories in English or Spanish. Category-to-topic lookup is not yet available. Use offset for local paging.",
      inputSchema: listInput,
      outputSchema: categoryOutput,
      annotations,
      _meta: topicToolMeta,
    },
    (input) =>
      runTool(async () =>
        presentCategories(await service.listCategories(input)),
      ),
  );
  server.registerTool(
    "search_health_topics",
    {
      title: "Find topics by public navigation group",
      description:
        "Find current official topic titles using one of the supported public navigation groups. Matching uses locally curated classifications and can be incomplete; it is not publisher category or full-text search. Select a result and pass its topicId and language to get_health_topic. Never provide personal information.",
      inputSchema: searchInput,
      outputSchema: searchOutput,
      annotations,
      _meta: topicToolMeta,
    },
    (input) => runTool(async () => presentSearch(await service.search(input))),
  );
}
