import { analyze, DIMENSIONS } from "./scoring.js";
import { AGE_GROUPS, getQuestions } from "./questions.js";
import {
  buildResultHash,
  clearResultHash,
  getShareableUrl,
  parseResultFromHash,
  writeResultHash,
} from "./share-url.js";
import {
  getSharePayload,
  openSocialShare,
  SOCIAL_PLATFORMS,
} from "./share-social.js";

const ANALYZE_LINES = [
  "Analyzing your answers...",
  "Analyzing decision-making patterns...",
  "Detecting questionable life choices...",
  "Measuring procrastination levels...",
  "Comparing you to absolutely nobody...",
];

const INSIGHTS = [
  { key: "brain", icon: "🧠", title: "How your brain works" },
  { key: "perception", icon: "🎭", title: "How people probably see you" },
  { key: "social", icon: "❤️", title: "Your social personality" },
  { key: "superpower", icon: "⚡", title: "Your superpower" },
  { key: "weakness", icon: "💀", title: "Your weakness" },
  { key: "hidden", icon: "🔮", title: "Your hidden trait" },
];

/** @type {{
 *   screen: string,
 *   ageGroup: string | null,
 *   questions: import("./questions.js").Question[],
 *   index: number,
 *   answers: Record<string, string>,
 *   result: ReturnType<typeof analyze> | null,
 *   resultHash: string,
 *   skipReveal: boolean
 * }} */
const state = {
  screen: "landing",
  ageGroup: null,
  questions: [],
  index: 0,
  answers: {},
  result: null,
  resultHash: "",
  skipReveal: false,
};

const els = {
  screens: {
    landing: document.getElementById("screen-landing"),
    age: document.getElementById("screen-age"),
    quiz: document.getElementById("screen-quiz"),
    analyzing: document.getElementById("screen-analyzing"),
    results: document.getElementById("screen-results"),
  },
  ageOptions: document.getElementById("age-options"),
  quizBack: document.getElementById("quiz-back"),
  progressLabel: document.getElementById("quiz-progress-label"),
  progressFill: document.getElementById("progress-fill"),
  progressBar: document.getElementById("progress-bar"),
  question: document.getElementById("quiz-question"),
  answers: document.getElementById("quiz-answers"),
  quizBody: document.querySelector("#screen-quiz .quiz-body"),
  analyzingTitle: document.getElementById("analyzing-title"),
  resultArchetypeTag: document.getElementById("result-archetype-tag"),
  resultDescriptor: document.getElementById("result-descriptor"),
  resultTitle: document.getElementById("result-title"),
  resultSub: document.getElementById("result-sub"),
  resultPills: document.getElementById("result-pills"),
  radarChart: document.getElementById("radar-chart"),
  scoreBars: document.getElementById("score-bars"),
  insightGrid: document.getElementById("insight-grid"),
  honestQuote: document.getElementById("honest-quote"),
  identityDescriptor: document.getElementById("identity-descriptor"),
  identityTitle: document.getElementById("identity-title"),
  identityStats: document.getElementById("identity-stats"),
  shareGrid: document.getElementById("share-grid"),
  shareNativeBtn: document.getElementById("share-native-btn"),
  toast: document.getElementById("toast"),
};

function pad(n) {
  return String(n).padStart(2, "0");
}

/**
 * @param {string} name
 * @param {{ instant?: boolean }} [opts]
 */
async function showScreen(name, { instant = false } = {}) {
  const current = els.screens[state.screen];
  const next = els.screens[name];
  if (!next || name === state.screen) return;

  if (current) {
    current.classList.remove("screen-active");
    if (!instant) await wait(220);
    current.hidden = true;
  }

  state.screen = name;
  next.hidden = false;
  requestAnimationFrame(() => next.classList.add("screen-active"));
}

