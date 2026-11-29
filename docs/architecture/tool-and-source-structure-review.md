# MCP tool roadmap and source structure review

Draft for review, 2026-11-28. Baseline: `develop` at `04d3447`; shared reference at `be58f6c`. This is a design proposal, not approval to expose new operations. The existing [development readiness record](solution-profile.md) remains the source for prior observations and release gates.

## Current implementation

- `list_health_topics` retrieves a localized live catalog, validates it, adds optional static skill routing metadata, and pages locally. `get_health_topic` independently retrieves and validates a selected localized ID. The client carries the ID and language explicitly.
- `src/domain.js` combines validation, publisher HTTP and response handling, catalog pagination, registry lookup and topic mapping. `src/server.js` combines MCP schemas/registration, error mapping and Node HTTP hosting. `src/presentation.js` produces both model-facing results and an MCP Apps resource. `ui/src` contains the React card and bridge. The application uses native ESM, dependency-injected fetch and offline fixtures.
- Article sections are returned only in component metadata; headless clients receive source metadata and a link. The registry contains proposed classifications and examples, not installed runtime skills. UI widget state is optional client presentation state; requests do not depend on server session state.
- Earlier installed-plugin evidence applies to commit `39e9921`. The current React integration has offline verification but its actual target-client rendering, accessibility, live publisher retrieval and release gates are not established by those earlier results.

## Findings to address before expanding

