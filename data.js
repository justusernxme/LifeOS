/* ==========================================================================
   Life OS — Default Personalized Data & GymPulse Workout Definitions
   All edits persist automatically in localStorage under STORAGE_KEY.
   ========================================================================== */

window.LIFE_OS_STORAGE_KEY = "lifeos_statmaxx_v1";

window.LIFE_OS_TODAY = "2026-12-19"; // Default anchor if user wants relative demo dates

window.LIFE_OS_WORKOUTS = {
  gym: [
    {
      id: "upper-a",
      day: "Monday",
      shortName: "Upper A",
      focus: "Strength, Press & Rear Delts",
      hasHIIT: true,
      exercises: [
        { name: "BB Bench Press", meta: "3×5–7 · 1–2 RIR" },
        { name: "Weighted Pull-ups", meta: "3×6–8 · 1–2 RIR" },
        { name: "BB Standing OHP", meta: "3×6–8 · Plateau Fix" },
        { name: "BB Pendlay Row", meta: "3×8–10 · 1–2 RIR" },
        { name: "Incline DB Press", meta: "3×8–10 · 1–2 RIR" },
        { name: "Cable Lateral Raise", meta: "3×12–15 · R/L" },
        { name: "Rope Face Pull", meta: "2×15–20" },
        { name: "Overhead Cable Extension", meta: "3×10–12" },
        { name: "Bicep Cable Curls", meta: "3×10–12" }
      ]
    },
    {
      id: "lower-a",
      day: "Tuesday",
      shortName: "Lower A",
      focus: "Gastrocnemius & Posterior Chain",
      hasHIIT: false,
      exercises: [
        { name: "BB Squat", meta: "3×5–7 · 1–2 RIR" },
        { name: "Romanian Deadlift (RDL)", meta: "3×8–10" },
        { name: "High-foot Leg Press", meta: "3×10–12" },
        { name: "Seated Leg Curl", meta: "3×10–12" },
        { name: "Standing Calf Raise", meta: "4×10–12" },
        { name: "Machine Crunch", meta: "3×12–15" }
      ]
    },
    {
      id: "upper-b",
      day: "Wednesday",
      shortName: "Upper B",
      focus: "Leaner 8-Lift Hypertrophy Cap",
      hasHIIT: true,
      exercises: [
        { name: "DB Bench Press", meta: "3×8–10" },
        { name: "Seated Cable Row", meta: "3×8–10" },
        { name: "Lat Pulldown", meta: "3×10–12" },
        { name: "Machine Shoulder Press", meta: "3×8–10" },
        { name: "Cable Fly", meta: "2×12–15" },
        { name: "Cable Lateral Raise", meta: "3×12–15 · R/L" },
        { name: "Unilateral Reverse Pec Dec", meta: "2×12–15 · R/L" },
        { name: "Single-Arm Cross-Body Tri Ext.", meta: "3×12–15 · R/L" },
        { name: "Incline DB Curl", meta: "3×10–12" }
      ]
    },
    {
      id: "lower-b",
      day: "Thursday",
      shortName: "Lower B",
      focus: "Soleus & Quad Bias",
      hasHIIT: false,
      exercises: [
        { name: "DB Bulgarian Split Squat", meta: "3×8–10 · R/L" },
        { name: "Low-foot Leg Press", meta: "3×10–12" },
        { name: "Romanian Deadlift (RDL)", meta: "3×8–10" },
        { name: "Seated Leg Curl", meta: "3×10–12" },
        { name: "Leg Extension", meta: "3×12–15" },
        { name: "Seat Leg Press Calf Raise", meta: "4×12–15" },
        { name: "Machine Crunch", meta: "3×12–15" }
      ]
    }
  ],
  travel: [
    {
      id: "travel-a",
      day: "Day A",
      shortName: "Lower & Push",
      focus: "170 lb BW + 30 lb Resistance Band",
      hasHIIT: false,
      exercises: [
        { name: "Tempo Bulgarian Split Squat", meta: "3×10–12 · 3-0-1" },
        { name: "Pike Push-Up", meta: "3×8–12" },
        { name: "Close-Grip / Diamond Push-Up", meta: "3×10–15" },
        { name: "Single-Leg Glute Bridge", meta: "3×12–15 · R/L" },
        { name: "Band Pull-Apart", meta: "3×15–20" },
        { name: "Dead Bug / Hollow Body Hold", meta: "3×30s Hold" }
      ]
    },
    {
      id: "travel-b",
      day: "Day B",
      shortName: "Full-Body Flow",
      focus: "170 lb BW + 30 lb Resistance Band",
      hasHIIT: true,
      exercises: [
        { name: "Reverse Lunge & Single-Leg RDL", meta: "3×10/side" },
        { name: "Deficit Push-Up", meta: "3×10–15" },
        { name: "Prone Y-T-W Raises", meta: "3×10 each" },
        { name: "Foot-Anchored Band Curl", meta: "3×12–15" },
        { name: "Single-Leg Standing Calf Raise", meta: "3×15/side" },
        { name: "Plank Shoulder Taps", meta: "3×30s" }
      ]
    }
  ]
};