function wait(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function showAgeScreen() {
  clearResultHash();
  state.resultHash = "";
  renderAgeOptions();
  showScreen("age");
}

function renderAgeOptions() {
  if (!els.ageOptions) return;
  els.ageOptions.innerHTML = "";
  AGE_GROUPS.forEach((group, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "age-card" + (state.ageGroup === group.id ? " is-selected" : "");
    btn.setAttribute("role", "option");
    btn.setAttribute("aria-selected", state.ageGroup === group.id ? "true" : "false");
    btn.dataset.age = group.id;
    btn.innerHTML = `
      <span class="age-card-letter">${String.fromCharCode(65 + i)}</span>
      <span class="age-card-text">
        <span class="age-card-label">${group.label}</span>
        <span class="age-card-sub">${group.sub}</span>
      </span>
    `;
    btn.addEventListener("click", () => onSelectAge(group.id, btn));
    els.ageOptions.appendChild(btn);
  });
}

/**
 * @param {string} ageId
 * @param {HTMLButtonElement} btn
 */
async function onSelectAge(ageId, btn) {
  clearResultHash();
  state.resultHash = "";
  state.ageGroup = ageId;

  for (const el of els.ageOptions.querySelectorAll(".age-card")) {
    el.classList.toggle("is-selected", el === btn);
    el.setAttribute("aria-selected", el === btn ? "true" : "false");
  }

  await wait(320);
  startQuiz();
}

function startQuiz() {
  if (!state.ageGroup) {
    showAgeScreen();
    return;
  }
  clearResultHash();
  state.resultHash = "";
  state.questions = getQuestions(state.ageGroup);
  state.index = 0;
  state.answers = {};
  state.result = null;
  showScreen("quiz");
  renderQuestion(false);
}

function renderQuestion(animate = true) {
  const questions = state.questions;
  const q = questions[state.index];
  const total = questions.length;
  const step = state.index + 1;

  els.progressLabel.textContent = `Question ${pad(step)} / ${pad(total)}`;
  const ageLabel = AGE_GROUPS.find((g) => g.id === state.ageGroup)?.label;
  if (ageLabel && els.progressBar) {
    els.progressBar.setAttribute("aria-label", `${ageLabel} quiz — question ${step} of ${total}`);
  }
  const pct = (state.index / total) * 100;
  els.progressFill.style.width = `${pct}%`;
  els.progressBar.setAttribute("aria-valuenow", String(Math.round(pct)));

  els.quizBack.disabled = false;
  els.quizBack.style.opacity = "1";

  const paint = () => {
    els.question.textContent = q.text;
    els.answers.innerHTML = "";
    const selected = state.answers[q.id];

    for (const a of q.answers) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "answer-card" + (selected === a.id ? " is-selected" : "");
      btn.setAttribute("role", "option");
      btn.setAttribute("aria-selected", selected === a.id ? "true" : "false");
      btn.dataset.answer = a.id;
      btn.innerHTML = `
        <span class="answer-letter">${a.label}</span>
        <span class="answer-text">${a.text}</span>
      `;
      btn.addEventListener("click", () => onSelectAnswer(a.id, btn));
      els.answers.appendChild(btn);
    }
  };

  if (!animate || !els.quizBody) {
    paint();
    return;
  }

  els.quizBody.classList.remove("is-entering");
  els.quizBody.classList.add("is-leaving");
  setTimeout(() => {
    paint();
    els.quizBody.classList.remove("is-leaving");
    els.quizBody.classList.add("is-entering");
  }, 220);
}

/**
 * @param {string} answerId
 * @param {HTMLButtonElement} btn
 */
async function onSelectAnswer(answerId, btn) {
  const q = state.questions[state.index];
  state.answers[q.id] = answerId;

  for (const el of els.answers.querySelectorAll(".answer-card")) {
    el.classList.toggle("is-selected", el === btn);
    el.setAttribute("aria-selected", el === btn ? "true" : "false");
  }

  const total = state.questions.length;
  const nextPct = ((state.index + 1) / total) * 100;
  els.progressFill.style.width = `${nextPct}%`;
  els.progressBar.setAttribute("aria-valuenow", String(Math.round(nextPct)));

  await wait(380);

  if (state.index < total - 1) {
    state.index += 1;
    renderQuestion(true);
  } else {
    await runAnalysis();
  }
}

function quizBack() {
  if (state.index <= 0) {
    showAgeScreen();
    return;
  }
  state.index -= 1;
  renderQuestion(true);
}

