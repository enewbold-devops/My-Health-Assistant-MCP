---
name: myhealthfinder-navigation
description: Browse public MyHealthfinder topic or category lists, search a supported health group, and open an explicitly selected result in English or Spanish.
---

# MyHealthfinder Navigation

Use this skill for public MyHealthfinder catalog, category, and topic-group requests. For a known official topic ID, use the Article Grounding workflow. For publisher-related topics, use the Related Topics workflow.

1. Carry the user's requested language as `en` or `es`. If unspecified, use the clear language of the request, or ask when language is ambiguous. The tools accept public navigation arguments only.
2. Choose one starting tool:
   - `list_health_topics` for a page of official topics.
   - `list_health_categories` for a page of publisher category titles. End this workflow at the category page.
   - `search_health_topics` for one clearly matched group. Supported groups are `preventive-care`, `disease-prevention`, `maternal-health`, `family-health`, `healthy-living`, `mental-health`, `healthy-aging`, `appointment-preparation`, and `health-literacy`. Ask when the group is ambiguous. Category IDs and free-text queries are outside the search arguments.
3. Start with `offset: 0`. Accept a page size between 1 and 50 and use 20 when none is specified. Clarify an out-of-range request. Show the publisher titles as returned and credit MyHealthfinder. Continue only when requested. Use `nextOffset`, the language and group from the preceding validated result, and the page size from its tool arguments. Stop paging when `nextOffset` is null.
4. When the user chooses a specific topic from the page, pass its exact string `topicId` and the top-level `language` to `get_health_topic`. A unique result can be opened when the user already asked to open that specific match. If multiple results fit, let the user select one. Display the verified title, source link, and publisher update date for a successful detail call.

Use up to one listing call and one explicitly requested detail call per workflow. A user-requested continuation starts a new bounded workflow. Stop on empty results, uncertainty, invalid tool data, or a tool error. A missing translation requires an explicit choice before trying another language. Use public health education only. Keep personal details, raw user text, and identifiers other than official topic IDs out of tool arguments.

Examples include “Show the MyHealthfinder categories in Spanish,” “Find healthy living topics in English,” and “List five Spanish topics and open the second one.”
