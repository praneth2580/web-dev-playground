/** @typedef {{ id: string, label: string, text: string, scores: Record<string, number> }} Answer */
/** @typedef {{ id: string, text: string, answers: Answer[] }} Question */

export const DIMENSIONS = [
  { key: "curiosity", label: "Curiosity" },
  { key: "chaos", label: "Chaos" },
  { key: "confidence", label: "Confidence" },
  { key: "procrastination", label: "Procrastination" },
  { key: "social", label: "Social Energy" },
  { key: "risk", label: "Risk Taking" },
];

export const AGE_GROUPS = [
  { id: "gen-z", label: "Under 25", sub: "Student or early career" },
  { id: "millennial", label: "25–39", sub: "Building work and life" },
  { id: "gen-x", label: "40–55", sub: "Mid-career and family years" },
  { id: "boomer-plus", label: "55+", sub: "Established life stage" },
];

/** Shared score vectors — same psychology mapping across all age banks. */
const S = {
  q1: [
    { id: "a", label: "A", scores: { curiosity: 1, chaos: 0, confidence: 2, procrastination: 0, social: 0, risk: 0 } },
    { id: "b", label: "B", scores: { curiosity: 1, chaos: 1, confidence: 0, procrastination: 3, social: 0, risk: 0 } },
    { id: "c", label: "C", scores: { curiosity: 2, chaos: 2, confidence: 2, procrastination: 0, social: 3, risk: 2 } },
    { id: "d", label: "D", scores: { curiosity: 3, chaos: 3, confidence: 1, procrastination: 1, social: 0, risk: 2 } },
  ],
  q2: [
    { id: "a", label: "A", scores: { curiosity: 1, chaos: 1, confidence: 0, procrastination: 1, social: 1, risk: 0 } },
    { id: "b", label: "B", scores: { curiosity: 1, chaos: 0, confidence: 3, procrastination: 0, social: 2, risk: 2 } },
    { id: "c", label: "C", scores: { curiosity: 1, chaos: 0, confidence: 1, procrastination: 2, social: 0, risk: 0 } },
    { id: "d", label: "D", scores: { curiosity: 0, chaos: 2, confidence: 2, procrastination: 1, social: 1, risk: 1 } },
  ],
  q3: [
    { id: "a", label: "A", scores: { curiosity: 1, chaos: 1, confidence: 2, procrastination: 3, social: 0, risk: 1 } },
    { id: "b", label: "B", scores: { curiosity: 2, chaos: 0, confidence: 1, procrastination: 1, social: 2, risk: 0 } },
    { id: "c", label: "C", scores: { curiosity: 2, chaos: 3, confidence: 2, procrastination: 0, social: 1, risk: 3 } },
    { id: "d", label: "D", scores: { curiosity: 1, chaos: 0, confidence: 2, procrastination: 0, social: 2, risk: 1 } },
  ],
  q4: [
    { id: "a", label: "A", scores: { curiosity: 2, chaos: 0, confidence: 1, procrastination: 0, social: 1, risk: 0 } },
    { id: "b", label: "B", scores: { curiosity: 1, chaos: 2, confidence: 3, procrastination: 0, social: 3, risk: 2 } },
    { id: "c", label: "C", scores: { curiosity: 2, chaos: 0, confidence: 0, procrastination: 1, social: 0, risk: 0 } },
    { id: "d", label: "D", scores: { curiosity: 1, chaos: 1, confidence: 1, procrastination: 0, social: 0, risk: 0 } },
  ],
  q5: [
    { id: "a", label: "A", scores: { curiosity: 1, chaos: 0, confidence: 2, procrastination: 1, social: 0, risk: 1 } },
    { id: "b", label: "B", scores: { curiosity: 2, chaos: 3, confidence: 2, procrastination: 0, social: 1, risk: 3 } },
    { id: "c", label: "C", scores: { curiosity: 1, chaos: 0, confidence: 0, procrastination: 2, social: 0, risk: 0 } },
    { id: "d", label: "D", scores: { curiosity: 1, chaos: 0, confidence: 3, procrastination: 0, social: 1, risk: 2 } },
  ],
  q6: [
    { id: "a", label: "A", scores: { curiosity: 0, chaos: 0, confidence: 2, procrastination: 0, social: 0, risk: 0 } },
    { id: "b", label: "B", scores: { curiosity: 3, chaos: 2, confidence: 1, procrastination: 2, social: 0, risk: 1 } },
    { id: "c", label: "C", scores: { curiosity: 2, chaos: 3, confidence: 1, procrastination: 2, social: 0, risk: 1 } },
    { id: "d", label: "D", scores: { curiosity: 1, chaos: 1, confidence: 1, procrastination: 2, social: 3, risk: 0 } },
  ],
  q7: [
    { id: "a", label: "A", scores: { curiosity: 1, chaos: 3, confidence: 2, procrastination: 0, social: 2, risk: 2 } },
    { id: "b", label: "B", scores: { curiosity: 1, chaos: 0, confidence: 1, procrastination: 1, social: 1, risk: 0 } },
    { id: "c", label: "C", scores: { curiosity: 2, chaos: 2, confidence: 1, procrastination: 1, social: 1, risk: 1 } },
    { id: "d", label: "D", scores: { curiosity: 1, chaos: 0, confidence: 1, procrastination: 0, social: 2, risk: 0 } },
  ],
  q8: [
    { id: "a", label: "A", scores: { curiosity: 1, chaos: 0, confidence: 3, procrastination: 0, social: 2, risk: 1 } },
    { id: "b", label: "B", scores: { curiosity: 1, chaos: 1, confidence: 1, procrastination: 0, social: 3, risk: 0 } },
    { id: "c", label: "C", scores: { curiosity: 2, chaos: 0, confidence: 1, procrastination: 0, social: 0, risk: 0 } },
    { id: "d", label: "D", scores: { curiosity: 1, chaos: 2, confidence: 2, procrastination: 0, social: 2, risk: 2 } },
  ],
  q9: [
    { id: "a", label: "A", scores: { curiosity: 3, chaos: 3, confidence: 2, procrastination: 0, social: 2, risk: 3 } },
    { id: "b", label: "B", scores: { curiosity: 1, chaos: 0, confidence: 1, procrastination: 1, social: 0, risk: 0 } },
    { id: "c", label: "C", scores: { curiosity: 1, chaos: 2, confidence: 2, procrastination: 0, social: 3, risk: 1 } },
    { id: "d", label: "D", scores: { curiosity: 3, chaos: 1, confidence: 1, procrastination: 2, social: 0, risk: 1 } },
  ],
  q10: [
    { id: "a", label: "A", scores: { curiosity: 0, chaos: 1, confidence: 3, procrastination: 0, social: 0, risk: 2 } },
    { id: "b", label: "B", scores: { curiosity: 2, chaos: 0, confidence: 1, procrastination: 2, social: 0, risk: 0 } },
    { id: "c", label: "C", scores: { curiosity: 0, chaos: 1, confidence: 1, procrastination: 2, social: 2, risk: 0 } },
    { id: "d", label: "D", scores: { curiosity: 1, chaos: 1, confidence: 0, procrastination: 2, social: 0, risk: 0 } },
  ],
  q11: [
    { id: "a", label: "A", scores: { curiosity: 3, chaos: 3, confidence: 2, procrastination: 1, social: 0, risk: 2 } },
    { id: "b", label: "B", scores: { curiosity: 2, chaos: 1, confidence: 2, procrastination: 0, social: 3, risk: 1 } },
    { id: "c", label: "C", scores: { curiosity: 1, chaos: 1, confidence: 0, procrastination: 3, social: 0, risk: 0 } },
    { id: "d", label: "D", scores: { curiosity: 1, chaos: 0, confidence: 2, procrastination: 0, social: 0, risk: 0 } },
  ],
  q12: [
    { id: "a", label: "A", scores: { curiosity: 1, chaos: 2, confidence: 2, procrastination: 2, social: 1, risk: 1 } },
    { id: "b", label: "B", scores: { curiosity: 2, chaos: 3, confidence: 2, procrastination: 1, social: 2, risk: 3 } },
    { id: "c", label: "C", scores: { curiosity: 2, chaos: 0, confidence: 1, procrastination: 1, social: 0, risk: 0 } },
    { id: "d", label: "D", scores: { curiosity: 1, chaos: 0, confidence: 1, procrastination: 3, social: 1, risk: 0 } },
  ],
};

