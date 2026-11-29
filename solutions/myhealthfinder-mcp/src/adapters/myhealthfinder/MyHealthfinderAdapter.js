import {
  TopicError,
  validate,
  MAX_TOPICS,
  TOPIC_ID,
} from "../../contracts/validation.js";
import {
  articleFrom,
  catalogFrom,
  PUBLISHER_ORIGIN,
  relatedTopicsFrom,
} from "./publisherResponse.js";

const LANGUAGE_NAMES = { en: "English", es: "Spanish" };
const MAX_BYTES = 512 * 1024;
const TIMEOUT_MS = 8_000;

/** Read the decoded byte stream so a missing header or compression cannot bypass the cap. */
async function readJson(response) {
  const type = response.headers.get("content-type") ?? "";
  validate(
    /^application\/json(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?\s*$/i.test(
      type,
    ),
  );
  const declared = response.headers.get("content-length");
  validate(
    declared === null ||
      (/^\d+$/.test(declared) && Number(declared) <= MAX_BYTES),
  );
  validate(response.body);
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      validate(bytes <= MAX_BYTES);
      try {
        text += decoder.decode(value, { stream: true });
      } catch {
        throw new TopicError("INVALID_UPSTREAM");
      }
    }
    try {
      return JSON.parse(text + decoder.decode());
    } catch {
      throw new TopicError("INVALID_UPSTREAM");
    }
  } finally {
    reader.releaseLock();
  }
}

/** Fixed-origin, bounded publisher transport. */
export class MyHealthfinderAdapter {
  #fetch;
  /** @param {typeof fetch} fetchImpl Web-standard provider transport. */
  constructor(fetchImpl = globalThis.fetch) {
    if (typeof fetchImpl !== "function")
      throw new TypeError("Expected a fetch implementation.");
    this.#fetch = fetchImpl;
  }

  /**
   * Read the publisher's localized topic or category inventory.
   * @returns {Promise<Array<{id: string, title: string}>>}
   */
  async listItems(language, type) {
    validate(type === "topic" || type === "category", "INVALID_INPUT");
    return catalogFrom(
      await this.#request("itemlist.json", language, { type }),
      type,
    );
  }

  /**
   * Read the publisher's localized article metadata for one official topic ID.
   * @returns {Promise<{title: string, sourceUrl: string, lastUpdated: string} | null>}
   */
  async getTopic(language, topicId) {
    return articleFrom(
      await this.#readTopic(language, topicId),
      topicId,
      language,
    );
  }

  /**
   * Read localized topic references associated with one official article.
   * @returns {Promise<Array<{topicId: string, title: string}> | null>}
   */
  async getRelatedTopics(language, topicId) {
    return relatedTopicsFrom(
      await this.#readTopic(language, topicId),
      topicId,
      language,
    );
  }

  async #readTopic(language, topicId) {
    validate(
      typeof topicId === "string" && TOPIC_ID.test(topicId),
      "INVALID_INPUT",
    );
    return this.#request("topicsearch.json", language, { topicId });
  }

  async #request(operationFile, language, parameters) {
    validate(
      typeof language === "string" && Object.hasOwn(LANGUAGE_NAMES, language),
      "INVALID_INPUT",
    );
    const url = new URL(
      "/myhealthfinder/api/v4/" + operationFile,
      PUBLISHER_ORIGIN,
    );
    url.search = new URLSearchParams({
      ...parameters,
      lang: language,
    }).toString();
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    let response;
    try {
      response = await this.#fetch(url, {
        method: "GET",
        redirect: "error",
        credentials: "omit",
        referrerPolicy: "no-referrer",
        headers: { Accept: "application/json" },
        signal,
      });
      validate(
        !response.redirected &&
          !(response.status >= 300 && response.status < 400),
      );
      if (response.status === 429) throw new TopicError("RATE_LIMITED");
      if (response.status !== 200) throw new TopicError("UPSTREAM_FAILURE");
      const result = (await readJson(response))?.Result;
      validate(result && typeof result === "object");
      if (result.Error === true || result.Error === "True")
        throw new TopicError("UPSTREAM_FAILURE");
      validate(
        (result.Error === "False" || result.Error === false) &&
          result.Language === LANGUAGE_NAMES[language],
      );
      validate(
        Number.isSafeInteger(result.Total) &&
          result.Total >= 0 &&
          result.Total <= MAX_TOPICS,
      );
      return result;
    } catch (error) {
      if (error instanceof TopicError) throw error;
      throw new TopicError(
        signal.aborted || error?.name === "TimeoutError"
          ? "UPSTREAM_TIMEOUT"
          : "UPSTREAM_FAILURE",
      );
    } finally {
      if (response?.body && !response.body.locked)
        void response.body.cancel().catch(() => {});
    }
  }
}
