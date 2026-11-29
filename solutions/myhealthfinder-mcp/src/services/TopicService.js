import registry from "../../data/myhealthfinder-topic-skill-registry.json" with { type: "json" };
import {
  MAX_TOPICS,
  TOPIC_ID,
  validate,
  validateInput,
} from "../contracts/validation.js";
import { SEARCH_TERMS, topicIdsForTerm } from "../navigation/searchTerms.js";

const pagingKeys = ["language", "offset", "limit"];
const skillIds = { en: new Map(), es: new Map() };

for (const topic of registry.topics) {
  for (const language of Object.keys(skillIds)) {
    const topicId = topic.locales[language].topicId;
    if (topicId) skillIds[language].set(topicId, topic.primarySkillId);
  }
}

function pagingInput({ offset = 0, limit = 20 }) {
  validate(
    Number.isSafeInteger(offset) &&
      offset >= 0 &&
      offset <= MAX_TOPICS &&
      Number.isSafeInteger(limit) &&
      limit >= 1 &&
      limit <= 50,
    "INVALID_INPUT",
  );
  return { offset, limit };
}

function page(rows, { offset, limit }) {
  const items = rows.slice(offset, offset + limit);
  const end = offset + items.length;
  return {
    items,
    total: rows.length,
    nextOffset: end < rows.length ? end : null,
  };
}

function topicInput(input) {
  const language = validateInput(input, ["language", "topicId"]);
  const { topicId } = input;
  validate(
    typeof topicId === "string" && TOPIC_ID.test(topicId),
    "INVALID_INPUT",
  );
  return { language, topicId };
}

/** Orchestrate independent public topic lookups against an injected publisher adapter. */
export class TopicService {
  #adapter;

  /**
   * @param {Pick<import('../adapters/myhealthfinder/MyHealthfinderAdapter.js').MyHealthfinderAdapter,
   *   'listItems' | 'getTopic' | 'getRelatedTopics'>} adapter Publisher operations.
   */
  constructor(adapter) {
    if (
      typeof adapter?.listItems !== "function" ||
      typeof adapter?.getTopic !== "function" ||
      typeof adapter?.getRelatedTopics !== "function"
    )
      throw new TypeError("Expected a publisher adapter.");
    this.#adapter = adapter;
  }

  /** Page the current localized inventory and add optional routing metadata. */
  async list(input = {}) {
    const language = validateInput(input, pagingKeys);
    const paging = pagingInput(input);
    const rows = await this.#adapter.listItems(language, "topic");
    const { items, total, nextOffset } = page(rows, paging);
    const topics = items.map(({ id: topicId, title }) => {
      const skillId = skillIds[language].get(topicId);
      return skillId ? { topicId, title, skillId } : { topicId, title };
    });
    return { language, topics, total, nextOffset };
  }

  /** Page the publisher's localized category titles and IDs. */
  async listCategories(input = {}) {
    const language = validateInput(input, pagingKeys);
    const paging = pagingInput(input);
    const rows = await this.#adapter.listItems(language, "category");
    const { items, total, nextOffset } = page(rows, paging);
    const categories = items.map(({ id: categoryId, title }) => ({
      categoryId,
      title,
    }));
    return { language, categories, total, nextOffset };
  }

  /** Match a controlled routing group locally against current publisher topic IDs. */
  async search(input = {}) {
    const language = validateInput(input, [...pagingKeys, "term"]);
    const { term } = input;
    validate(
      typeof term === "string" && Object.hasOwn(SEARCH_TERMS, term),
      "INVALID_INPUT",
    );
    const paging = pagingInput(input);
    const ids = topicIdsForTerm(term, language);
    const rows = (await this.#adapter.listItems(language, "topic")).filter(
      ({ id }) => ids.has(id),
    );
    const { items, total, nextOffset } = page(rows, paging);
    const topics = items.map(({ id: topicId, title }) => ({ topicId, title }));
    return { language, term, topics, total, nextOffset };
  }

  /** Resolve one validated article without changing the selected locale. */
  async get(input = {}) {
    const { language, topicId } = topicInput(input);
    const article = await this.#adapter.getTopic(language, topicId);
    if (article === null) return { language, topicId, status: "not_found" };
    return { language, topicId, status: "found", ...article };
  }

  /** Resolve related topic references with a single independent publisher request. */
  async getRelated(input = {}) {
    const { language, topicId } = topicInput(input);
    const topics = await this.#adapter.getRelatedTopics(language, topicId);
    if (topics === null)
      return { language, topicId, status: "not_found", topics: [] };
    return { language, topicId, status: "found", topics };
  }
}
