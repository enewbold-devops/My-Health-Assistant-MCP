# Discovery card design

Status: **development implementation**, 2026-11-29. The category and search tools now associate with the shared versioned MCP Apps resource, while the standalone design preview remains fixture-only. It builds on the existing branding kit and the current [discovery tool contracts](discovery-tool-contracts.md). No real publisher content, server calls or model output are used by the preview. Publisher rights, the installed ChatGPT client, live API use, and independent security/accessibility review remain separate gates.

## Purpose and visual language

Help a person browse public categories or discover topic titles through controlled navigation groups, then select an official topic. Reuse the existing `Card`, `Button`, linked publisher branding, white/light surface, indigo heading and controls, restrained borders and focus rings from `ui/src/components.jsx` and `ui/src/kit.css`. The responsive layout wraps actions and keeps long titles inside the card. The preview can be switched between English and Spanish and between success, empty, loading and error states; its surrounding controls are review aids, not proposed production chrome.

## Category card

- **Data:** `list_health_categories` output: `language`, bounded `categories[]` containing `categoryId` and `title`, `total` and `nextOffset`.
- **Layout:** linked publisher mark, heading and short introduction, count, unnumbered list of category titles, next-page action when available, and a clearly separate topic-group exploration action.
- **Honest interaction:** category rows are plain text. The server has no category-to-topic operation; selecting a category must not appear to filter search, and category IDs must never be passed to `get_health_topic`. “Explore topic groups” can initiate a separate `search_health_topics` journey only after the user selects a controlled group. It must not guess a group from a category.
- **Pagination:** the next-page action calls `list_health_categories` with the same language, returned `nextOffset` and a bounded limit. An empty response is distinct from failure; changing language starts a fresh request, rather than translating titles. Pagination is local to each fresh publisher catalog and may shift between requests.

## Controlled-group search card

- **Data:** `search_health_topics` output: `language`, `term`, bounded `topics[]` with `topicId` and publisher `title`, `total`, and `nextOffset`.
- **Layout:** linked publisher mark, heading and description, labeled select listing the nine allowed groups, a submit button, the selected group label and count, selectable topic rows, local-classification limitation, and next-page action.
- **Actions:** changing the selector does not make a request; submit calls `search_health_topics` with the selected enum term, explicit language and offset 0. Next page carries the result's term, language and returned offset. Select a result to call `get_health_topic` with that row's `topicId` and current language. Do not send names, free text, category IDs or untrusted arbitrary values as operations. The server remains responsible for validating every call and enforcing policy.
- Group names are application-authored navigation labels, not MyHealthfinder categories or exhaustive matches; say so on the card. Titles come from the current publisher catalog. A missing or unsupported group must be shown as unavailable rather than guessed.

## Interaction and accessibility

Use semantic headings, a labeled native select, button elements with keyboard focus states, a semantic list, and status/alert announcements. Announce loading and failure; keep the last successful result on recoverable errors and let the user retry explicitly. On a successful user-initiated navigation, move focus to the card heading; do not steal focus on passive refresh. Disable actions while an invocation is in progress and provide a text-only fallback if the host cannot call tools. At narrow widths controls wrap or stack, content does not overflow horizontally, and touch targets remain at least 44px. Check actual keyboard operation, screen-reader announcements and contrast in the target host; the prototype alone does not establish accessibility compliance.

For a host without the optional widget state extension, the card still presents the returned result and allows available actions. Any optional state is scoped to public presentation data; it must not contain health history or become a server session. Keep text/structured MCP results usable without the UI. Version any resource URI when registering a breaking widget change and verify the actual host bridge, supported metadata and CSP against [OpenAI's current UI guidance](https://developers.openai.com/plugins/build/chatgpt-ui). The publisher logo and source link follow the existing kit; verify the [publisher terms](https://odphp.health.gov/our-work/national-health-initiatives/health-literacy/consumer-health-content/free-web-content/apis-developers/terms-use) on each supported surface.

## Preview and implementation handoff

From `solutions/myhealthfinder-mcp`, run `node scripts/build-design-preview.js` to create `/workspace/myhealthfinder-discovery-preview.html` (or provide an output path). Open the HTML locally, switch between category/search and language/state controls, and try page navigation, changing a group and choosing a fixture topic. The preview uses synthetic titles, makes no network tool calls and is not registered with the MCP server. The logo may use the kit's linked publisher asset, with its existing textual fallback.

All four tools register `ui://myhealthfinder/topics-v3.html`. The resource maps `list_health_topics` to the catalog, `list_health_categories` to categories, `search_health_topics` to group search, and `get_health_topic` to the article or unavailable card. The shared resource keeps the route between these views within one iframe using the React branding kit. The MCP Apps SDK owns transport, host capabilities, sizing and protocol notifications. The widget checks the originating tool and its output schema, retains one results page for return navigation, and adopts the host's theme around the light card. Result schemas and text outputs remain available to headless clients. The fixture preview exercises shared card components with synthetic results.

## Evidence

- **PASS:** preview bundle and fixture interaction checks with `node --test tests/design-preview.test.js` for category paging, group selection, topic selection, Spanish, empty and error states; group codes checked against server definitions.
- **PASS:** Chromium at 360px exercised the SDK widget in a sandboxed iframe with synthetic tool responses. Verified category-to-search navigation, selector focus, no horizontal overflow on search results, explicit English fallback, return to the same Spanish results, and publisher link requests through the host.
- **PASS:** the local build and 37 tests cover tool discovery and resource registration, category/search pagination, topic handoffs, retry, cancellation, restoration, host context changes, and no-tool-call fallback.
- **NOT VERIFIED:** visual layout in the actual ChatGPT host, keyboard and screen-reader behavior there, publisher logo loading, live data and distribution.
- **NOT VERIFIED:** publisher terms review for cards and transcripts, independent security review and release gates. The new widget registration changes presentation metadata; the tool input/output contracts are unchanged.

References include the shared `AGENTS.md`, Tier 1 profile, `enewbold-apps-sdk-tool-ui` skill, [OpenAI Apps SDK examples](https://github.com/openai/openai-apps-sdk-examples), [OpenAI MCP Extensions patterns](https://github.com/openai/mcp-extensions/blob/main/docs/patterns.md), and the [MCP Apps SDK](https://github.com/modelcontextprotocol/ext-apps).
