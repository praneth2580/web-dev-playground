/** @typedef {{ id: string, label: string, text: string, scores: Record<string, number> }} Answer */
/** @typedef {{ id: string, key: string, text: string, answers: Answer[] }} Question */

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

/** How many questions each playthrough uses. */
export const QUIZ_LENGTH = 12;

/**
 * Score vectors for answer A–D. Index aligns with each bank’s item list.
 * @type {{ id: string, label: string, scores: Record<string, number> }[][]}
 */
const SCORE_ROWS = [
  // 0 free day / open time
  [
    { id: "a", label: "A", scores: { curiosity: 1, chaos: 0, confidence: 2, procrastination: 0, social: 0, risk: 0 } },
    { id: "b", label: "B", scores: { curiosity: 1, chaos: 1, confidence: 0, procrastination: 3, social: 0, risk: 0 } },
    { id: "c", label: "C", scores: { curiosity: 2, chaos: 2, confidence: 2, procrastination: 0, social: 3, risk: 2 } },
    { id: "d", label: "D", scores: { curiosity: 3, chaos: 3, confidence: 1, procrastination: 1, social: 0, risk: 2 } },
  ],
  // 1 tense message / we need to talk
  [
    { id: "a", label: "A", scores: { curiosity: 1, chaos: 1, confidence: 0, procrastination: 1, social: 1, risk: 0 } },
    { id: "b", label: "B", scores: { curiosity: 1, chaos: 0, confidence: 3, procrastination: 0, social: 2, risk: 2 } },
    { id: "c", label: "C", scores: { curiosity: 1, chaos: 0, confidence: 1, procrastination: 2, social: 0, risk: 0 } },
    { id: "d", label: "D", scores: { curiosity: 0, chaos: 2, confidence: 2, procrastination: 1, social: 1, risk: 1 } },
  ],
  // 2 vague deadline / unclear work
  [
    { id: "a", label: "A", scores: { curiosity: 1, chaos: 1, confidence: 2, procrastination: 3, social: 0, risk: 1 } },
    { id: "b", label: "B", scores: { curiosity: 2, chaos: 0, confidence: 1, procrastination: 1, social: 2, risk: 0 } },
    { id: "c", label: "C", scores: { curiosity: 2, chaos: 3, confidence: 2, procrastination: 0, social: 1, risk: 3 } },
    { id: "d", label: "D", scores: { curiosity: 1, chaos: 0, confidence: 2, procrastination: 0, social: 2, risk: 1 } },
  ],
  // 3 social room / strangers
  [
    { id: "a", label: "A", scores: { curiosity: 2, chaos: 0, confidence: 1, procrastination: 0, social: 1, risk: 0 } },
    { id: "b", label: "B", scores: { curiosity: 1, chaos: 2, confidence: 3, procrastination: 0, social: 3, risk: 2 } },
    { id: "c", label: "C", scores: { curiosity: 2, chaos: 0, confidence: 0, procrastination: 1, social: 0, risk: 0 } },
    { id: "d", label: "D", scores: { curiosity: 1, chaos: 1, confidence: 1, procrastination: 0, social: 0, risk: 0 } },
  ],
  // 4 risky opportunity
  [
    { id: "a", label: "A", scores: { curiosity: 1, chaos: 0, confidence: 2, procrastination: 1, social: 0, risk: 1 } },
    { id: "b", label: "B", scores: { curiosity: 2, chaos: 3, confidence: 2, procrastination: 0, social: 1, risk: 3 } },
    { id: "c", label: "C", scores: { curiosity: 1, chaos: 0, confidence: 0, procrastination: 2, social: 0, risk: 0 } },
    { id: "d", label: "D", scores: { curiosity: 1, chaos: 0, confidence: 3, procrastination: 0, social: 1, risk: 2 } },
  ],
  // 5 digital mess / tabs / inbox
  [
    { id: "a", label: "A", scores: { curiosity: 0, chaos: 0, confidence: 2, procrastination: 0, social: 0, risk: 0 } },
    { id: "b", label: "B", scores: { curiosity: 3, chaos: 2, confidence: 1, procrastination: 2, social: 0, risk: 1 } },
    { id: "c", label: "C", scores: { curiosity: 2, chaos: 3, confidence: 1, procrastination: 2, social: 0, risk: 1 } },
    { id: "d", label: "D", scores: { curiosity: 1, chaos: 1, confidence: 1, procrastination: 2, social: 3, risk: 0 } },
  ],
  // 6 plans change
  [
    { id: "a", label: "A", scores: { curiosity: 1, chaos: 3, confidence: 2, procrastination: 0, social: 2, risk: 2 } },
    { id: "b", label: "B", scores: { curiosity: 1, chaos: 0, confidence: 1, procrastination: 1, social: 1, risk: 0 } },
    { id: "c", label: "C", scores: { curiosity: 2, chaos: 2, confidence: 1, procrastination: 1, social: 1, risk: 1 } },
    { id: "d", label: "D", scores: { curiosity: 1, chaos: 0, confidence: 1, procrastination: 0, social: 2, risk: 0 } },
  ],
  // 7 being wrong publicly
  [
    { id: "a", label: "A", scores: { curiosity: 1, chaos: 0, confidence: 3, procrastination: 0, social: 2, risk: 1 } },
    { id: "b", label: "B", scores: { curiosity: 1, chaos: 1, confidence: 1, procrastination: 0, social: 3, risk: 0 } },
    { id: "c", label: "C", scores: { curiosity: 2, chaos: 0, confidence: 1, procrastination: 0, social: 0, risk: 0 } },
    { id: "d", label: "D", scores: { curiosity: 1, chaos: 2, confidence: 2, procrastination: 0, social: 2, risk: 2 } },
  ],
  // 8 ideal weekend / free time vibe
  [
    { id: "a", label: "A", scores: { curiosity: 3, chaos: 3, confidence: 2, procrastination: 0, social: 2, risk: 3 } },
    { id: "b", label: "B", scores: { curiosity: 1, chaos: 0, confidence: 1, procrastination: 1, social: 0, risk: 0 } },
    { id: "c", label: "C", scores: { curiosity: 1, chaos: 2, confidence: 2, procrastination: 0, social: 3, risk: 1 } },
    { id: "d", label: "D", scores: { curiosity: 3, chaos: 1, confidence: 1, procrastination: 2, social: 0, risk: 1 } },
  ],
  // 9 low-stakes decisions
  [
    { id: "a", label: "A", scores: { curiosity: 0, chaos: 1, confidence: 3, procrastination: 0, social: 0, risk: 2 } },
    { id: "b", label: "B", scores: { curiosity: 2, chaos: 0, confidence: 1, procrastination: 2, social: 0, risk: 0 } },
    { id: "c", label: "C", scores: { curiosity: 0, chaos: 1, confidence: 1, procrastination: 2, social: 2, risk: 0 } },
    { id: "d", label: "D", scores: { curiosity: 1, chaos: 1, confidence: 0, procrastination: 2, social: 0, risk: 0 } },
  ],
  // 10 boredom response
  [
    { id: "a", label: "A", scores: { curiosity: 3, chaos: 3, confidence: 2, procrastination: 1, social: 0, risk: 2 } },
    { id: "b", label: "B", scores: { curiosity: 2, chaos: 1, confidence: 2, procrastination: 0, social: 3, risk: 1 } },
    { id: "c", label: "C", scores: { curiosity: 1, chaos: 1, confidence: 0, procrastination: 3, social: 0, risk: 0 } },
    { id: "d", label: "D", scores: { curiosity: 1, chaos: 0, confidence: 2, procrastination: 0, social: 0, risk: 0 } },
  ],
  // 11 life subtitle / tagline
  [
    { id: "a", label: "A", scores: { curiosity: 1, chaos: 2, confidence: 2, procrastination: 2, social: 1, risk: 1 } },
    { id: "b", label: "B", scores: { curiosity: 2, chaos: 3, confidence: 2, procrastination: 1, social: 2, risk: 3 } },
    { id: "c", label: "C", scores: { curiosity: 2, chaos: 0, confidence: 1, procrastination: 1, social: 0, risk: 0 } },
    { id: "d", label: "D", scores: { curiosity: 1, chaos: 0, confidence: 1, procrastination: 3, social: 1, risk: 0 } },
  ],
  // 12 conflict / confrontation style
  [
    { id: "a", label: "A", scores: { curiosity: 1, chaos: 0, confidence: 3, procrastination: 0, social: 1, risk: 2 } },
    { id: "b", label: "B", scores: { curiosity: 2, chaos: 1, confidence: 1, procrastination: 1, social: 3, risk: 0 } },
    { id: "c", label: "C", scores: { curiosity: 1, chaos: 0, confidence: 0, procrastination: 2, social: 0, risk: 0 } },
    { id: "d", label: "D", scores: { curiosity: 2, chaos: 2, confidence: 2, procrastination: 0, social: 1, risk: 2 } },
  ],
  // 13 learning / new skill
  [
    { id: "a", label: "A", scores: { curiosity: 3, chaos: 1, confidence: 2, procrastination: 0, social: 0, risk: 1 } },
    { id: "b", label: "B", scores: { curiosity: 2, chaos: 3, confidence: 1, procrastination: 1, social: 1, risk: 2 } },
    { id: "c", label: "C", scores: { curiosity: 1, chaos: 0, confidence: 1, procrastination: 3, social: 0, risk: 0 } },
    { id: "d", label: "D", scores: { curiosity: 1, chaos: 0, confidence: 2, procrastination: 0, social: 3, risk: 1 } },
  ],
  // 14 money / spend impulse
  [
    { id: "a", label: "A", scores: { curiosity: 1, chaos: 0, confidence: 2, procrastination: 0, social: 0, risk: 0 } },
    { id: "b", label: "B", scores: { curiosity: 2, chaos: 2, confidence: 2, procrastination: 0, social: 1, risk: 3 } },
    { id: "c", label: "C", scores: { curiosity: 1, chaos: 1, confidence: 0, procrastination: 2, social: 2, risk: 1 } },
    { id: "d", label: "D", scores: { curiosity: 2, chaos: 0, confidence: 1, procrastination: 1, social: 0, risk: 1 } },
  ],
  // 15 morning / night energy
  [
    { id: "a", label: "A", scores: { curiosity: 1, chaos: 0, confidence: 2, procrastination: 0, social: 1, risk: 1 } },
    { id: "b", label: "B", scores: { curiosity: 2, chaos: 2, confidence: 1, procrastination: 2, social: 0, risk: 1 } },
    { id: "c", label: "C", scores: { curiosity: 1, chaos: 3, confidence: 2, procrastination: 1, social: 2, risk: 2 } },
    { id: "d", label: "D", scores: { curiosity: 0, chaos: 0, confidence: 1, procrastination: 1, social: 0, risk: 0 } },
  ],
  // 16 feedback received
  [
    { id: "a", label: "A", scores: { curiosity: 2, chaos: 0, confidence: 3, procrastination: 0, social: 1, risk: 1 } },
    { id: "b", label: "B", scores: { curiosity: 1, chaos: 1, confidence: 0, procrastination: 1, social: 2, risk: 0 } },
    { id: "c", label: "C", scores: { curiosity: 3, chaos: 1, confidence: 1, procrastination: 0, social: 0, risk: 0 } },
    { id: "d", label: "D", scores: { curiosity: 1, chaos: 2, confidence: 2, procrastination: 0, social: 1, risk: 2 } },
  ],
  // 17 group chat / group dynamics
  [
    { id: "a", label: "A", scores: { curiosity: 1, chaos: 2, confidence: 2, procrastination: 0, social: 3, risk: 1 } },
    { id: "b", label: "B", scores: { curiosity: 2, chaos: 0, confidence: 1, procrastination: 1, social: 1, risk: 0 } },
    { id: "c", label: "C", scores: { curiosity: 1, chaos: 1, confidence: 0, procrastination: 2, social: 0, risk: 0 } },
    { id: "d", label: "D", scores: { curiosity: 2, chaos: 3, confidence: 2, procrastination: 1, social: 2, risk: 2 } },
  ],
  // 18 unfinished projects
  [
    { id: "a", label: "A", scores: { curiosity: 1, chaos: 0, confidence: 2, procrastination: 0, social: 0, risk: 1 } },
    { id: "b", label: "B", scores: { curiosity: 3, chaos: 2, confidence: 1, procrastination: 2, social: 0, risk: 1 } },
    { id: "c", label: "C", scores: { curiosity: 1, chaos: 1, confidence: 0, procrastination: 3, social: 1, risk: 0 } },
    { id: "d", label: "D", scores: { curiosity: 2, chaos: 1, confidence: 2, procrastination: 1, social: 2, risk: 1 } },
  ],
  // 19 identity / how you’d describe yourself
  [
    { id: "a", label: "A", scores: { curiosity: 2, chaos: 1, confidence: 3, procrastination: 0, social: 1, risk: 2 } },
    { id: "b", label: "B", scores: { curiosity: 3, chaos: 3, confidence: 1, procrastination: 1, social: 1, risk: 2 } },
    { id: "c", label: "C", scores: { curiosity: 1, chaos: 0, confidence: 1, procrastination: 1, social: 0, risk: 0 } },
    { id: "d", label: "D", scores: { curiosity: 1, chaos: 1, confidence: 1, procrastination: 2, social: 3, risk: 0 } },
  ],
];

