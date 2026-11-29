import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { toNodeHandler } from "@modelcontextprotocol/node";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { TopicService } from "../../services/TopicService.js";
import { MyHealthfinderAdapter } from "../myhealthfinder/MyHealthfinderAdapter.js";
import { createTopicServer } from "../../app/createTopicServer.js";

const publicHost = "myhealthfinder.e-newbold.com";
const bodyBytes = 32 * 1024;
/** Accept direct loopback traffic and the user-selected Cloudflare hostname. */
function allowedRequest(request) {
  const port = request.socket.localPort;
  const host = request.headers.host?.toLowerCase();
  const hostAllowed = [
    "localhost",
    "127.0.0.1",
    `localhost:${port}`,
    `127.0.0.1:${port}`,
    publicHost,
    `${publicHost}:443`,
  ].includes(host);
  const origin = request.headers.origin;
  return (
    hostAllowed &&
    (origin === undefined ||
      [
        `http://localhost:${port}`,
        `http://127.0.0.1:${port}`,
        `https://${publicHost}`,
        "https://chatgpt.com",
      ].includes(origin))
  );
}

/** Build the local Node HTTP listener. Inject fetch for repeatable offline protocol tests. */
export function createTopicHttpServer({ fetchImpl = globalThis.fetch } = {}) {
  const service = new TopicService(new MyHealthfinderAdapter(fetchImpl));
  const handler = createMcpHandler(() => createTopicServer(service), {
    legacy: "stateless",
    maxRequestBodySize: bodyBytes,
    maxSubscriptions: 0,
  });
  const serveMcp = toNodeHandler(handler, { maxRequestBodySize: bodyBytes });
  let active = 0;
  let requests = 0;
  let windowStart = performance.now();
  const httpServer = createServer(
    {
      headersTimeout: 10_000,
      requestTimeout: 15_000,
      connectionsCheckingInterval: 1_000,
    },
    async (req, res) => {
      res.setHeader("Cache-Control", "no-store");
      if (!allowedRequest(req)) {
        res.writeHead(403).end();
        return;
      }
      if (req.url !== "/mcp") {
        res.writeHead(404).end();
        return;
      }
      if (req.method !== "POST") {
        res.writeHead(405, { Allow: "POST" }).end();
        return;
      }
      if (performance.now() - windowStart >= 60_000) {
        requests = 0;
        windowStart = performance.now();
      }
      if (active >= 16 || requests >= 120) {
        res.writeHead(429, { "Retry-After": "60" }).end();
        return;
      }
      active++;
      requests++;
      try {
        await serveMcp(req, res);
      } catch {
        if (!res.headersSent) res.writeHead(500);
        res.end();
      } finally {
        active--;
      }
    },
  );
  httpServer.once("close", () => {
    void handler.close();
  });
  return httpServer;
}