async function runAnalysis() {
  await showScreen("analyzing");
  for (let i = 0; i < ANALYZE_LINES.length; i++) {
    els.analyzingTitle.classList.add("is-fade");
    await wait(180);
    els.analyzingTitle.textContent = ANALYZE_LINES[i];
    els.analyzingTitle.classList.remove("is-fade");
    await wait(700);
  }

  state.result = analyze(state.answers, state.questions);
  syncResultUrl();
  await showResults();
}

function syncResultUrl() {
  if (!state.ageGroup || !state.result) return;
  const hash = buildResultHash(state.ageGroup, state.answers, state.questions);
  state.resultHash = hash;
  writeResultHash(hash);
}

/**
 * @param {{ skipAnimation?: boolean }} [opts]
 */
async function showResults({ skipAnimation = false } = {}) {
  state.skipReveal = skipAnimation;
  await showScreen("results", { instant: skipAnimation });
  renderResults();
  if (skipAnimation) {
    document.querySelectorAll("#screen-results .reveal").forEach((el) => el.classList.add("is-visible"));
  } else {
    observeReveals();
  }
  document.title = `${state.result.archetype.descriptor} — Analyze Me`;
}

function observeReveals() {
  const nodes = document.querySelectorAll("#screen-results .reveal:not(.is-visible)");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced || !("IntersectionObserver" in window)) {
    nodes.forEach((el) => el.classList.add("is-visible"));
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          io.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.12, rootMargin: "0px 0px -40px 0px" },
  );
  nodes.forEach((el) => io.observe(el));
}

/**
 * @param {Record<string, number>} scores
 */
function renderRadarChart(scores) {
  const svg = els.radarChart;
  if (!svg) return;

  const cx = 120;
  const cy = 120;
  const maxR = 82;
  const n = DIMENSIONS.length;
  const step = (Math.PI * 2) / n;
  const start = -Math.PI / 2;

  const pointAt = (i, pct) => {
    const angle = start + i * step;
    const r = (pct / 100) * maxR;
    return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r];
  };

  const rings = [0.25, 0.5, 0.75, 1];
  let html = "";

  for (const ring of rings) {
    const pts = DIMENSIONS.map((_, i) => {
      const angle = start + i * step;
      const r = maxR * ring;
      return `${cx + Math.cos(angle) * r},${cy + Math.sin(angle) * r}`;
    }).join(" ");
    html += `<polygon points="${pts}" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>`;
  }

  for (let i = 0; i < n; i++) {
    const [x, y] = pointAt(i, 100);
    html += `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>`;
  }

  const dataPts = DIMENSIONS.map((d, i) => pointAt(i, scores[d.key]).join(",")).join(" ");
  html += `<polygon class="radar-fill" points="${dataPts}" fill="rgba(45,212,191,0.22)" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round"/>`;

  DIMENSIONS.forEach((d, i) => {
    const [x, y] = pointAt(i, scores[d.key]);
    html += `<circle class="radar-dot" cx="${x}" cy="${y}" r="4" fill="var(--accent)"/>`;
    const [lx, ly] = pointAt(i, 118);
    html += `<text x="${lx}" y="${ly}" class="radar-label" text-anchor="middle" dominant-baseline="middle">${d.label.split(" ")[0]}</text>`;
  });

  svg.innerHTML = html;
}