/** @type {Record<string, { id: string, prompts: string[], answers: string[][] }>} */
const BANK_TEMPLATES = {
  "gen-z": {
    prompts: [
      "You suddenly have an entire day with absolutely nothing planned. What do you actually do?",
      "A friend texts “we need to talk.” Your first instinct is…",
      "You’re given a project with a vague brief and a tight deadline. You…",
      "At a party where you know almost nobody, you…",
      "Someone offers you a risky opportunity with high upside. You…",
      "Your browser currently has…",
      "When plans change last minute, you…",
      "You’re wrong about something in a group setting. You…",
      "Your ideal weekend vibe is…",
      "A decision that doesn’t matter that much still takes you…",
      "When you’re bored, you usually…",
      "If your life had a subtitle right now, it would be…",
    ],
    answers: [
      ["Finally get things done.", "Probably spend half the day on my phone.", "Make spontaneous plans.", "Start something random and become obsessed with it."],
      ["Replay every conversation from the last six months.", "Reply immediately — better to know.", "Leave them on read until I have a strategy.", "Assume it’s fine. It’s probably fine. Right?"],
      ["Build a plan, then ignore it until day three.", "Ask seventeen clarifying questions first.", "Start making things and figure it out mid-flight.", "Quietly become the person everyone relies on."],
      ["Find one person and have a deep conversation.", "Become mysteriously magnetic within twenty minutes.", "Hover near the snacks and observe the ecosystem.", "Leave early and call it “protecting my energy.”"],
      ["Run the numbers. Twice.", "Say yes before your brain can veto it.", "Sleep on it, then sleep on it again.", "Negotiate the risk down, then take it."],
      ["Three tabs. I’m not an animal.", "Enough tabs to qualify as a research archive.", "I don’t know. I stopped counting.", "Mostly group chats and one unfinished draft."],
      ["Adapt instantly. Chaos is my cardio.", "Need a moment to rewrite the mental script.", "Secretly prefer the new plan anyway.", "Pretend it’s fine while recalculating everything."],
      ["Admit it cleanly and move on.", "Soft-land it with diplomacy and a joke.", "Quietly update your model of reality.", "Defend it for a bit, then pivot with style."],
      ["One big adventure, zero itinerary.", "A carefully curated rest schedule.", "Friends, food, and mild chaos.", "Disappearing into a rabbit hole of interest."],
      ["Thirty seconds. Next.", "Long enough to open a comparison spreadsheet.", "I outsource it to whoever cares more.", "I pick something, then rethink it at 1 a.m."],
      ["Start a new obsession with dangerous speed.", "Reach out to someone interesting.", "Scroll until the boredom becomes philosophical.", "Organize something that didn’t ask to be organized."],
      ["“I have a system. It’s just… flexible.”", "“Currently collecting plot twists.”", "“Quietly watching. Loudly thinking.”", "“Almost ready. Always almost ready.”"],
    ],
  },
  millennial: {
    prompts: [
      "You wake up on a rare day off with zero obligations. What actually happens?",
      "Someone you care about says “can we talk later?” You…",
      "Your manager assigns a vague project with an unrealistic deadline. You…",
      "At a networking event or party where you know few people, you…",
      "A promising but uncertain opportunity lands in your lap. You…",
      "Your inbox / notifications situation right now is best described as…",
      "When plans change at the last minute, you…",
      "You realize you were wrong in a meeting or group discussion. You…",
      "Your ideal weekend looks like…",
      "Even a low-stakes decision (where to eat, what to watch) takes you…",
      "When you have unexpected downtime, you tend to…",
      "If your life had a tagline right now, it would be…",
    ],
    answers: [
      ["Tackle the backlog I’ve been avoiding.", "Relax — and somehow still end up on my phone.", "Text friends and see what happens.", "Start a side project and lose track of time."],
      ["Spiral through every possible meaning.", "Ask when, and get it over with.", "Wait until I’m mentally prepared to respond.", "Tell myself it’s probably nothing serious."],
      ["Outline a plan, then procrastinate until pressure kicks in.", "Clarify expectations before committing.", "Dive in and adjust as you go.", "Step up and coordinate the team quietly."],
      ["Find one good conversation and stay there.", "Work the room until it feels familiar.", "Observe from a comfortable corner.", "Leave once the social battery hits empty."],
      ["Research it thoroughly first.", "Jump in while momentum is high.", "Need a few days to feel sure.", "Reduce the risk, then commit."],
      ["Under control — I keep a clean inbox.", "Organized chaos with too many saved links.", "Honestly? I’ve given up counting.", "Mostly messages from work and family threads."],
      ["Roll with it — change keeps things interesting.", "Need a minute to adjust mentally.", "Often prefer the new plan anyway.", "Stay calm while replanning in my head."],
      ["Own it directly and move forward.", "Handle it gracefully without making it awkward.", "Note it internally and update my approach.", "Hold my ground briefly, then adapt."],
      ["An unplanned trip or big outing.", "Rest, routine, and recovery.", "Good food with people I like.", "A deep dive into a hobby or interest."],
      ["Seconds — good enough is fine.", "Long enough to compare every option.", "Defer to whoever has stronger opinions.", "Decide, then second-guess later that night."],
      ["Pick up a new interest fast.", "Call or meet someone I’ve been meaning to.", "Scroll or stream until time disappears.", "Tidy, plan, or optimize something."],
      ["“Structured chaos — mostly on purpose.”", "“Plot twists welcome.”", "“Thinking more than I say.”", "“Ready soon. Always soon.”"],
    ],
  },
  "gen-x": {
    prompts: [
      "You have an unexpected free day with no appointments. What do you do?",
      "A family member or colleague says “we should talk.” Your first thought is…",
      "You’re handed an unclear assignment with a firm due date. You…",
      "At a work event, reunion, or gathering where you know few people, you…",
      "A career or financial opportunity comes with real uncertainty. You…",
      "Your desk, calendar, or to-do list currently reflects…",
      "When schedules shift at the last minute, you…",
      "You’re corrected in front of others about something you said. You…",
      "Your preferred way to spend a weekend is…",
      "A minor decision you don’t care much about still costs you…",
      "When you find yourself with idle time, you usually…",
      "The phrase that best describes your life right now is…",
    ],
    answers: [
      ["Handle errands and responsibilities I’ve postponed.", "Rest — and maybe lose time to TV or the paper.", "Make plans with family or friends.", "Start a home or personal project and get absorbed."],
      ["Review what might have caused it.", "Address it promptly — clarity is better.", "Wait until I can speak privately and calmly.", "Assume it will work out until proven otherwise."],
      ["Plan it out, then work closer to the deadline.", "Ask questions until the scope is clear.", "Begin working and refine as you learn.", "Take charge so others can focus on their parts."],
      ["Talk in depth with one or two people.", "Meet people and keep conversations moving.", "Stay on the edges and watch the room.", "Head out when I’ve had enough social time."],
      ["Weigh pros, cons, and contingencies carefully.", "Take the leap if the upside feels worth it.", "Sleep on it — possibly more than once.", "Negotiate terms, then move forward."],
      ["Order and priorities I can trust.", "More projects started than finished.", "A manageable mess I’ve learned to live with.", "A mix of family obligations and unfinished tasks."],
      ["Adjust quickly — flexibility has kept me going.", "Need time to reset my expectations.", "Often find the new plan suits me better.", "Stay composed while reorganizing the day."],
      ["Acknowledge it and continue.", "Correct it without embarrassing anyone.", "Reflect on it privately afterward.", "Stand by my view briefly, then concede gracefully."],
      ["Travel, activity, or something unplanned.", "Quiet time at home.", "Time with family or close friends.", "A focused personal interest or hobby."],
      ["Almost no time at all.", "More time than it deserves — I compare options.", "I let someone else decide.", "I choose, then reconsider later."],
      ["Immerse myself in something new.", "Catch up with people I value.", "Relax with media until time passes.", "Organize, fix, or improve something at home."],
      ["“I have a plan — flexible, but a plan.”", "“Life keeps throwing curveballs.”", "“Observe first, speak when it matters.”", "“Almost there — always almost there.”"],
    ],
  },
  "boomer-plus": {
    prompts: [
      "You wake up with a completely open day ahead of you. How do you spend it?",
      "Someone close to you says “we need to have a conversation.” You…",
      "You receive an assignment with unclear instructions and a fixed deadline. You…",
      "At a community event or social gathering where you know few people, you…",
      "An important opportunity arises that involves some risk. You…",
      "Your household tasks or personal projects are currently…",
      "When plans change unexpectedly, you…",
      "You discover you were mistaken during a discussion with others. You…",
      "Your ideal way to spend free time is…",
      "Even a small everyday choice can take you…",
      "When you have nothing pressing to do, you…",
      "The line that best fits your life at the moment is…",
    ],
    answers: [
      ["Take care of things I’ve been putting off.", "Enjoy a slower day and rest.", "Visit or call family and friends.", "Begin a project and stay with it for hours."],
      ["Think through what it might be about.", "Speak with them as soon as possible.", "Wait until we can talk properly in person.", "Trust that it will be fine until I hear more."],
      ["Make a list, then work steadily toward the date.", "Ask for clarification before starting.", "Start working and learn as I go.", "Help coordinate so the work gets done well."],
      ["Have a meaningful talk with one person.", "Introduce myself and join conversations.", "Listen and observe before participating.", "Stay briefly, then leave when I’m ready."],
      ["Consider it carefully and consult trusted advice.", "Move forward if the potential reward is strong.", "Take time to feel confident in the choice.", "Adjust the terms to something acceptable, then proceed."],
      ["Well organized and under control.", "Full of ideas I’m still working through.", "Busy enough that some things wait their turn.", "Shared between family needs and my own plans."],
      ["Adapt — life rarely goes exactly as planned.", "Need a moment to adjust.", "Often welcome the change once I accept it.", "Stay steady and rearrange what’s needed."],
      ["Accept it honestly and continue.", "Correct myself respectfully.", "Think it over on my own afterward.", "Explain my view, then accept better information."],
      ["An outing or visit somewhere new.", "Peace and quiet at home.", "Time with loved ones.", "Reading, learning, or a favorite hobby."],
      ["Very little time — I decide and move on.", "Longer than necessary — I weigh the options.", "I ask someone I trust for input.", "I choose, then think about it again later."],
      ["Explore a subject that catches my interest.", "Reach out to someone I haven’t spoken to in a while.", "Relax with a book, show, or quiet activity.", "Tend to home, garden, or personal organization."],
      ["“I keep things steady — with room to adjust.”", "“Life still surprises me.”", "“I watch carefully before I speak.”", "“Prepared — and patiently getting there.”"],
    ],
  },
};

