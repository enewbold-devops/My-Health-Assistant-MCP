import { TopicError, validate, MAX_TOPICS, TOPIC_ID } from '../../contracts/validation.js';

const ORIGIN = 'https://odphp.health.gov';
const LANGUAGE_NAMES = { en: 'English', es: 'Spanish' };
const MAX_BYTES = 512 * 1024;
const TIMEOUT_MS = 8_000;

/** Read the decoded byte stream so a missing header or compression cannot bypass the cap. */
async function readJson(response) {
  const type = response.headers.get('content-type') ?? '';
  validate(/^application\/json(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?\s*$/i.test(type));
  const declared = response.headers.get('content-length');
  validate(declared === null || (/^\d+$/.test(declared) && Number(declared) <= MAX_BYTES));
  validate(response.body);
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let text = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      validate(bytes <= MAX_BYTES);
      try {
        text += decoder.decode(value, { stream: true });
      } catch {
        throw new TopicError('INVALID_UPSTREAM');
      }
    }
    try {
      return JSON.parse(text + decoder.decode());
    } catch {
      throw new TopicError('INVALID_UPSTREAM');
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
    if (typeof fetchImpl !== 'function') throw new TypeError('Expected a fetch implementation.');
    this.#fetch = fetchImpl;
  }

  async request(operation, language, parameters) {
    validate(parameters !== null && typeof parameters === 'object' &&
      [Object.prototype, null].includes(Object.getPrototypeOf(parameters)), 'INVALID_INPUT');
    validate((operation === 'itemlist' && Object.keys(parameters).length === 1 && ['topic', 'category'].includes(parameters.type)) ||
      (operation === 'topicsearch' && Object.keys(parameters).length === 1 &&
       typeof parameters.topicId === 'string' && TOPIC_ID.test(parameters.topicId)), 'INVALID_INPUT');
    validate(language === 'en' || language === 'es', 'INVALID_INPUT');
    const url = new URL('/myhealthfinder/api/v4/' + operation + '.json', ORIGIN);
    url.search = new URLSearchParams({ ...parameters, lang: language }).toString();
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    let response;
    try {
      response = await this.#fetch(url, {
        method: 'GET', redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer',
        headers: { Accept: 'application/json' }, signal,
      });
      validate(!response.redirected && !(response.status >= 300 && response.status < 400));
      if (response.status === 429) throw new TopicError('RATE_LIMITED');
      if (response.status !== 200) throw new TopicError('UPSTREAM_FAILURE');
      const result = (await readJson(response))?.Result;
      validate(result && typeof result === 'object');
      if (result.Error === true || result.Error === 'True') throw new TopicError('UPSTREAM_FAILURE');
      validate((result.Error === 'False' || result.Error === false) && result.Language === LANGUAGE_NAMES[language]);
      validate(Number.isSafeInteger(result.Total) && result.Total >= 0 && result.Total <= MAX_TOPICS);
      return result;
    } catch (error) {
      if (error instanceof TopicError) throw error;
      throw new TopicError(signal.aborted || error?.name === 'TimeoutError' ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_FAILURE');
    } finally {
      if (response?.body && !response.body.locked) void response.body.cancel().catch(() => {});
    }
  }
}