/**
 * @typedef {{ key: string, prompt: string, answers: string[] }} BankItem
 * @type {Record<string, BankItem[]>}
 */
const BANK_ITEMS = {
  "gen-z": [
    {
      key: "01",
      prompt: "Your phone hits 20% and you’re out for the night. You…",
      answers: [
        "Hunt a charger like it’s a side quest.",
        "Keep using it until it dies mid-story.",
        "Borrow someone’s battery pack with zero shame.",
        "Go analog and somehow enjoy it.",
      ],
    },
    {
      key: "02",
      prompt: "Someone posts a vague story that might be about you. You…",
      answers: [
        "Replay every interaction from the last week.",
        "Slide into DMs and ask directly.",
        "Mute, wait, and pretend you didn’t see it.",
        "Post something equally vague back. Soft power.",
      ],
    },
    {
      key: "03",
      prompt: "You’re invited out the night before a hard deadline. You…",
      answers: [
        "Stay in and finish — future you can thank you.",
        "Go for “just one hour” (it’s never one hour).",
        "Bring your laptop and do both badly.",
        "Negotiate: go early, leave early, still deliver.",
      ],
    },
    {
      key: "04",
      prompt: "A mutual friend drops you into a new group chat. You…",
      answers: [
        "Lurk for a day, then send one carefully crafted message.",
        "Introduce yourself with a bit — make an entrance.",
        "React to three messages and disappear.",
        "DM the mutual privately: “who are these people?”",
      ],
    },
    {
      key: "05",
      prompt: "You’re offered a paid gig that sounds cool but messy. You…",
      answers: [
        "Ask for scope, rate, and timeline in writing.",
        "Say yes while the dopamine’s still warm.",
        "Sleep on it, then sleep on it again.",
        "Take it if you can redefine the messy parts.",
      ],
    },
    {
      key: "06",
      prompt: "Your camera roll currently looks like…",
      answers: [
        "Albums. Folders. A system that would impress HR.",
        "Screenshots of recipes you’ll never cook.",
        "Chaos. Memes. Blurry nights. No explanation.",
        "Mostly friends, fit checks, and half-edited drafts.",
      ],
    },
    {
      key: "07",
      prompt: "Plans flip from dinner to a last-minute house hang. You…",
      answers: [
        "Show up ready — chaos is basically a personality trait.",
        "Need ten minutes to rewrite the mental script.",
        "Secretly prefer the new plan anyway.",
        "Confirm the vibe, then recalculate outfit + exit time.",
      ],
    },
    {
      key: "08",
      prompt: "In a seminar or meeting, someone catches a mistake you made. You…",
      answers: [
        "Own it in one sentence and move on.",
        "Joke it off so nobody sits in the awkwardness.",
        "Nod, update your notes, process later alone.",
        "Defend the logic briefly, then pivot cleanly.",
      ],
    },
    {
      key: "09",
      prompt: "Your ideal Saturday starts with…",
      answers: [
        "No plan, just motion — city, friends, whatever finds you.",
        "A reset: sleep, laundry, maybe a playlist and silence.",
        "Brunch logistics and a carefully curated friend stack.",
        "A rabbit hole — edit, code, draw, spiral productively.",
      ],
    },
    {
      key: "10",
      prompt: "Choosing a show to watch together takes you…",
      answers: [
        "Thirty seconds. Good enough beats perfect.",
        "A full trailer review and “vibes check.”",
        "Whoever cares more gets the remote.",
        "A pick — then a renegotiation at episode two.",
      ],
    },
    {
      key: "11",
      prompt: "You’re stuck waiting with no Wi‑Fi. You…",
      answers: [
        "Invent a mini project with whatever’s in your bag.",
        "Talk to a stranger like it’s a character study.",
        "Stare into the middle distance and buffer emotionally.",
        "Reorganize your notes, bag, or calendar on the spot.",
      ],
    },
    {
      key: "12",
      prompt: "If your current era had a subtitle, it would be…",
      answers: [
        "“I have a system. It’s just… interpretive.”",
        "“Collecting plot twists on purpose.”",
        "“Quietly watching. Loudly thinking.”",
        "“Almost ready. Chronically almost ready.”",
      ],
    },
    {
      key: "13",
      prompt: "A roommate / classmate keeps leaving shared spaces wrecked. You…",
      answers: [
        "Have a direct, calm conversation once.",
        "Send a meme that is definitely not just a meme.",
        "Clean it yourself and simmer quietly.",
        "Propose a chore system with rules and stickers.",
      ],
    },
    {
      key: "14",
      prompt: "You want to learn something new this month. You…",
      answers: [
        "Pick one skill and build a tiny daily practice.",
        "Open six tutorials and start three of them.",
        "Save a playlist of “someday” videos and… wait.",
        "Find a friend who’s already into it and tag along.",
      ],
    },
    {
      key: "15",
      prompt: "You see a limited drop you don’t need but kind of want. You…",
      answers: [
        "Close the tab. Future rent thanks you.",
        "Buy it before the cart timer finishes you.",
        "Send it to the group chat for a vibe check.",
        "Research dupes, resale, and whether you’ll wear it twice.",
      ],
    },
    {
      key: "16",
      prompt: "Your most productive hours are usually…",
      answers: [
        "Early — before the world starts pinging you.",
        "Late night, when silence finally shows up.",
        "Unpredictable bursts between classes / shifts.",
        "Whenever a deadline activates the final boss mode.",
      ],
    },
    {
      key: "17",
      prompt: "You get blunt feedback on something you made. First reaction…",
      answers: [
        "Take the useful part and revise tonight.",
        "Feel it in your chest, then ask a friend if it’s fair.",
        "Replay the wording until you extract the lesson.",
        "Push back on what feels off, then keep what lands.",
      ],
    },
    {
      key: "18",
      prompt: "The group chat is arguing about where to go. You…",
      answers: [
        "Drop a bold suggestion and herd the votes.",
        "Send two calm options with maps attached.",
        "Mute until there’s a decision, then show up.",
        "Propose chaos: “spin the wheel” energy.",
      ],
    },
    {
      key: "19",
      prompt: "Your drafts folder / unfinished projects look like…",
      answers: [
        "A short list you’re actively finishing.",
        "A museum of hyperfixations with lore.",
        "Evidence that “later” is a lifestyle.",
        "Half shared with friends who keep you honest.",
      ],
    },
    {
      key: "20",
      prompt: "Friends would most likely describe you as…",
      answers: [
        "The one who somehow makes a call and sticks to it.",
        "The plot-twist generator / chaos navigator.",
        "The quiet analyst who notices everything.",
        "The glue — group chats, plans, and check-ins.",
      ],
    },
  ],
  millennial: [
    {
      key: "01",
      prompt: "A rare PTO day appears with nothing on the calendar. You…",
      answers: [
        "Knock out the admin you’ve been dodging.",
        "Rest — and somehow still end up doomscrolling Slack.",
        "Text people and see what the day becomes.",
        "Start a side project and lose three hours happily.",
      ],
    },
    {
      key: "02",
      prompt: "Your partner / close friend says “can we talk tonight?” You…",
      answers: [
        "Run scenarios until the meeting time arrives.",
        "Ask for a topic so you’re not bracing all day.",
        "Stay busy until you’re emotionally available.",
        "Assume it’s logistical until proven otherwise.",
      ],
    },
    {
      key: "03",
      prompt: "Leadership drops a vague initiative with a loud deadline. You…",
      answers: [
        "Draft a plan, then wait for urgency to sharpen it.",
        "Clarify success metrics before committing.",
        "Prototype something and iterate in public.",
        "Coordinate the team so nobody flails alone.",
      ],
    },
    {
      key: "04",
      prompt: "At a work social where you know almost nobody, you…",
      answers: [
        "Find one real conversation and protect it.",
        "Work the room until it feels less foreign.",
        "Orbit the food table and observe the politics.",
        "Stay for a respectful amount, then exit strategically.",
      ],
    },
    {
      key: "05",
      prompt: "A startup / side hustle pitch lands in your inbox. You…",
      answers: [
        "Diligence it like a part-time job.",
        "Jump while the energy (and FOMO) is high.",
        "Need a week and a spreadsheet of feelings.",
        "Join only if the risk is capped and roles are clear.",
      ],
    },
    {
      key: "06",
      prompt: "Your email / notification hygiene is best described as…",
      answers: [
        "Inbox zero-ish. Filters are a love language.",
        "Saved links, newsletters, and “read later” archaeology.",
        "I have accepted the red badges as weather.",
        "Mostly school/work/family threads fighting for airtime.",
      ],
    },
    {
      key: "07",
      prompt: "The babysitter cancels / the reservation moves an hour. You…",
      answers: [
        "Pivot instantly — you’ve lived through worse logistics.",
        "Need a beat to reset expectations.",
        "Often prefer the new version once it lands.",
        "Stay calm while rebuilding the evening plan.",
      ],
    },
    {
      key: "08",
      prompt: "You’re corrected mid-meeting about a number you cited. You…",
      answers: [
        "Thank them, correct the record, continue.",
        "Diffuse with light humor and move on.",
        "Note it, finish the point, fix the model later.",
        "Explain your source briefly, then update.",
      ],
    },
    {
      key: "09",
      prompt: "Your ideal weekend looks like…",
      answers: [
        "A mini trip or spontaneous outing.",
        "Recovery: chores, sleep, and protected quiet.",
        "Friends, food, and low-stakes chaos.",
        "A deep hobby block you don’t apologize for.",
      ],
    },
    {
      key: "10",
      prompt: "Picking where to order dinner takes…",
      answers: [
        "One veto round and a decisive yes.",
        "Reviews, delivery ETAs, and coupon archaeology.",
        "Whoever is hungrier chooses.",
        "A choice — then a renegotiation when the app loads.",
      ],
    },
    {
      key: "11",
      prompt: "You get an unexpected open hour between obligations. You…",
      answers: [
        "Start a tiny project you’ve been craving.",
        "Call someone you’ve been meaning to call.",
        "Scroll until the hour evaporates politely.",
        "Tidy, plan, or optimize something that bothers you.",
      ],
    },
    {
      key: "12",
      prompt: "If your life had a current tagline, it would be…",
      answers: [
        "“Structured chaos — mostly intentional.”",
        "“Plot twists welcome (coffee required).”",
        "“Thinking more than I announce.”",
        "“Ready soon. Always soon.”",
      ],
    },
    {
      key: "13",
      prompt: "A coworker keeps dumping last-minute asks on you. You…",
      answers: [
        "Set a boundary with a clear alternative timeline.",
        "Help once, then loop in the manager diplomatically.",
        "Absorb it and resent it in a private notes app.",
        "Propose a process so this stops being personal.",
      ],
    },
    {
      key: "14",
      prompt: "You want a new skill for career optionality. You…",
      answers: [
        "Block recurring calendar time and ship small practice.",
        "Buy a course, start strong, branch into three rabbit holes.",
        "Bookmark programs for “after this busy season.”",
        "Find a community / mentor and learn socially.",
      ],
    },
    {
      key: "15",
      prompt: "A flash sale hits on something you’ve been eyeing. You…",
      answers: [
        "Check the budget category first.",
        "Buy before the timer guilt-trips you.",
        "Drop it in the couple / roommate chat for consensus.",
        "Compare prices, warranties, and whether it’s a want.",
      ],
    },
    {
      key: "16",
      prompt: "Your sharpest work window tends to be…",
      answers: [
        "Early mornings before meetings multiply.",
        "After kids / life quiet down at night.",
        "Scattered pockets between context switches.",
        "Deadline gravity — sudden elite focus.",
      ],
    },
    {
      key: "17",
      prompt: "You get candid performance feedback. First move…",
      answers: [
        "Translate it into two concrete changes this week.",
        "Process with a trusted person, then decide what’s fair.",
        "Sit with it privately until the sting becomes data.",
        "Clarify examples, then keep what you agree with.",
      ],
    },
    {
      key: "18",
      prompt: "The group chat can’t pick a weekend plan. You…",
      answers: [
        "Call it and send a bookable option.",
        "Offer two times and a backup indoor plan.",
        "Wait for consensus, then RSVP.",
        "Suggest something slightly chaotic to break the deadlock.",
      ],
    },
    {
      key: "19",
      prompt: "Your unfinished home / side projects look like…",
      answers: [
        "A short queue you’re actually shipping.",
        "A constellation of half-built smart ideas.",
        "A monument to “after this quarter.”",
        "Things friends keep asking about (helpful pressure).",
      ],
    },
    {
      key: "20",
      prompt: "People who know you well would say you’re…",
      answers: [
        "Decisive when it counts — even if tired.",
        "The one who makes ordinary days interesting.",
        "Quietly perceptive; you catch what others miss.",
        "The connector — plans, people, and follow-through.",
      ],
    },
  ],
  "gen-x": [
    {
      key: "01",
      prompt: "An unexpected free day appears between commitments. You…",
      answers: [
        "Clear errands and overdue adulting.",
        "Rest — TV, paper, or a long quiet stretch.",
        "Make plans with family or longtime friends.",
        "Start a home project and disappear into it.",
      ],
    },
    {
      key: "02",
      prompt: "A family member says “we should talk this weekend.” You…",
      answers: [
        "Review what might have prompted it.",
        "Prefer clarity sooner rather than stewing.",
        "Wait until you can speak privately and calmly.",
        "Assume goodwill until you hear otherwise.",
      ],
    },
    {
      key: "03",
      prompt: "You’re handed an unclear brief with a firm due date. You…",
      answers: [
        "Outline it, then finish under healthy pressure.",
        "Ask questions until scope is real.",
        "Start building and refine as facts arrive.",
        "Own coordination so others can focus.",
      ],
    },
    {
      key: "04",
      prompt: "At a reunion or work event where you know few people, you…",
      answers: [
        "Talk in depth with one or two people.",
        "Circulate and keep conversations moving.",
        "Stay on the edges and read the room.",
        "Leave once social energy is spent.",
      ],
    },
    {
      key: "05",
      prompt: "A career or financial opportunity comes with real uncertainty. You…",
      answers: [
        "Weigh contingencies and downside carefully.",
        "Take the leap if upside feels meaningful.",
        "Sleep on it — more than once if needed.",
        "Negotiate terms, then move.",
      ],
    },
    {
      key: "06",
      prompt: "Your desk, calendar, or workshop currently reflects…",
      answers: [
        "Priorities you can trust at a glance.",
        "More started projects than finished ones.",
        "A manageable mess you’ve made peace with.",
        "Family logistics intertwined with unfinished tasks.",
      ],
    },
    {
      key: "07",
      prompt: "School pickup / a meeting shifts with little notice. You…",
      answers: [
        "Adjust quickly — flexibility has kept you going.",
        "Need time to reset expectations.",
        "Often find the new plan suits you better.",
        "Stay composed while reorganizing the day.",
      ],
    },
    {
      key: "08",
      prompt: "You’re corrected in front of others about something you said. You…",
      answers: [
        "Acknowledge it and continue.",
        "Correct course without embarrassing anyone.",
        "Reflect privately afterward.",
        "Stand by your view briefly, then concede gracefully.",
      ],
    },
    {
      key: "09",
      prompt: "Your preferred weekend is…",
      answers: [
        "Travel, activity, or something unplanned.",
        "Quiet time at home.",
        "Family or close friends without a big agenda.",
        "A focused personal interest or hobby block.",
      ],
    },
    {
      key: "10",
      prompt: "A minor household decision (paint color, dinner spot) still costs…",
      answers: [
        "Almost no time — decide and move.",
        "More time than it deserves — you compare options.",
        "Someone else’s stronger preference.",
        "A choice you revisit later that night.",
      ],
    },
    {
      key: "11",
      prompt: "You find idle time between responsibilities. You usually…",
      answers: [
        "Immerse yourself in something new.",
        "Catch up with people you value.",
        "Relax with media until time passes.",
        "Fix, organize, or improve something at home.",
      ],
    },
    {
      key: "12",
      prompt: "The phrase that best describes life right now is…",
      answers: [
        "“I have a plan — flexible, but a plan.”",
        "“Life keeps throwing curveballs.”",
        "“Observe first, speak when it matters.”",
        "“Almost there — always almost there.”",
      ],
    },
    {
      key: "13",
      prompt: "Someone at work keeps escalating urgency that isn’t real. You…",
      answers: [
        "Push back with facts and a realistic timeline.",
        "Smooth it socially while protecting the schedule.",
        "Absorb it quietly and document everything.",
        "Create a shared process so urgency has rules.",
      ],
    },
    {
      key: "14",
      prompt: "You want to learn a tool that would help at work. You…",
      answers: [
        "Schedule practice and finish a small real project.",
        "Dive in enthusiastically and explore sideways.",
        "Wait until the busy season eases.",
        "Learn alongside a colleague who already uses it.",
      ],
    },
    {
      key: "15",
      prompt: "A big-ticket purchase is on sale this week only. You…",
      answers: [
        "Check the budget and whether maintenance fits.",
        "Buy if you’ve wanted it long enough.",
        "Run it by household stakeholders first.",
        "Compare reviews, longevity, and total cost of ownership.",
      ],
    },
    {
      key: "16",
      prompt: "You’re sharpest when…",
      answers: [
        "Mornings — before the day’s requests pile up.",
        "Evenings, after the house settles.",
        "In irregular bursts between obligations.",
        "A deadline finally clears the fog.",
      ],
    },
    {
      key: "17",
      prompt: "You receive tough feedback from a boss or peer. You…",
      answers: [
        "Turn it into a short action list.",
        "Talk it through with someone you trust.",
        "Sit with it until emotion becomes information.",
        "Ask for examples, then keep what’s fair.",
      ],
    },
    {
      key: "18",
      prompt: "Extended family can’t agree on holiday plans. You…",
      answers: [
        "Propose a clear plan and hold the line kindly.",
        "Offer two options and a quiet compromise.",
        "Stay out of the middle until there’s a decision.",
        "Suggest a slightly different tradition to break the loop.",
      ],
    },
    {
      key: "19",
      prompt: "Your unfinished home improvements look like…",
      answers: [
        "A short list you’re steadily completing.",
        "A gallery of good ideas mid-progress.",
        "Proof that “later” has seniority.",
        "Projects family keeps asking about — useful accountability.",
      ],
    },
    {
      key: "20",
      prompt: "People close to you would say you’re…",
      answers: [
        "Steady and decisive when it matters.",
        "The one who keeps life from getting dull.",
        "Perceptive — you notice before others speak.",
        "The connector who holds people and plans together.",
      ],
    },
  ],
  "boomer-plus": [
    {
      key: "01",
      prompt: "You wake to a completely open day. How do you spend it?",
      answers: [
        "Take care of things you’ve been putting off.",
        "Enjoy a slower day and rest.",
        "Visit or call family and friends.",
        "Begin a project and stay with it for hours.",
      ],
    },
    {
      key: "02",
      prompt: "Someone close says “we need to have a conversation.” You…",
      answers: [
        "Think through what it might be about.",
        "Speak with them as soon as possible.",
        "Wait until you can talk properly in person.",
        "Trust it will be fine until you hear more.",
      ],
    },
    {
      key: "03",
      prompt: "You receive unclear instructions with a fixed deadline. You…",
      answers: [
        "Make a list and work steadily toward the date.",
        "Ask for clarification before starting.",
        "Start working and learn as you go.",
        "Help coordinate so the work gets done well.",
      ],
    },
    {
      key: "04",
      prompt: "At a community event where you know few people, you…",
      answers: [
        "Have a meaningful talk with one person.",
        "Introduce yourself and join conversations.",
        "Listen and observe before participating.",
        "Stay briefly, then leave when you’re ready.",
      ],
    },
    {
      key: "05",
      prompt: "An important opportunity arises that involves some risk. You…",
      answers: [
        "Consider it carefully and consult trusted advice.",
        "Move forward if the potential reward is strong.",
        "Take time to feel confident in the choice.",
        "Adjust the terms to something acceptable, then proceed.",
      ],
    },
    {
      key: "06",
      prompt: "Your household tasks or personal projects are currently…",
      answers: [
        "Well organized and under control.",
        "Full of ideas you’re still working through.",
        "Busy enough that some things wait their turn.",
        "Shared between family needs and your own plans.",
      ],
    },
    {
      key: "07",
      prompt: "When plans change unexpectedly, you…",
      answers: [
        "Adapt — life rarely goes exactly as planned.",
        "Need a moment to adjust.",
        "Often welcome the change once you accept it.",
        "Stay steady and rearrange what’s needed.",
      ],
    },
    {
      key: "08",
      prompt: "You discover you were mistaken in a discussion. You…",
      answers: [
        "Accept it honestly and continue.",
        "Correct yourself respectfully.",
        "Think it over on your own afterward.",
        "Explain your view, then accept better information.",
      ],
    },
    {
      key: "09",
      prompt: "Your ideal way to spend free time is…",
      answers: [
        "An outing or visit somewhere new.",
        "Peace and quiet at home.",
        "Time with loved ones.",
        "Reading, learning, or a favorite hobby.",
      ],
    },
    {
      key: "10",
      prompt: "Even a small everyday choice can take you…",
      answers: [
        "Very little time — you decide and move on.",
        "Longer than necessary — you weigh the options.",
        "You ask someone you trust for input.",
        "You choose, then think about it again later.",
      ],
    },
    {
      key: "11",
      prompt: "When you have nothing pressing to do, you…",
      answers: [
        "Explore a subject that catches your interest.",
        "Reach out to someone you haven’t spoken to in a while.",
        "Relax with a book, show, or quiet activity.",
        "Tend to home, garden, or personal organization.",
      ],
    },
    {
      key: "12",
      prompt: "The line that best fits your life at the moment is…",
      answers: [
        "“I keep things steady — with room to adjust.”",
        "“Life still surprises me.”",
        "“I watch carefully before I speak.”",
        "“Prepared — and patiently getting there.”",
      ],
    },
    {
      key: "13",
      prompt: "A relative keeps making decisions that affect you without asking. You…",
      answers: [
        "Address it directly and kindly.",
        "Smooth things over while stating your preference.",
        "Let it go unless it becomes serious.",
        "Suggest a clearer way to decide together next time.",
      ],
    },
    {
      key: "14",
      prompt: "You want to learn a new app or hobby. You…",
      answers: [
        "Practice a little each day with a simple goal.",
        "Dive in and explore widely at first.",
        "Wait until you have a calmer stretch of time.",
        "Learn with a friend, class, or club.",
      ],
    },
    {
      key: "15",
      prompt: "A tempting purchase appears with a limited-time offer. You…",
      answers: [
        "Check whether it fits the budget and need.",
        "Buy if you’ve wanted it for a long while.",
        "Discuss it with someone whose judgment you trust.",
        "Compare quality, longevity, and real usefulness.",
      ],
    },
    {
      key: "16",
      prompt: "You feel most capable during…",
      answers: [
        "Morning hours, before the day fills up.",
        "Quiet evenings when interruptions fade.",
        "Short bursts between appointments.",
        "Whenever a deadline finally focuses you.",
      ],
    },
    {
      key: "17",
      prompt: "Someone offers honest criticism of something you did. You…",
      answers: [
        "Take what’s useful and make a small change.",
        "Talk it through with a trusted person first.",
        "Reflect privately until you understand it.",
        "Ask for examples, then keep what feels fair.",
      ],
    },
    {
      key: "18",
      prompt: "A group can’t agree on a gathering plan. You…",
      answers: [
        "Suggest a clear plan and help lock it in.",
        "Offer two reasonable options.",
        "Wait until others decide, then join.",
        "Propose a fresh idea to break the deadlock.",
      ],
    },
    {
      key: "19",
      prompt: "Your unfinished personal projects look like…",
      answers: [
        "A short list you’re steadily finishing.",
        "Many good ideas in progress.",
        "Things waiting for the right season.",
        "Projects loved ones keep asking about.",
      ],
    },
    {
      key: "20",
      prompt: "People who know you well would say you’re…",
      answers: [
        "Steady and clear when decisions matter.",
        "Someone who keeps life interesting.",
        "Thoughtful — you notice what others miss.",
        "The one who brings people together.",
      ],
    },
  ],
};

