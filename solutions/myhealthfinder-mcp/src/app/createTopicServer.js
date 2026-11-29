import { McpServer } from "@modelcontextprotocol/server";
import { registerTopicTools } from "../tools/topicTools.js";
//import { registerTopicView } from '../presentation/topics.js';

/** Create a fresh MCP instance for each exchange. Only the public topic service is shared. */
export function createTopicServer(service, html) {
  const server = new McpServer(
    { name: "myhealthfinder", title: "MyHealthfinder", version: "1.0.0" },
    {
      instructions:
        "Browse public MyHealthfinder topics and categories in English or Spanish. Search topics using controlled public navigation groups; these are not publisher categories and can be incomplete. Pass the official topicId and requested language into get_health_topic. Use the publisher view or official link for article text. Ask before switching languages when a translation is unavailable.",
      maxToolInputElements: 8,
      capabilities: {
        tools: { listChanged: false },
        resources: { listChanged: false },
      },
    },
  );
  registerTopicTools(server, service);
  //registerTopicView(server, html);
  return server;
}
