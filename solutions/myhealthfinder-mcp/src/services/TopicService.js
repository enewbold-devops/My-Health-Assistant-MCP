import registry from "../../data/myhealthfinder-topic-skill-registry.json" with { type: "json" };
import {
  TopicError,
  validate,
  validateInput,
  validTitle,
  TOPIC_ID,
  MAX_TOPICS,
} from "../contracts/validation.js";

import { SEARCH_TERMS, topicIdsForTerm } from "../navigation/searchTerms.js";

const ORIGIN = "https://odphp.health.gov";
const skillIds = { en: new Map(), es: new Map() };

for (const topic of registry.topics) {
  for (const language of Object.keys(skillIds)) {
    const topicId = topic.locales[language].topicId;
    if (topicId) skillIds[language].set(topicId, topic.primarySkillId);
  }
}

function canonicalUrl(value, language) {
  const prefix =
    language === "en" ? "/myhealthfinder/" : "/espanol/myhealthfinder/";
  validate(
    typeof value === "string" &&
      value.length <= 2_048 &&
      value.startsWith(ORIGIN + prefix),
  );
  // Accept article slugs only. Never follow URLs supplied in the publisher payload.
  const segments = value.slice((ORIGIN + prefix).length).split("/");
  validate(
    segments.every((segment) =>
      /^[\p{L}\p{N}\p{M}_-]+$/u.test(decodeURIComponent(segment)),
    ),
  );
  return new URL(value).href;
}

function updateDate(value) {
  validate(typeof value === "string" && /^[0-9]{1,10}$/.test(value));
  return new Date(Number(value) * 1_000).toISOString();
}

function rowsFor(result, group, field) {
  const rows = result[group]?.[field];
  if (rows === undefined && result[group] == null && result.Total === 0)
    return [];
  validate(Array.isArray(rows) && rows.length === result.Total);
  return rows;
}

/** Orchestrate independent public topic lookups against an injected publisher adapter. */
export class TopicService {
  #adapter;
  /** @param {Pick<import('../adapters/myhealthfinder/MyHealthfinderAdapter.js').MyHealthfinderAdapter, 'listItems' | 'getTopic'>} adapter Publisher operations. */
  constructor(adapter) {
    if (typeof adapter?.listItems !== "function" || typeof adapter?.getTopic !== "function")
      throw new TypeError("Expected a publisher adapter.");
    this.#adapter = adapter;
  }

  /** Read and validate the entire current localized catalog before applying local paging. */
  async #catalog(language, type) {
    const result = await this.#adapter.listItems(language, type);
    const rows = rowsFor(result, "Items", "Item");
    const ids = new Set();
    const expectedType = type === "topic" ? "Topic" : "Category";
    for (const row of rows) {
      validate(
        row?.Type === expectedType &&
          typeof row.Id === "string" &&
          TOPIC_ID.test(row.Id) &&
          !ids.has(row.Id) &&
          validTitle(row.Title),
      );
      ids.add(row.Id);
    }
    return rows;
  }

  /** Fetch the current localized inventory, then page its titles and optional routing metadata. */
  async list(input = {}) {
    const language = validateInput(input, ["language", "offset", "limit"]);
    const { offset = 0, limit = 20 } = input;
    validate(
      Number.isSafeInteger(offset) &&
        offset >= 0 &&
        offset <= MAX_TOPICS &&
        Number.isSafeInteger(limit) &&
        limit >= 1 &&
        limit <= 50,
      "INVALID_INPUT",
    );
    const rows = await this.#catalog(language, "topic");
    const topics = rows
      .slice(offset, offset + limit)
      .map(({ Id: topicId, Title: title }) => {
        const skillId = skillIds[language].get(topicId);
        return skillId ? { topicId, title, skillId } : { topicId, title };
      });
    const end = offset + topics.length;
    return {
      language,
      topics,
      total: rows.length,
      nextOffset: end < rows.length ? end : null,
    };
  }

  /** List publisher categories; category-to-topic filtering is not yet supported. */
  async listCategories(input = {}) {
    const language = validateInput(input, ["language", "offset", "limit"]);
    const { offset = 0, limit = 20 } = input;
    validate(
      Number.isSafeInteger(offset) &&
        offset >= 0 &&
        offset <= MAX_TOPICS &&
        Number.isSafeInteger(limit) &&
        limit >= 1 &&
        limit <= 50,
      "INVALID_INPUT",
    );
    const rows = await this.#catalog(language, "category");
    const categories = rows
      .slice(offset, offset + limit)
      .map(({ Id: categoryId, Title: title }) => ({ categoryId, title }));
    const end = offset + categories.length;
    return {
      language,
      categories,
      total: rows.length,
      nextOffset: end < rows.length ? end : null,
    };
  }

  /** Match a controlled routing group locally against current publisher topic IDs and titles. */
  async search(input = {}) {
    const language = validateInput(input, [
      "language",
      "term",
      "offset",
      "limit",
    ]);
    const { term, offset = 0, limit = 20 } = input;

    validate(
      typeof term === "string" &&
        Object.hasOwn(SEARCH_TERMS, term) &&
        Number.isSafeInteger(offset) &&
        offset >= 0 &&
        offset <= MAX_TOPICS &&
        Number.isSafeInteger(limit) &&
        limit >= 1 &&
        limit <= 50,
      "INVALID_INPUT",
    );
    const ids = topicIdsForTerm(term, language);
    const rows = (await this.#catalog(language, "topic")).filter((row) =>
      ids.has(row.Id),
    );
    const topics = rows
      .slice(offset, offset + limit)
      .map(({ Id: topicId, Title: title }) => ({ topicId, title }));
    const end = offset + topics.length;
    return {
      language,
      term,
      topics,
      total: rows.length,
      nextOffset: end < rows.length ? end : null,
    };
  }

  /** Fetch and validate one localized article. Section HTML is internal publisher data. */
  async get(input = {}) {
    const language = validateInput(input, ["language", "topicId"]);
    const { topicId } = input;
    validate(
      typeof topicId === "string" && TOPIC_ID.test(topicId),
      "INVALID_INPUT",
    );
    const result = await this.#adapter.getTopic(language, topicId);
    const rows = rowsFor(result, "Resources", "Resource");
    if (!rows.length) return { language, topicId, status: "not_found" };
    const [row] = rows;
    validate(
      rows.length === 1 &&
        row?.Type === "Topic" &&
        row.Id === topicId &&
        validTitle(row.Title),
    );
    const rawSections = row.Sections?.section;
    validate(
      Array.isArray(rawSections) &&
        rawSections.length > 0 &&
        rawSections.length <= 128,
    );
    const sections = rawSections.map((section) => {
      validate(
        typeof section?.Content === "string" &&
          section.Content.trim().length > 0,
      );
      // Some single-section articles have a body but no publisher-supplied heading.
      const title = section.Title ?? "";
      validate(typeof title === "string" && title.length <= 1_000);
      if (!title.trim()) return { title: "", content: section.Content };
      validate(validTitle(title));
      return { title, content: section.Content };
    });
    let sourceUrl;
    try {
      sourceUrl = canonicalUrl(row.AccessibleVersion, language);
    } catch {
      throw new TopicError("INVALID_UPSTREAM");
    }
    return {
      language,
      topicId,
      status: "found",
      title: row.Title,
      sourceUrl,
      lastUpdated: updateDate(row.LastUpdate),
      sections,
    };
  }
}
