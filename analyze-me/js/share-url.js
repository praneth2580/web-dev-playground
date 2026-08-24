import { QUESTION_BANKS } from "./questions.js";
import { analyze } from "./scoring.js";

const VALID_AGES = new Set(Object.keys(QUESTION_BANKS));
const ANSWER_CHARS = /** @type {const} */ (["a", "b", "c", "d"]);
const CHAR_TO_ANSWER = Object.fromEntries(ANSWER_CHARS.map((c) => [c, c]));

/**
 * Compact payload: age group + 12 answer letters (a–d).
 * @typedef {{ v: number, age: string, answers: string }} ResultPayload
 */

/**
 * @param {string} ageGroup
 * @param {Record<string, string>} answersMap
 * @param {import("./questions.js").Question[]} questions
 */
export function encodeResultPayload(ageGroup, answersMap, questions) {
  const letters = questions.map((q) => {
    const id = answersMap[q.id];
    if (!id || !CHAR_TO_ANSWER[id]) return "";
    return id;
  });
  if (letters.some((c) => !c) || letters.length !== 12) return null;
  /** @type {ResultPayload} */
  const payload = { v: 1, age: ageGroup, answers: letters.join("") };
  return payload;
}

/**
 * @param {ResultPayload} payload
 */
function payloadToBase64Url(payload) {
  const json = JSON.stringify(payload);
  const b64 = btoa(unescape(encodeURIComponent(json)));
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/**
 * @param {string} encoded
 * @returns {ResultPayload | null}
 */
function base64UrlToPayload(encoded) {
  try {
    let b64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    const json = decodeURIComponent(escape(atob(b64)));
    const data = JSON.parse(json);
    if (data?.v !== 1 || !VALID_AGES.has(data.age)) return null;
    if (typeof data.answers !== "string" || data.answers.length !== 12) return null;
    if (![...data.answers].every((c) => CHAR_TO_ANSWER[c])) return null;
    return data;
  } catch {
    return null;
  }
}

/**
 * @param {string} ageGroup
 * @param {Record<string, string>} answersMap
 * @param {import("./questions.js").Question[]} questions
 */
export function buildResultHash(ageGroup, answersMap, questions) {
  const payload = encodeResultPayload(ageGroup, answersMap, questions);
  if (!payload) return "";
  return `#r=${payloadToBase64Url(payload)}`;
}

/**
 * @param {ResultPayload} payload
 */
export function payloadToAnswersMap(payload) {
  const questions = QUESTION_BANKS[payload.age];
  if (!questions || questions.length !== 12) return null;
  /** @type {Record<string, string>} */
  const map = {};
  for (let i = 0; i < 12; i++) {
    map[questions[i].id] = payload.answers[i];
  }
  return map;
}

/**
 * Parse location.hash into restored session state.
 * @returns {{ ageGroup: string, answers: Record<string, string>, result: ReturnType<typeof analyze>, questions: import("./questions.js").Question[] } | null}
 */
export function parseResultFromHash(hash = location.hash) {
  const match = hash.match(/^#r=([A-Za-z0-9_-]+)$/);
  if (!match) return null;
  const payload = base64UrlToPayload(match[1]);
  if (!payload) return null;
  const questions = QUESTION_BANKS[payload.age];
  const answers = payloadToAnswersMap(payload);
  if (!answers) return null;
  const result = analyze(answers, questions);
  return { ageGroup: payload.age, answers, result, questions };
}

/**
 * @param {string} hash
 */
export function writeResultHash(hash) {
  if (!hash) {
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);
    return;
  }
  history.replaceState(null, "", location.pathname + location.search + hash);
}

export function clearResultHash() {
  writeResultHash("");
}

export function getShareableUrl(hash) {
  const base = location.href.split("#")[0];
  return hash ? base + hash : base;
}
