# Development discovery tool contracts

Status: development implementation; 2026-11-28. The user selected controlled public terms matched locally. No deployment, publication, source-rights clearance or independent security review is implied. This document records the implemented contract; a machine-readable operation and handoff registry and independent schema compatibility review remain outstanding.

## Scope and upstream evidence

The official [MyHealthfinder v4.0.1 specification](https://odphp.health.gov/modules/custom/myhf_api/src/yaml/hfapiv4.yaml) describes `GET /itemlist.json` with `type=topic` or `type=category` and language. It also documents a `categoryId` filter on `topicsearch.json`, but prior observations did not establish its behavior. This implementation calls only the fixed origin `https://odphp.health.gov`, path `/myhealthfinder/api/v4/itemlist.json`, and either `type=topic` or `type=category`, with `lang=en|es`. It does not pass a search term, category filter, arbitrary destination, raw conversation or demographic data upstream. Source content and titles remain publisher-owned. Publisher [terms](https://odphp.health.gov/our-work/national-health-initiatives/health-literacy/consumer-health-content/free-web-content/apis-developers/terms-use) and rights for every presentation surface remain an independent release gate.

Each invocation performs at most one read; no retries or application-managed user/session state. The existing provider adapter imposes an eight-second timeout, a 512 KiB decoded response cap, no redirects and a 10,000-item bound. Catalog paging is applied locally to a fresh upstream response, so subsequent pages can shift when the catalog changes. Upstream response type, duplicate IDs, locale, count and row shape are validated; failures are not reported as empty results.

## New tools, version 1.0.0 development contract

Runtime schemas are defined in [topicSchemas.js](../../solutions/myhealthfinder-mcp/src/contracts/topicSchemas.js), with strict objects. Defaults apply independently to each call.

| Tool | Input | Successful structured output | Semantics and limitations |
| --- | --- | --- | --- |
| `list_health_categories` | `language` (`en`/`es`, default `en`), `offset` (0–10000, default 0), `limit` (1–50, default 20) | `language`, `categories[]` (`categoryId`, `title`), `total`, `nextOffset` (integer or null). | Local paging over validated publisher category records. A category ID is not a topic ID. Browse only: category-to-topic lookup is not offered. |
| `search_health_topics` | `language` as above, `term` from the nine enumerated public navigation groups in [searchTerms.js](../../solutions/myhealthfinder-mcp/src/navigation/searchTerms.js), `offset` and `limit` as above. | `language`, `term`, `topics[]` (`topicId`, publisher `title`), `total`, `nextOffset`. | Locally joins primary/secondary app-authored classifications to the current publisher catalog. No free-text search, publisher category search or claim of completeness. Unclassified and newly published topics may be absent. IDs missing from the live catalog are excluded. |

Text results identify MyHealthfinder and link its logo. The search text says classifications may be incomplete; the category text states that category search is not available. The new tools also use the optional shared category/search widget at `ui://myhealthfinder/topics-v2.html`; text and structured results remain available to headless clients. The original topic tools now use the same versioned resource.

Both tools return an empty array and `total: 0` when a validated catalog has no matching records; they surface a tool error for invalid input, provider failure, timeout, rate limit or malformed provider data. Unknown terms and extra fields fail before any upstream call. Search terms and returned titles are public routing information, not personalized recommendations. The API and SDK's error and logging surfaces still require independent privacy review.

## Handoff and verification

For `search_health_topics` → `get_health_topic`, the agent selects one entry in `/topics`, passes its `/topicId` as `topicId`, and explicitly carries top-level `/language`; the consumer revalidates each field. Multiple candidates require a user/agent selection. Stop on empty, invalid input or upstream error. Each tool call is independent; this is a proposed version 1 handoff, not a validated machine-readable registry. Do not translate or silently switch languages.

`npm test` exercises provider allowlisting, local matching, current publisher titles, unknown terms, empty/failure semantics, category paging and malformed records, discovery, and the search-to-detail handoff with synthetic fixtures. Live category retrieval, category-filter semantics, current installed ChatGPT plugin behavior, source-rights approval, privacy/security review, distributed abuse controls and deployment are **NOT VERIFIED**. The historical local/live evidence in [solution profile](solution-profile.md) concerns earlier revisions.

Reference patterns: shared `AGENTS.md`, Tier 1 profile, `enewbold-mcp-tool-design`, `enewbold-third-party-saas-integration` and `enewbold-javascript-oop-scaffolding`. The folder split preserves the existing two tool schemas, local UI resource, stateless request model and source adapter limits. No Sites deployment or profile reclassification is asserted.