function renderResults() {
  const { scores, archetype } = state.result;
  const ageLabel = AGE_GROUPS.find((g) => g.id === state.ageGroup)?.label;

  els.resultArchetypeTag.textContent = ageLabel ? `Tailored for ${ageLabel}` : "Archetype match";
  els.resultDescriptor.textContent = archetype.descriptor;
  els.resultTitle.textContent = archetype.title;
  els.resultSub.textContent = archetype.subtitle;
  els.honestQuote.textContent = `“${archetype.honest}”`;
  els.identityDescriptor.textContent = archetype.descriptor;
  els.identityTitle.textContent = archetype.title;

  const sortedDims = DIMENSIONS.map((d) => ({ ...d, value: scores[d.key] })).sort((a, b) => b.value - a.value);

  els.resultPills.innerHTML = sortedDims
    .slice(0, 3)
    .map((d) => `<span class="result-pill"><span class="result-pill-label">${d.label}</span><strong>${d.value}%</strong></span>`)
    .join("");

  renderRadarChart(scores);

  els.scoreBars.innerHTML = sortedDims
    .map(
      (d, i) => `
    <div class="bar-row" style="--i:${i}">
      <span class="bar-label">${d.label}</span>
      <div class="bar-track"><div class="bar-fill" data-score="${d.value}" style="width:0%"></div></div>
      <span class="bar-value">${d.value}%</span>
    </div>
  `,
    )
    .join("");

  const animateBars = () => {
    for (const fill of els.scoreBars.querySelectorAll(".bar-fill")) {
      fill.style.width = `${fill.dataset.score}%`;
    }
  };

  if (state.skipReveal) {
    animateBars();
  } else {
    setTimeout(animateBars, 400);
  }

  els.insightGrid.innerHTML = INSIGHTS.map(
    (item, i) => `
    <article class="insight" style="--i:${i}">
      <p class="insight-label">${item.icon} ${item.title}</p>
      <p>${archetype[item.key]}</p>
    </article>
  `,
  ).join("");

  const highlight = sortedDims.slice(0, 3);
  els.identityStats.innerHTML = highlight
    .map((h) => `<li><span>${h.label}</span><strong>${h.value}%</strong></li>`)
    .join("");

  renderSharePanel();
}

function renderSharePanel() {
  if (!els.shareGrid) return;
  els.shareGrid.innerHTML = SOCIAL_PLATFORMS.map(
    (p) => `
    <button
      type="button"
      class="share-chip share-chip--${p.icon}"
      data-share-platform="${p.id}"
      aria-label="Share on ${p.label}">
      <span class="share-chip-icon" aria-hidden="true">${shareIconSvg(p.icon)}</span>
      <span class="share-chip-label">${p.label}</span>
    </button>
  `,
  ).join("");

  if (els.shareNativeBtn) {
    const canNative = typeof navigator.share === "function";
    els.shareNativeBtn.hidden = !canNative;
    els.shareNativeBtn.classList.toggle("hidden-native", !canNative);
  }
}

/** @param {string} name */
function shareIconSvg(name) {
  const icons = {
    x: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932 6.064-6.933zm-1.291 19.497h2.039L6.486 3.24H4.298l13.312 17.41z"/></svg>`,
    whatsapp: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.435 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>`,
    facebook: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>`,
    linkedin: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/></svg>`,
    telegram: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/></svg>`,
    reddit: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0zm5.01 4.744c.688 0 1.25.561 1.25 1.249a1.25 1.25 0 0 1-2.498.056l-2.597-.547-.8 3.747c1.824.07 3.48.632 4.674 1.488.308-.309.73-.491 1.207-.491.968 0 1.754.786 1.754 1.754 0 .716-.435 1.333-1.01 1.614a3.111 3.111 0 0 1 .042.52c0 2.694-3.13 4.87-7.004 4.87-3.874 0-7.004-2.176-7.004-4.87 0-.183.015-.366.043-.534A1.748 1.748 0 0 1 4.028 12c0-.968.786-1.754 1.754-1.754.463 0 .898.196 1.207.49 1.207-.883 2.878-1.43 4.744-1.487l.885-4.182a.342.342 0 0 1 .14-.197.35.35 0 0 1 .238-.042l2.906.617a1.214 1.214 0 0 1 1.108-.701zM9.25 12C8.561 12 8 12.562 8 13.25c0 .687.561 1.248 1.25 1.248.687 0 1.248-.561 1.248-1.249 0-.688-.561-1.249-1.249-1.249zm5.5 0c-.687 0-1.248.561-1.248 1.25 0 .687.561 1.248 1.249 1.248.688 0 1.249-.561 1.249-1.249 0-.687-.562-1.249-1.25-1.249zm-5.466 3.99a.327.327 0 0 0-.231.094.33.33 0 0 0 0 .463c.842.842 2.484.913 2.961.913.477 0 2.105-.056 2.961-.913a.361.361 0 0 0 .029-.463.33.33 0 0 0-.464 0c-.547.533-1.684.73-2.512.73-.828 0-1.979-.196-2.512-.73a.326.326 0 0 0-.232-.095z"/></svg>`,
  };
  return icons[name] || "";
}

