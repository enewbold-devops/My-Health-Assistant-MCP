import {
  listInput,
  topicInput,
  listOutput,
  topicOutput,
  searchInput,
  searchOutput,
  categoryOutput,
  relatedOutput,
} from "../contracts/topicSchemas.js";

/**
 * MCP annotations for public, read-only operations.
 */
const annotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};

/**
 * Approved public-facing error messages.
 */
const publicErrors = new Map([
  ["INVALID_INPUT", "Check the topic ID, language and paging arguments."],
  ["UPSTREAM_TIMEOUT", "MyHealthfinder did not respond in time."],
  ["RATE_LIMITED", "MyHealthfinder is busy. Try again later."],
  ["UPSTREAM_FAILURE", "MyHealthfinder is temporarily unavailable."],
  ["INVALID_UPSTREAM", "The publisher returned an unverifiable response."],
]);

/**
 * Format a public service result or a stable MCP tool error.
 *
 * @param {Function} operation Service operation to execute.
 * @returns {Promise<Object>} MCP tool result.
 */
async function runTool(operation) {
  try {
    const result = await operation();

    return {
      structuredContent: result,
      content: [
        {
          type: "text",
          text: JSON.stringify(result),
        },
      ],
    };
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
      _meta: {
        errorCode: code,
      },
    };
  }
}

/**
 * Register public MyHealthfinder topic tools.
 *
 * @param {Object} server MCP server instance.
 * @param {Object} service Injected topic service.
 */
export function registerTopicTools(server, service) {
  server.registerTool(
    "list_health_topics",
    {
      title: "List health topics",
      description:
        "Browse a page of official MyHealthfinder topic IDs and titles in English or Spanish. Start at offset 0. Use nextOffset for pagination and pass the selected topic ID and language to get_health_topic.",
      inputSchema: listInput,
      outputSchema: listOutput,
      annotations,
    },
    (input) => runTool(() => service.list(input)),
  );

  server.registerTool(
    "get_health_topic",
    {
      title: "Get a health topic",
      description:
        "Retrieve the title, official article link and publisher update date for a MyHealthfinder topic by ID in the requested language. An unavailable topic returns not_found for that language.",
      inputSchema: topicInput,
      outputSchema: topicOutput,
      annotations,
    },
    (input) => runTool(() => service.get(input)),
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
    },
    (input) => runTool(() => service.listCategories(input)),
  );

  server.registerTool(
    "get_related_health_topics",
    {
      title: "Find related MyHealthfinder topics",
      description:
        "List up to ten publisher-related topics for one official topic ID and language. Pass one explicitly selected result's topicId and language to get_health_topic to open it.",
      inputSchema: topicInput,
      outputSchema: relatedOutput,
      annotations,
    },
    (input) => runTool(() => service.getRelated(input)),
  );

  server.registerTool(
    "search_health_topics",
    {
      title: "Find topics by public navigation group",
      description:
        "Find current official topic titles using supported public navigation groups. Matching uses locally curated classifications and can be incomplete. It is not publisher category or full-text search. Pass the selected topicId and language to get_health_topic. Never provide personal information.",
      inputSchema: searchInput,
      outputSchema: searchOutput,
      annotations,
    },
    (input) => runTool(() => service.search(input)),
  );
}
