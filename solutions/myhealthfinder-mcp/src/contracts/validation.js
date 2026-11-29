export const TOPIC_ID = /^[1-9][0-9]{0,9}$/;
export const MAX_TOPICS = 10_000;
export const MAX_RELATED_TOPICS = 10;

/** Only the stable code crosses the public error boundary. */
export class TopicError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

export function validate(condition, code = "INVALID_UPSTREAM") {
  if (!condition) throw new TopicError(code);
}

export function validateInput(input, keys) {
  validate(
    input !== null &&
      typeof input === "object" &&
      [Object.prototype, null].includes(Object.getPrototypeOf(input)) &&
      Object.keys(input).every((key) => keys.includes(key)),
    "INVALID_INPUT",
  );

  const language = input.language === undefined ? "en" : input.language;
  validate(language === "en" || language === "es", "INVALID_INPUT");
  return language;
}

export function validTitle(value) {
  return (
    typeof value === "string" &&
    value.length <= 1_000 &&
    value.trim().length > 0 &&
    !/[<>\u0000-\u001f\u007f]/u.test(value)
  );
}
