import { z } from "zod";
import { SEARCH_TERMS } from "../navigation/searchTerms.js";
import { MAX_RELATED_TOPICS } from "./validation.js";

const language = z.enum(["en", "es"]);
const topicId = z.string().regex(/^[1-9][0-9]{0,9}$/);
const offset = z.int().min(0).max(10_000);
const topicReference = z.strictObject({ topicId, title: z.string().min(1) });

export const listInput = z.strictObject(
  {
    language: language.default("en"),
    offset: offset.default(0),
    limit: z.int().min(1).max(50).default(20),
  },
  { error: "Use only language, offset and limit." },
);

export const topicInput = z.strictObject(
  {
    language: language.default("en"),
    topicId: topicId.describe(
      "Official topic ID from the catalog for the requested language.",
    ),
  },
  { error: "Use only topicId and language." },
);

export const listOutput = z.strictObject({
  language: language,
  topics: z
    .array(
      z.strictObject({
        topicId: topicId,
        title: z.string().min(1),
        skillId: z.string().optional(),
      }),
    )
    .max(50),
  total: z.int().nonnegative(),
  nextOffset: offset.nullable(),
});

// The object root is compatible with both modern and 2025 MCP clients.
export const topicOutput = z
  .strictObject({
    language: language,
    topicId: topicId,
    status: z.enum(["found", "not_found"]),
    title: z.string().min(1).optional(),
    sourceUrl: z.url().optional(),
    lastUpdated: z.iso.datetime().optional(),
  })
  .refine((topic) =>
    ["title", "sourceUrl", "lastUpdated"].every(
      (key) => (topic[key] !== undefined) === (topic.status === "found"),
    ),
  );

const searchTerm = z.enum(Object.keys(SEARCH_TERMS));

export const searchInput = z.strictObject({
  language: language.default("en"),
  term: searchTerm,
  offset: offset.default(0),
  limit: z.int().min(1).max(50).default(20),
});

export const searchOutput = z.strictObject({
  language: language,
  term: searchTerm,
  topics: z
    .array(topicReference)
    .max(50),
  total: z.int().nonnegative(),
  nextOffset: offset.nullable(),
});

export const categoryOutput = z.strictObject({
  language: language,
  categories: z
    .array(z.strictObject({ categoryId: topicId, title: z.string().min(1) }))
    .max(50),
  total: z.int().nonnegative(),
  nextOffset: offset.nullable(),
});

export const relatedOutput = z.strictObject({
  language,
  topicId,
  status: z.enum(["found", "not_found"]),
  topics: z.array(topicReference).max(MAX_RELATED_TOPICS),
}).refine(result => result.status === "found" || result.topics.length === 0);
