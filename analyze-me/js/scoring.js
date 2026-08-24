import { ARCHETYPES } from "./archetypes.js";
import { DIMENSIONS } from "./questions.js";

const DIM_KEYS = DIMENSIONS.map((d) => d.key);

/** @type {Map<string, Record<string, number>>} */
const maxScoreCache = new Map();

/**
 * @param {import("./questions.js").Question[]} questions
 * @returns {Record<string, number>}
 */
function maxPossibleScores(questions) {
  /** @type {Record<string, number>} */
  const max = Object.fromEntries(DIM_KEYS.map((k) => [k, 0]));
  for (const q of questions) {
    for (const key of DIM_KEYS) {
      let best = 0;
      for (const a of q.answers) best = Math.max(best, a.scores[key] || 0);
      max[key] += best;
    }
  }
  return max;
}

/**
 * @param {import("./questions.js").Question[]} questions
 */
function getMaxScores(questions) {
  const key = questions.map((q) => q.id).join("|");
  let cached = maxScoreCache.get(key);
  if (!cached) {
    cached = maxPossibleScores(questions);
    maxScoreCache.set(key, cached);
  }
  return cached;
}

/**
 * @param {Record<string, string>} answersMap questionId -> answerId
 * @param {import("./questions.js").Question[]} questions
 * @returns {Record<string, number>} scores 0–100
 */
export function computeScores(answersMap, questions) {
  /** @type {Record<string, number>} */
  const raw = Object.fromEntries(DIM_KEYS.map((k) => [k, 0]));

  for (const q of questions) {
    const answerId = answersMap[q.id];
    const answer = q.answers.find((a) => a.id === answerId);
    if (!answer) continue;
    for (const key of DIM_KEYS) {
      raw[key] += answer.scores[key] || 0;
    }
  }

  const MAX_SCORES = getMaxScores(questions);
  /** @type {Record<string, number>} */
  const scores = {};
  for (const key of DIM_KEYS) {
    const denom = MAX_SCORES[key] || 1;
    scores[key] = Math.round(Math.min(100, Math.max(0, (raw[key] / denom) * 100)));
  }
  return scores;
}

/**
 * @param {Record<string, number>} scores
 */
export function pickArchetype(scores) {
  let best = ARCHETYPES[0];
  let bestDist = Infinity;

  for (const arch of ARCHETYPES) {
    let dist = 0;
    for (const key of DIM_KEYS) {
      const d = (scores[key] ?? 0) - (arch.targets[key] ?? 50);
      dist += d * d;
    }
    if (dist < bestDist) {
      bestDist = dist;
      best = arch;
    }
  }
  return best;
}

/**
 * @param {Record<string, string>} answersMap
 * @param {import("./questions.js").Question[]} questions
 */
export function analyze(answersMap, questions) {
  const scores = computeScores(answersMap, questions);
  const archetype = pickArchetype(scores);
  return { scores, archetype };
}

export { DIMENSIONS };