function getShareContext() {
  if (!state.resultHash) syncResultUrl();
  const url = getShareableUrl(state.resultHash);
  return getSharePayload(state.result, url);
}

function shareToSocial(platform) {
  if (!state.result) return;
  openSocialShare(platform, getShareContext());
}

async function shareNative() {
  if (!state.result) return;
  const payload = getShareContext();
  try {
    await navigator.share({
      title: payload.title,
      text: payload.message,
      url: payload.url,
    });
  } catch {
    /* cancelled */
  }
}

function resetToHome() {
  clearResultHash();
  state.index = 0;
  state.answers = {};
  state.result = null;
  state.ageGroup = null;
  state.questions = [];
  state.resultHash = "";
  document.title = "Analyze Me — How predictable are you?";
  showScreen("landing");
}

function restart() {
  clearResultHash();
  state.resultHash = "";
  document.title = "Analyze Me — How predictable are you?";
  showAgeScreen();
}

async function copyResultLink() {
  if (!state.resultHash) {
    syncResultUrl();
  }
  const url = getShareableUrl(state.resultHash);
  try {
    await navigator.clipboard.writeText(url);
    showToast("Link copied — refresh-safe");
  } catch {
    showToast("Couldn’t copy link");
  }
}

/**
 * @param {string} message
 */
function showToast(message) {
  els.toast.hidden = false;
  els.toast.textContent = message;
  requestAnimationFrame(() => els.toast.classList.add("is-show"));
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => {
    els.toast.classList.remove("is-show");
    setTimeout(() => {
      els.toast.hidden = true;
    }, 350);
  }, 2200);
}

function bindActions() {
  document.addEventListener("click", (e) => {
    const social = e.target.closest("[data-share-platform]");
    if (social?.dataset.sharePlatform) {
      shareToSocial(social.dataset.sharePlatform);
      return;
    }

    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === "start-age") showAgeScreen();
    else if (action === "age-back") resetToHome();
    else if (action === "quiz-back") quizBack();
    else if (action === "home") resetToHome();
    else if (action === "restart") restart();
    else if (action === "share-native" || action === "share") shareNative();
    else if (action === "copy-link") copyResultLink();
  });
}

function initParticles() {
  const canvas = document.getElementById("particles");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let w = 0;
  let h = 0;
  /** @type {{ x: number, y: number, r: number, vx: number, vy: number, a: number }[]} */
  let dots = [];

  function resize() {
    w = canvas.width = window.innerWidth;
    h = canvas.height = window.innerHeight;
    const count = Math.min(48, Math.floor((w * h) / 28000));
    dots = Array.from({ length: count }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: Math.random() * 1.6 + 0.4,
      vx: (Math.random() - 0.5) * 0.25,
      vy: (Math.random() - 0.5) * 0.25,
      a: Math.random() * 0.35 + 0.1,
    }));
  }

  function tick() {
    ctx.clearRect(0, 0, w, h);
    for (const d of dots) {
      if (!reduced) {
        d.x += d.vx;
        d.y += d.vy;
        if (d.x < 0 || d.x > w) d.vx *= -1;
        if (d.y < 0 || d.y > h) d.vy *= -1;
      }
      ctx.beginPath();
      ctx.fillStyle = `rgba(94, 234, 212, ${d.a})`;
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    requestAnimationFrame(tick);
  }

  resize();
  window.addEventListener("resize", resize);
  tick();
}

async function tryRestoreFromUrl() {
  const restored = parseResultFromHash(location.hash);
  if (!restored) return;

  state.ageGroup = restored.ageGroup;
  state.questions = restored.questions;
  state.answers = restored.answers;
  state.result = restored.result;
  state.resultHash = location.hash;

  document.querySelectorAll(".screen").forEach((s) => {
    s.hidden = true;
    s.classList.remove("screen-active");
  });

  await showResults({ skipAnimation: true });
}

function initHashListener() {
  window.addEventListener("hashchange", () => {
    if (state.screen === "results" && location.hash === state.resultHash) return;
    if (location.hash.startsWith("#r=")) {
      tryRestoreFromUrl();
    } else if (state.screen === "results") {
      resetToHome();
    }
  });
}

bindActions();
initParticles();
initHashListener();
tryRestoreFromUrl();
