import { QUESTION_BANKS, QUIZ_LENGTH, getQuestionsByKeys } from "./questions.js";
import { analyze } from "./scoring.js";

const VALID_AGES = new Set(Object.keys(QUESTION_BANKS));
const ANSWER_CHARS = /** @type {const} */ (["a", "b", "c", "d"]);
const CHAR_TO_ANSWER = Object.fromEntries(ANSWER_CHARS.map((c) => [c, c]));

/**
 * Compact payload: age + question keys + answer letters (a–d).
 * v2 adds `q` so shared results match the custom sampled set.
 * @typedef {{ v: number, age: string, q: string, answers: string }} ResultPayload
 */

/**
 * @param {string} ageGroup
 * @param {Record<string, string>} answersMap
 * @param {import("./questions.js").Question[]} questions
 */
export function encodeResultPayload(ageGroup, answersMap, questions) {
  if (!questions || questions.length !== QUIZ_LENGTH) return null;
  const letters = questions.map((q) => {
    const id = answersMap[q.id];
    if (!id || !CHAR_TO_ANSWER[id]) return "";
    return id;
  });
  if (letters.some((c) => !c)) return null;
  const keys = questions.map((q) => q.key).join(",");
  if (keys.split(",").length !== QUIZ_LENGTH) return null;
  /** @type {ResultPayload} */
  const payload = { v: 2, age: ageGroup, q: keys, answers: letters.join("") };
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
    if (!VALID_AGES.has(data.age)) return null;
    if (typeof data.answers !== "string" || data.answers.length !== QUIZ_LENGTH) return null;
    if (![...data.answers].every((c) => CHAR_TO_ANSWER[c])) return null;

    // v2: custom sampled set
    if (data.v === 2) {
      if (typeof data.q !== "string") return null;
      const keys = data.q.split(",");
      if (keys.length !== QUIZ_LENGTH || keys.some((k) => !/^\d{2}$/.test(k))) return null;
      return /** @type {ResultPayload} */ (data);
    }

    // v1 legacy: first 12 bank questions in order (01–12)
    if (data.v === 1) {
      return {
        v: 2,
        age: data.age,
        q: Array.from({ length: QUIZ_LENGTH }, (_, i) => String(i + 1).padStart(2, "0")).join(","),
        answers: data.answers,
      };
    }

    return null;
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
  const keys = payload.q.split(",");
  const questions = getQuestionsByKeys(payload.age, keys);
  if (!questions) return null;
  /** @type {Record<string, string>} */
  const map = {};
  for (let i = 0; i < QUIZ_LENGTH; i++) {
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
  const keys = payload.q.split(",");
  const questions = getQuestionsByKeys(payload.age, keys);
  const answers = payloadToAnswersMap(payload);
  if (!questions || !answers) return null;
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