/**
 * @template T
 * @param {T[]} list
 * @returns {T[]}
 */
function shuffle(list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * @param {import("./questions.js").Answer[]} answers
 * @param {boolean} shuffleOrder
 */
function withLabels(answers, shuffleOrder) {
  const ordered = shuffleOrder ? shuffle(answers) : answers.slice();
  const letters = ["A", "B", "C", "D"];
  return ordered.map((a, i) => ({
    ...a,
    label: letters[i] || a.label,
  }));
}

/**
 * @param {string} ageId
 * @param {BankItem} item
 * @param {typeof SCORE_ROWS[number]} scoreRow
 * @param {{ shuffleAnswers?: boolean }} [opts]
 * @returns {Question}
 */
function buildQuestion(ageId, item, scoreRow, opts = {}) {
  const { shuffleAnswers = false } = opts;
  const answers = scoreRow.map((row, i) => ({
    ...row,
    text: item.answers[i],
  }));
  return {
    id: `${ageId}-${item.key}`,
    key: item.key,
    text: item.prompt,
    answers: withLabels(answers, shuffleAnswers),
  };
}

/**
 * @param {string} ageId
 * @returns {Question[]}
 */
function buildFullBank(ageId) {
  const items = BANK_ITEMS[ageId];
  if (!items || items.length !== SCORE_ROWS.length) {
    throw new Error(`Question bank mismatch for ${ageId}`);
  }
  return items.map((item, i) => buildQuestion(ageId, item, SCORE_ROWS[i], { shuffleAnswers: false }));
}

/** Full pools (stable order) — used for share restore. */
export const QUESTION_BANKS = {
  "gen-z": buildFullBank("gen-z"),
  millennial: buildFullBank("millennial"),
  "gen-x": buildFullBank("gen-x"),
  "boomer-plus": buildFullBank("boomer-plus"),
};

/**
 * @param {string} ageGroupId
 * @returns {Map<string, Question>}
 */
function bankByKey(ageGroupId) {
  const bank = QUESTION_BANKS[ageGroupId] || QUESTION_BANKS.millennial;
  return new Map(bank.map((q) => [q.key, q]));
}

/**
 * Fresh playthrough: random 12 from the age pool, shuffled answer order.
 * @param {string} ageGroupId
 * @param {{ count?: number }} [opts]
 * @returns {Question[]}
 */
export function getQuestions(ageGroupId, opts = {}) {
  const count = opts.count ?? QUIZ_LENGTH;
  const pool = QUESTION_BANKS[ageGroupId] || QUESTION_BANKS.millennial;
  const picked = shuffle(pool).slice(0, Math.min(count, pool.length));
  const items = BANK_ITEMS[ageGroupId] || BANK_ITEMS.millennial;
  const itemByKey = new Map(items.map((it) => [it.key, it]));

  return picked.map((q) => {
    const item = itemByKey.get(q.key);
    const scoreIdx = pool.findIndex((p) => p.key === q.key);
    return buildQuestion(ageGroupId, item, SCORE_ROWS[scoreIdx], { shuffleAnswers: true });
  });
}

/**
 * Restore an exact question set (share links). Answer order is stable (A–D = score ids).
 * @param {string} ageGroupId
 * @param {string[]} keys
 * @returns {Question[] | null}
 */
export function getQuestionsByKeys(ageGroupId, keys) {
  if (!Array.isArray(keys) || keys.length !== QUIZ_LENGTH) return null;
  const map = bankByKey(ageGroupId);
  /** @type {Question[]} */
  const out = [];
  for (const key of keys) {
    const q = map.get(key);
    if (!q) return null;
    out.push(q);
  }
  return out;
}

/** Default bank (legacy export). */
export const QUESTIONS = QUESTION_BANKS["gen-z"];
