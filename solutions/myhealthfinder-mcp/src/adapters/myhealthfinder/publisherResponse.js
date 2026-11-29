import {
  MAX_RELATED_TOPICS,
  TOPIC_ID,
  TopicError,
  validTitle,
  validate,
} from "../../contracts/validation.js";

export const PUBLISHER_ORIGIN = "https://odphp.health.gov";

function rowsFor(result, group, field) {
  const rows = result[group]?.[field];
  if (rows === undefined && result[group] == null && result.Total === 0)
    return [];
  validate(Array.isArray(rows) && rows.length === result.Total);
  return rows;
}

/** Validate the filtered inventory and project it to application records. */
export function catalogFrom(result, type) {
  const ids = new Set();
  const expectedType = type === "topic" ? "Topic" : "Category";
  return rowsFor(result, "Items", "Item").map((row) => {
    validate(
      row?.Type === expectedType &&
        typeof row.Id === "string" &&
        TOPIC_ID.test(row.Id) &&
        !ids.has(row.Id) &&
        validTitle(row.Title),
    );
    ids.add(row.Id);
    return { id: row.Id, title: row.Title };
  });
}

function canonicalUrl(value, language) {
  const path =
    language === "en" ? "/myhealthfinder/" : "/espanol/myhealthfinder/";
  const prefix = PUBLISHER_ORIGIN + path;
  validate(
    typeof value === "string" &&
      value.length <= 2_048 &&
      value.startsWith(prefix),
  );
  // Publisher URLs are returned as references. The adapter only fetches fixed API paths.
  const segments = value.slice(prefix.length).split("/");
  try {
    validate(
      segments.every((segment) =>
        /^[\p{L}\p{N}\p{M}_-]+$/u.test(decodeURIComponent(segment)),
      ),
    );
    return new URL(value).href;
  } catch {
    throw new TopicError("INVALID_UPSTREAM");
  }
}

function topicRowFrom(result, topicId) {
  const rows = rowsFor(result, "Resources", "Resource");
  if (!rows.length) return null;
  const [row] = rows;
  validate(
    rows.length === 1 &&
      row?.Type === "Topic" &&
      row.Id === topicId &&
      validTitle(row.Title),
  );
  return row;
}

/** Project a verified localized article to its public metadata or a verified absence. */
export function articleFrom(result, topicId, language) {
  const row = topicRowFrom(result, topicId);
  if (!row) return null;

  const sections = row.Sections?.section;
  validate(
    Array.isArray(sections) && sections.length > 0 && sections.length <= 128,
  );
  for (const section of sections) {
    validate(
      typeof section?.Content === "string" && section.Content.trim().length > 0,
    );
    const title = section.Title ?? "";
    validate(
      typeof title === "string" &&
        title.length <= 1_000 &&
        (!title.trim() || validTitle(title)),
    );
  }

  validate(
    typeof row.LastUpdate === "string" && /^[0-9]{1,10}$/.test(row.LastUpdate),
  );
  return {
    title: row.Title,
    sourceUrl: canonicalUrl(row.AccessibleVersion, language),
    lastUpdated: new Date(Number(row.LastUpdate) * 1_000).toISOString(),
  };
}

/** Read at most ten distinct localized topic references from the verified article. */
export function relatedTopicsFrom(result, topicId, language) {
  const row = topicRowFrom(result, topicId);
  if (!row) return null;
  canonicalUrl(row.AccessibleVersion, language);
  if (row.RelatedItems == null) return [];
  const entries = row.RelatedItems.RelatedItem;
  validate(Array.isArray(entries) && entries.length <= 128);

  const seen = new Set([topicId]);
  const topics = [];
  for (const entry of entries) {
    validate(typeof entry?.Type === "string" && entry.Type.length > 0);
    if (entry.Type !== "Topic") continue;
    validate(
      typeof entry.Id === "string" &&
        TOPIC_ID.test(entry.Id) &&
        validTitle(entry.Title),
    );
    canonicalUrl(entry.Url, language);
    if (seen.has(entry.Id)) continue;
    seen.add(entry.Id);
    if (topics.length < MAX_RELATED_TOPICS)
      topics.push({ topicId: entry.Id, title: entry.Title });
  }
  return topics;
}