window.LIFE_OS_TAB_LABELS = {
  overview: "The Overview",
  today: "Today",
  habits: "Habits & Wellbeing",
  calendar: "Calendar",
  uni: "Uni HQ",
  projects: "Projects HQ",
  fitness: "Fitness HQ",
  travel: "Travel & Life HQ"
};

window.LIFE_OS_DEFAULT_PALETTES = {
  overview: { bg: "#f5efe4", surface: "#fcf9f3", sidebarBg: "#eee5d6", ink: "#241913", accent: "#8c5633" },
  today:    { bg: "#0c1728", surface: "#14243b", sidebarBg: "#0a1322", ink: "#f4efe6", accent: "#eab96f" },
  habits:   { bg: "#09101d", surface: "#101b2e", sidebarBg: "#070d18", ink: "#edf2f8", accent: "#5eead4" },
  calendar: { bg: "#f4eee2", surface: "#fdfaf4", sidebarBg: "#ece3d2", ink: "#231812", accent: "#7f4f24" },
  uni:      { bg: "#fbf2c4", surface: "#fffbe8", sidebarBg: "#f3e6a8", ink: "#5c1324", accent: "#6e182c" },
  projects: { bg: "#eef1f4", surface: "#ffffff", sidebarBg: "#e5eaef", ink: "#1b2530", accent: "#2f5170" },
  fitness:  { bg: "#101c16", surface: "#17271f", sidebarBg: "#0c1611", ink: "#eef4ed", accent: "#a6db74" },
  travel:   { bg: "#f3eae0", surface: "#fbf6f0", sidebarBg: "#eaded0", ink: "#2b1d15", accent: "#b4532a" }
};

window.LIFE_OS_THEME_PRESETS = [
  { id: "cream-espresso",  name: "Cream & Espresso",   bg: "#f5efe4", surface: "#fcf9f3", sidebarBg: "#eee5d6", ink: "#241913", accent: "#8c5633" },
  { id: "paper-charcoal",  name: "Paper & Charcoal",   bg: "#f6f6f4", surface: "#ffffff", sidebarBg: "#ecece9", ink: "#1d1d1b", accent: "#3f3f46" },
  { id: "butter-burgundy", name: "Butter & Burgundy",  bg: "#fbf2c4", surface: "#fffbe8", sidebarBg: "#f3e6a8", ink: "#5c1324", accent: "#6e182c" },
  { id: "alabaster-slate", name: "Alabaster & Slate",  bg: "#eef1f4", surface: "#ffffff", sidebarBg: "#e5eaef", ink: "#1b2530", accent: "#2f5170" },
  { id: "sand-terracotta", name: "Sand & Terracotta",  bg: "#f3eae0", surface: "#fbf6f0", sidebarBg: "#eaded0", ink: "#2b1d15", accent: "#b4532a" },
  { id: "sage-pine",       name: "Sage Mist & Pine",   bg: "#e9efe9", surface: "#f7faf7", sidebarBg: "#dde6dd", ink: "#1c2e22", accent: "#2f6b47" },
  { id: "rose-wine",       name: "Blush Paper & Wine", bg: "#f7eded", surface: "#fdf8f8", sidebarBg: "#efe1e1", ink: "#3d1822", accent: "#8c2c44" },
  { id: "deep-navy",       name: "Deep Navy & Gold",   bg: "#0c1728", surface: "#14243b", sidebarBg: "#0a1322", ink: "#f4efe6", accent: "#eab96f" },
  { id: "midnight-teal",   name: "Midnight & Teal",    bg: "#09101d", surface: "#101b2e", sidebarBg: "#070d18", ink: "#edf2f8", accent: "#5eead4" },
  { id: "forest-sage",     name: "Forest & Sage",      bg: "#101c16", surface: "#17271f", sidebarBg: "#0c1611", ink: "#eef4ed", accent: "#a6db74" },
  { id: "charcoal-ivory",  name: "Charcoal & Ivory",   bg: "#141416", surface: "#1d1d21", sidebarBg: "#0f0f11", ink: "#f4f3ef", accent: "#d6c3a5" },
  { id: "plum-champagne",  name: "Plum & Champagne",   bg: "#1d1120", surface: "#28182c", sidebarBg: "#150c18", ink: "#f6eef4", accent: "#e5b8c8" }
];