1. **Contract and rights:** Preserve the official source link, logo/attribution and date across surfaces. The [publisher terms](https://odphp.health.gov/our-work/national-health-initiatives/health-literacy/consumer-health-content/free-web-content/apis-developers/terms-use) say not to alter content; the current inert projection deliberately drops or changes some markup, media and off-origin links. Determine whether that projection and generated conversational content satisfy the terms; a link to the original is useful but is not itself a rights determination. Review the previously observed translated-title attribution issue. Owner: product/rights and security.
2. **Contract evolution:** There is no solution-level API-operation/handoff registry with independently versioned schemas. `get_health_topic` presently discards upstream related items, so they cannot be reused from its public output without changing that contract. Design and validate any new producer/consumer mapping first; do not silently add required fields or infer compatibility. Owner: architect.
3. **Privacy and policy:** The current narrow ID, language and paging inputs avoid free-text queries. A keyword can contain sensitive health or identifying details even if short. Choose an approved, non-sensitive query model and enforce it at the server boundary; never forward raw chat. No length limit can guarantee detection of sensitive data. Owner: product and security.
4. **Host behavior and reliability:** Node-specific HTTP and filesystem resource loading are mixed with MCP assembly, and rate limits are per process. Separate host concerns before claiming portability; verify distributed abuse controls, the intended host, client bridge, CSP and access independently. Local fixtures and a prior plugin test do not prove the current artifact works in the installed client. Owner: engineering and verification.
5. **Freshness:** Offset paging fetches a fresh catalog each time. A changing order can cause duplicates or omissions between pages; document this limitation or design a bounded, stateless continuation approach after source behavior is established. Static aliases and skill metadata can lag current publisher content. Owner: architect.

## Proposed tool sequence

The official [v4.0.1 specification](https://odphp.health.gov/modules/custom/myhf_api/src/yaml/hfapiv4.yaml) describes `GET /itemlist.json` with `type=category`, `GET /topicsearch.json` with `categoryId` or `keyword`, and topic `RelatedItems`. These are documented capabilities, not approved operations or evidence that this server supports them. Its response schemas and field constraints still require comparison with approved observations and fixtures. The existing profile records a category-filter query echo that did not establish whether filtering or parent-category expansion worked.

| Priority | Proposed capability | Contract sketch and handoff | Remaining decisions |
| --- | --- | --- | --- |
| 0 | Stabilize existing two tools | Preserve v1 schemas, one request per invocation, no silent language fallback and explicit ID/language transfer. Validate outputs and presentation behavior in target clients. | Rights, verification, contract registry, current UI acceptance and release controls. |
| 1 | `list_health_categories` | Input: `language` and bounded local `offset`/`limit`. Proposed output: localized official category IDs/titles, `total`, `nextOffset`, and source provenance. Upstream: fixed `itemlist.json`, `type=category`. | Verify row type, ID/parent semantics, locale behavior, bounds and errors. Categories alone cannot open topic detail: provide the category-to-topic search handoff in the same usable milestone, or clearly label it browse-only. |
| 2 | `search_health_topics` | Proposed mutually exclusive modes: a selected `categoryId`, or an explicitly approved public topic term/alias; output bounded official topic IDs/titles, language, provenance and continuation. A selected result hands its `topicId` and same `language` to existing `get_health_topic`. | Choose local title/alias matching over live catalog versus upstream keyword search; define allowed inputs, matching completeness, ranking, freshness, privacy and errors. Verify category filter semantics without assuming hierarchy. Never send raw conversation. |
| 3 | `get_related_health_topics` | Candidate input: explicit `topicId` and `language`; make one independent detail request, validate/filter publisher `RelatedItems`, return a bounded set of official topic IDs/titles and provenance. Selection hands ID and language to `get_health_topic`. | Verify types, cross-language IDs, shape, empty/malformed results and rights. Alternatively expose related IDs on a versioned detail response if review favors one request; evaluate compatibility and payload costs before choosing. |
| Deferred | `get_preventive_recommendations` | The publisher specifies demographic inputs, including age, sex and optional pregnancy status. | This crosses the candidate public non-sensitive input boundary. Keep undiscoverable and blocked until a separate use-case, privacy, security, profile and hosting decision is approved. |

For category-to-search, pass an explicitly selected category ID and its language; for search/related-to-detail, pass one selected topic ID and its language. The consumer independently validates all fields; stop on empty, ambiguity, unsupported locale, error or budget exhaustion. Do not invent IDs, silently switch languages or trust UI/skill text as policy. Exact JSON Pointers, schemas, error codes, pagination strategy and call budgets remain unapproved; define and validate them in the contract registry before implementation. Category lists and searches must identify whether continuation is local and how changing catalogs affect it.

## Recommended structure

Keep one solution package and reorganize incrementally, preserving the public tool contracts and generated resource location until compatibility is verified:

```text
solutions/myhealthfinder-mcp/
  index.js                         # local startup only
  src/
    app/                           # compose dependencies and register capabilities
    tools/                         # one descriptor/handler per semantic tool
    contracts/                     # runtime schemas, versions and error contracts
    policies/                      # validated operations, scope and budgets
    services/                      # topic/category/search orchestration
    adapters/
      myhealthfinder/              # fixed-origin HTTP, upstream validation and mapping
      node/                        # listener, host checks and process-local limits
    presentation/                  # structured/text result and UI resource adapters
    navigation/                    # load and validate static topic/skill metadata
  data/                            # current reviewed registry and provenance
  ui/
    src/                           # React views, bridge and styles; split as needed
    topics.html                    # existing generated resource; preserve build contract
  tests/
    domain/  adapters/  tools/  protocol/  presentation/  widget/
  scripts/                         # UI build and later contract verification
  plugin/skills/                   # future distributable domain skills, only after approval
```

At repository level, keep `docs/architecture/` for decisions and evidence and add `contracts/` for the versioned operation/handoff registry and schemas once qualified. Engineering-time instructions remain in the read-only reference submodule; they are not runtime skills. `plugin/skills/` is a proposed package location, not a claim that a plugin is installed or that a packaging path has been verified. The existing registry stays distinct from the executable API contract registry.

Suggested first extraction: move fixed-origin network and response handling from `domain.js` to a provider adapter; keep catalog/detail use cases in a service; move MCP schemas/handlers from `server.js` to `tools/` and `contracts/`; leave Node listener and resource-loading in adapters; keep UI projections and React separate. Inject the adapter and host dependencies. Do not create abstract engines or empty frameworks ahead of an actual second use case. Preserve the existing fixed allowlists, validation, error handling, single-call budgets, output shapes, UI resource URI and tests as files move; if widget behavior or contracts change, version and test them explicitly.

## Verification and next decisions

1. Review publisher terms and the current display projection. Resolve source rights, generated text and missing/changed source elements for every surface.
2. Capture the v4 operation inventory, versioned tool request/response schemas, explicit instance-pointer handoffs, no-result/error semantics and finite execution budgets. Validate registry structure, pointer/type compatibility and required fields; use synthetic fixtures. Mark unresolved gates blocked rather than inventing publisher behavior.
3. Refactor without behavior changes; run existing domain, presentation, protocol and widget tests, then compare tool discovery and output shapes. Add tests for import boundaries and stateless operation only where they demonstrate actual behavior.
4. Complete category and search contract decisions, including category filtering observations, user query privacy, local versus upstream matching and pagination. Add negative input, forbidden operation, locale, empty result, timeout, malformed payload and handoff tests before registering new tools.
5. Design a focused navigation skill against approved tool versions and bounded handoffs, evaluate direct/ambiguous/unrelated/sensitive prompts, and verify packaging and activation in the intended client. It cannot enforce policy or replace server validation.
6. Validate the rebuilt card, attribution, keyboard/accessibility, error/empty states and language choice in the actual target client. Verify hosting, public access, independent security review and plugin distribution separately.

Reference files consulted: `references/shared/AGENTS.md`, `docs/architecture/profiles/README.md`, `docs/architecture/profiles/tier-1-public-stateless-mcp.md`, `.agents/skills/enewbold-mcp-tool-design/SKILL.md`, `.agents/skills/enewbold-apps-sdk-tool-ui/SKILL.md`, `.agents/skills/enewbold-plugin-skill-orchestration/SKILL.md`, and the API orchestration contracts skill. The proposed folders adapt the Tier 1 logical layout to the existing application; no new platform-wide pattern or architecture approval is asserted.
