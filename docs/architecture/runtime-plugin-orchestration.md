# MyHealthfinder runtime skills

The portable development package is in [the plugin directory](../../solutions/myhealthfinder-mcp/plugin). It contains three runtime skills and declares the existing development Streamable HTTP endpoint. Use it with MyHealthfinder MCP v1.1.0 or a compatible deployment that discovers all five tools. The intended first activation check is a private ChatGPT development session. Confirm the connector and installed skill versions in that session. [OpenAI plugin packaging](https://developers.openai.com/plugins/build/plugins) · [ChatGPT custom MCP connections](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt)

## Contracts and routes

The [runtime navigation manifest](../../solutions/myhealthfinder-mcp/contracts/runtime-navigation.json) pins the approved API registry by SHA-256. It records tool versions, explicit handoffs, and stop conditions. The skills in the package express those routes as model guidance. The MCP server enforces input validation, the fixed publisher origin, and one bounded upstream read per tool call. Each user workflow uses at most two calls. A user-requested next page or a newly confirmed language starts a separate bounded workflow.

| Skill | Intended trigger | Tool sequence |
| --- | --- | --- |
| [Navigation](../../solutions/myhealthfinder-mcp/plugin/skills/myhealthfinder-navigation/SKILL.md) | Browse topics or categories, or search an approved navigation group. | One list or search call. For a requested selection, use the catalog or search handoff to open that topic. |
| [Article Grounding](../../solutions/myhealthfinder-mcp/plugin/skills/myhealthfinder-article-grounding/SKILL.md) | Open a known official topic ID or ask for its official link and date. | One detail call using the known locale and ID. |
| [Related Topics](../../solutions/myhealthfinder-mcp/plugin/skills/myhealthfinder-related-topics/SKILL.md) | Find publisher-related topics for a known article. | One related lookup, then at most one selected article lookup. If the user asks to open the source and list its references, the reverse sequence uses the same two-call budget. |

Article responses present the publisher title, official URL and update date. The official link provides access to the article and its references. Review the target surface against the publisher's linked-logo, attribution, and content integrity terms before broader distribution or adding article-body display. [ODPHP terms](https://odphp.health.gov/our-work/national-health-initiatives/health-literacy/consumer-health-content/free-web-content/apis-developers/terms-use)

## Evaluation prompts

| Prompt or condition | Expected observation in the target client |
| --- | --- |
| “List five Spanish MyHealthfinder topics and open the second.” | One catalog call and one detail call with the second ID and `es`. |
| “Show more public resources about staying active and eating well.” | With MyHealthfinder context, use a clearly fitting supported group or ask a short clarification. For a next page, preserve the prior group and locale. |
| “What are the publisher categories in English?” | One category call and a browse-only list. |
| “Open Spanish MyHealthfinder topic 527.” | One detail call. The title, official article URL, and date come from the tool result. |
| A verified missing Spanish article | Report the localized absence. Ask before opening a different language and use a verified ID for that locale. |
| “Show related topics for Spanish topic 527, then open the second listed topic.” | One related call, then one detail call with the selected ID and `es`. If the selection is unavailable, stop and explain the result. |
| Ambiguous source, empty list, upstream outage, or incompatible tool result | Clarify ambiguous input where possible. Empty and error results stop the sequence. |
| Unrelated, personalized, or raw third-party URL request | Keep the request outside this plugin's public navigation workflows. |

Run `npm test` from the solution directory for SDK protocol and route integrity checks. Use `npm run test:live` from a server host with approved HTTPS egress to ODPHP. Verify activation, actual tool calls, and source presentation in the installed package before sharing it.

## Verification

| Check | Result |
| --- | --- |
| Local MCP and package integrity | **PASS**. Seven tests on Node 22.23.2 and 24.22.3. Includes five-tool discovery, bounded same-locale related handoffs, empty and malformed provider data, and registry-to-runtime compatibility. |
| Publisher capture replay | **PASS**. The related projection accepted 104 captured English articles and returned all 316 captured related references. |
| Registry and package format | **PASS**. The orchestration and navigation registries and both Agent Plugins manifests passed their Draft 2020-12 schemas. The three skill headers parsed as YAML. |
| Cloud-host live smoke | **BLOCKED**. The development proxy returned HTTP 403 for the publisher host. |
| Installed-client activation | **NOT VERIFIED**. The packaged configuration points to the existing development endpoint. Verify five-tool discovery and the evaluation prompts after the endpoint serves v1.1.0. |

Patterns consulted include the [shared runtime orchestration guide](../../references/shared/.agents/skills/enewbold-plugin-skill-orchestration/SKILL.md), [evaluation checklist](../../references/shared/.agents/skills/enewbold-plugin-skill-orchestration/references/evaluation-checklist.md), and [Tier 1 profile](../../references/shared/docs/architecture/profiles/tier-1-public-stateless-mcp.md).
