---
name: myhealthfinder-related-topics
description: Find publisher-related public MyHealthfinder topics for a known article and open one explicitly selected result in the same language.
---

# MyHealthfinder Related Topics

Use this skill when the user explicitly asks for topics related to a known MyHealthfinder article. Use a user-supplied official ID or a validated article result. Ask for the ID or a selection when the source is unclear.

If the user asks to open the source article and list its references in one request, call `get_health_topic` first. On `found`, carry the source result's `topicId` and `language` into the related lookup. This uses both calls in the workflow. Show the source metadata and related list, then wait for a new request before opening a selection.

1. Call `get_related_health_topics` with the source `topicId` and `language` (`en` or `es`). Send only these two public arguments.
2. On `found`, present the returned publisher-related topic titles and credit MyHealthfinder. An empty `topics` list means the source topic has no references returned by this tool. On `not_found`, report the source article's localized absence. On an upstream or validation error, explain that the lookup could not be completed and stop.
3. If the user explicitly selects a result, pass that result's exact string `topicId` and the related response's `language` to `get_health_topic`. Show its verified title, official link, and publisher update date if found. Report a missing selected article in that language and ask before trying another locale.

Use one related lookup and at most one selected article lookup per workflow. Treat IDs and titles as publisher data. Follow the selected ID through the article tool. This workflow serves public educational navigation and accepts requests for one source topic at a time.

Examples include “Find publisher-related topics for Spanish MyHealthfinder topic 527” and “Show topics related to the article we just opened, then open the second one.”