window.createDefaultState = function () {
  return {
    activeTab: "overview",
    sidebarCollapsed: false,
    customThemes: {},

    /* Main Quests (Home / The Overview) */
    quests: [
      {
        id: "q-degree",
        title: "Finance & Management Degree",
        milestone: "Next milestone: degree audit & advisor check-in",
        progress: 68,
        targetTab: "uni"
      },
      {
        id: "q-gympulse",
        title: "Gympulse Deployment",
        milestone: "Next milestone: GitHub Pages live + polished UI",
        progress: 82,
        targetTab: "projects"
      },
      {
        id: "q-fitness",
        title: "Hypertrophy & Travel Fitness",
        milestone: "4-day Upper/Lower split consistency + 3× HIIT",
        progress: 75,
        targetTab: "fitness"
      }
    ],

    firstMove: {
      text: "Verify GitHub Pages deploy & test Gympulse on mobile",
      context: "Projects HQ · ~20 min · highest leverage today",
      done: false
    },

    dueSoon: [
      { id: "d1", title: "Advisor degree audit check-in", date: "2026-12-22", tag: "Uni HQ" },
      { id: "d2", title: "Gympulse GitHub Pages launch", date: "2026-12-23", tag: "Gympulse" },
      { id: "d3", title: "ChargerRec Event Support shift", date: "2026-12-26", tag: "Work/Life" },
      { id: "d4", title: "Upcoming trip departure flight", date: "2026-12-29", tag: "Work/Life" }
    ],

    /* Today Tab */
    todayTop3: [
      { id: "t1", text: "Deploy Gympulse to GitHub Pages & verify offline install", meta: "Frog · Projects HQ · 25 min", isFrog: true, done: false },
      { id: "t2", text: "Prep advisor questions for summer courses & internships", meta: "Uni HQ · 15 min", isFrog: false, done: false },
      { id: "t3", text: "Log Upper / Lower split baseline & pack 30-lb resistance band", meta: "Fitness HQ · 10 min", isFrog: false, done: true }
    ],

    questSteps: [
      { id: "qs1", quest: "Finance & Management Degree", text: "Download latest unofficial transcript PDF", duration: "5 min", done: true },
      { id: "qs2", quest: "Finance & Management Degree", text: "Confirm spring prerequisites for Finance electives", duration: "10 min", done: false },
      { id: "qs3", quest: "Gympulse Deployment", text: "Check mobile viewport padding on timer drawer", duration: "15 min", done: false },
      { id: "qs4", quest: "Gympulse Deployment", text: "Draft short LinkedIn launch note with screenshots", duration: "20 min", done: false },
      { id: "qs5", quest: "Hypertrophy & Travel Fitness", text: "Complete 5-round HIIT walk/sprint (10 min)", duration: "10 min", done: false },
      { id: "qs6", quest: "Hypertrophy & Travel Fitness", text: "Do 5 min shoulder mobility & dead-hang stretch", duration: "5 min", done: true }
    ],

    needsYou: [
      { id: "n1", text: "Confirm ChargerRec shift coverage swap request", tag: "ChargerRec", done: false },
      { id: "n2", text: "Reply to academic advisor email with available times", tag: "Advisor", done: false },
      { id: "n3", text: "Restock wet food & check sitter checklist for Panther & Junior", tag: "Panther & Junior", done: false }
    ],

    adminMorning: [
      { id: "am1", text: "Hydrate (500 ml water + electrolytes)", done: true },
      { id: "am2", text: "Feed & refresh water for Panther & Junior", done: true },
      { id: "am3", text: "Review Today's 3 before opening social apps", done: false },
      { id: "am4", text: "Creatine + protein-rich breakfast", done: false }
    ],

    adminNight: [
      { id: "an1", text: "Evening feeding & litter check (Panther & Junior)", done: false },
      { id: "an2", text: "Log sleep, mood & energy in Habits", done: false },
      { id: "an3", text: "Pack gym bag or resistance band for tomorrow", done: false },
      { id: "an4", text: "Plug phone away from bed (10 min wind-down)", done: false }
    ],

    /* Habits & Wellbeing */
    daysLabels: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    sleepHours: [7.4, 6.8, 7.9, 7.2, 6.5, 8.1, 7.6],
    selectedSleepDay: 6,
    moodRatings: [4, 3, 4, 4, 3, 5, 4],
    energyRatings: [4, 3, 5, 3, 3, 4, 4],
    habits: [
      { id: "h1", name: "Protein target (150g+)", days: [true, true, true, true, false, true, true] },
      { id: "h2", name: "Water (3L+)", days: [true, true, false, true, true, true, true] },
      { id: "h3", name: "Creatine (5g)", days: [true, true, true, true, true, true, true] },
      { id: "h4", name: "Panther & Junior care", days: [true, true, true, true, true, true, true] },
      { id: "h5", name: "20 min focused study / project", days: [true, false, true, true, false, true, true] },
      { id: "h6", name: "Stretch / Mobility (5+ min)", days: [false, true, true, false, true, true, false] }
    ],

    /* Calendar */
    calYear: 2026,
    calMonth: 11, // 0-indexed => December 2026
    calFilter: "All",
    calAutoSync: true,
    calendarCategories: [
      { id: "Uni HQ", name: "Uni HQ", color: "#6d192f" },
      { id: "Gympulse", name: "Gympulse", color: "#2f5170" },
      { id: "Fitness", name: "Fitness", color: "#3f6212" },
      { id: "Work/Life", name: "Work/Life", color: "#b4532a" }
    ],
    externalCalendars: [],
    eventOverrides: {},
    events: [
      { id: "ev1", date: "2026-12-19", title: "Review Gympulse UI", category: "Gympulse" },
      { id: "ev2", date: "2026-12-21", title: "Upper A + HIIT", category: "Fitness" },
      { id: "ev3", date: "2026-12-22", title: "Advisor Check-In & Audit", category: "Uni HQ" },
      { id: "ev4", date: "2026-12-22", title: "Lower A Session", category: "Fitness" },
      { id: "ev5", date: "2026-12-23", title: "GitHub Pages Live Launch", category: "Gympulse" },
      { id: "ev6", date: "2026-12-23", title: "Upper B + HIIT", category: "Fitness" },
      { id: "ev7", date: "2026-12-24", title: "Lower B Session", category: "Fitness" },
      { id: "ev8", date: "2026-12-26", title: "ChargerRec Event Shift", category: "Work/Life" },
      { id: "ev9", date: "2026-12-27", title: "Portfolio .ipynb Polish", category: "Gympulse" },
      { id: "ev10", date: "2026-12-29", title: "Outbound Flight (Trip)", category: "Work/Life" },
      { id: "ev11", date: "2026-12-30", title: "Travel Workout Day A", category: "Fitness" },
      { id: "ev12", date: "2027-01-01", title: "Travel Workout Day B", category: "Fitness" }
    ],

    /* Uni HQ (Butter Yellow & Burgundy) */
    uniAssignments: [
      { id: "u1", course: "Strategic Management", title: "Literature Review", due: "Due Jan 12", progress: 72 },
      { id: "u2", course: "Corporate Finance", title: "Capital Allocation Proposal", due: "Due Jan 18", progress: 55 },
      { id: "u3", course: "Operations Analytics", title: "Executive Case Deck", due: "Due Jan 24", progress: 40 },
      { id: "u4", course: "Business Law & Ethics", title: "Policy Brief & Summary", due: "Due Feb 2", progress: 88 }
    ],
    advisorChecklist: [
      { id: "ad1", text: "Run full Finance & Management degree audit", done: true },
      { id: "ad2", text: "Confirm summer course offerings & online availability", done: false },
      { id: "ad3", text: "Verify projected graduation timeline & credit buffer", done: false },
      { id: "ad4", text: "Ask about credit-bearing Finance / ops internships", done: false },
      { id: "ad5", text: "Check spring registration hold & advisor pin", done: true }
    ],
    uniNotes: "Questions for advisor:\n• Which summer finance elective pairs best with an internship schedule?\n• Are there capstone prerequisites I need locked in by spring?",

    /* Projects HQ */
    projectFilter: "All",
    projectTasks: [
      { id: "p1", group: "Gympulse", title: "Enable GitHub Pages on main branch & verify .nojekyll", meta: "Deployment", status: "In Progress" },
      { id: "p2", group: "Gympulse", title: "Audit mobile bottom bar & rest timer spacing on Safari", meta: "UI Polish", status: "Next" },
      { id: "p3", group: "Gympulse", title: "Test Service Worker offline cache & home-screen icon", meta: "PWA QA", status: "Done" },
      { id: "p4", group: "Gympulse", title: "Verify JSON backup export/import roundtrip", meta: "Reliability", status: "Done" },
      { id: "p5", group: "Portfolio", title: "Financial modeling analysis notebook (.ipynb)", meta: "LinkedIn Portfolio", status: "In Progress" },
      { id: "p6", group: "Portfolio", title: "One-page Executive Memo (clean PDF export)", meta: "LinkedIn Portfolio", status: "Done" },
      { id: "p7", group: "Portfolio", title: "Strategic Management slide deck refresh", meta: "LinkedIn Portfolio", status: "Next" },
      { id: "p8", group: "Portfolio", title: "Intro to Agent Skills — highlight & takeaway post", meta: "LinkedIn Portfolio", status: "In Progress" }
    ],

    /* Fitness HQ */
    fitnessMode: "gym", // "gym" | "travel"
    gymCompleted: {
      "upper-a": true,
      "lower-a": true,
      "upper-b": true,
      "lower-b": true
    },
    travelCompleted: {
      "travel-a": false,
      "travel-b": false
    },
    hiitSessions: [
      { id: "hi1", label: "Session 1 · Mon", detail: "5× (1m 30s walk / 30s sprint)", done: true },
      { id: "hi2", label: "Session 2 · Wed", detail: "5× (1m 30s walk / 30s sprint)", done: true },
      { id: "hi3", label: "Session 3 · Fri", detail: "5× (1m 30s walk / 30s sprint)", done: true }
    ],

    /* Travel & Life HQ */
    trip: {
      name: "Winter Reset Trip",
      dates: "Dec 29, 2026 — Jan 4, 2027",
      outbound: { from: "CLT", fromCity: "Charlotte, NC", to: "DEN", toCity: "Denver, CO", info: "Departs 8:15 AM · Layover 1h 10m (DFW)" },
      inbound: { from: "DEN", fromCity: "Denver, CO", to: "CLT", toCity: "Charlotte, NC", info: "Departs 2:40 PM · Nonstop (3h 15m)" },
      notes: "Seat preference: aisle · Confirmation: #TBD · Pack 30-lb band inside carry-on."
    },
    packingList: [
      { id: "pk1", category: "Tops", text: "3× neutral merino/cotton tees", done: true },
      { id: "pk2", category: "Tops", text: "1× tailored button-down + 1× knit sweater", done: false },
      { id: "pk3", category: "Bottoms", text: "1× dark chinos + 1× relaxed denim", done: true },
      { id: "pk4", category: "Outerwear & Shoes", text: "Packable jacket + clean white sneakers", done: false },
      { id: "pk5", category: "Workout Gear", text: "30-lb resistance band + handles/anchor", done: false },
      { id: "pk6", category: "Workout Gear", text: "2× athletic shorts/tees + training shoes", done: false },
      { id: "pk7", category: "Tech & Essentials", text: "Chargers, headphones, ID & toiletries pouch", done: false }
    ],
    shifts: [
      { id: "sh1", date: "Dec 21", time: "5:00 PM – 9:30 PM", role: "ChargerRec Event Support", location: "Main Arena", status: "Confirmed" },
      { id: "sh2", date: "Dec 26", time: "1:00 PM – 6:00 PM", role: "ChargerRec Event Support", location: "Recreation Center", status: "Swap Needed" },
      { id: "sh3", date: "Jan 6", time: "4:30 PM – 9:00 PM", role: "ChargerRec Event Support", location: "Court 1–3", status: "Pending" }
    ],
    petCare: [
      { id: "pt1", text: "Leave feeding schedule & portion scoop for Panther & Junior", done: false },
      { id: "pt2", text: "Check vet contact card & spare carrier location", done: true },
      { id: "pt3", text: "Fresh litter boxes & extra water fountain filter before leaving", done: false }
    ]
  };
};