/**
 * @param {string} ageId
 * @param {string} qKey
 * @param {number} qi
 * @param {typeof S.q1} scoreRow
 * @param {string} prompt
 * @param {string[]} texts
 * @returns {Question}
 */
function buildQuestion(ageId, qKey, qi, scoreRow, prompt, texts) {
  return {
    id: `${ageId}-${qKey}`,
    text: prompt,
    answers: scoreRow.map((row, i) => ({
      ...row,
      text: texts[i],
    })),
  };
}

/**
 * @param {string} ageId
 * @returns {Question[]}
 */
function buildBank(ageId) {
  const tpl = BANK_TEMPLATES[ageId];
  const keys = /** @type {(keyof typeof S)[]} */ ([
    "q1", "q2", "q3", "q4", "q5", "q6", "q7", "q8", "q9", "q10", "q11", "q12",
  ]);
  return keys.map((key, i) =>
    buildQuestion(ageId, key, i, S[key], tpl.prompts[i], tpl.answers[i]),
  );
}

/** @type {Record<string, Question[]>} */
export const QUESTION_BANKS = {
  "gen-z": buildBank("gen-z"),
  millennial: buildBank("millennial"),
  "gen-x": buildBank("gen-x"),
  "boomer-plus": buildBank("boomer-plus"),
};

/** @param {string} ageGroupId */
export function getQuestions(ageGroupId) {
  return QUESTION_BANKS[ageGroupId] || QUESTION_BANKS.millennial;
}

/** Default bank (legacy export). */
export const QUESTIONS = QUESTION_BANKS["gen-z"];
