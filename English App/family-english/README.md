# Family English · إنجليزي العيلة

A free, installable, offline-friendly English app for an Egyptian Arabic-speaking family.
Plain HTML, CSS and JavaScript modules. No build step, no accounts, no API keys, no paid services.

برنامج مجاني لتعلم الإنجليزي للعيلة، بيتثبت على الموبايل أو الكمبيوتر وبيشتغل من غير إنترنت بعد أول فتحة. مفيش حسابات ولا مفاتيح API ولا أي خدمة مدفوعة.

---

## Zero-cost rules (non-negotiable)

- Runs entirely in the browser. No server code, no database server, no paid AI, no API keys.
- Your Claude subscription is only used *in chat* to help write code and content. The app never calls Claude.
- Optional hosting: **GitHub Pages on a free public repository**. Free, HTTPS included.
- **Public means public:** anyone can see the website *and* the repository (code + lessons).
  Profiles, answers, recordings, progress and backup files are **never** put in the repository or on the host.
  They live only in each device's browser storage (IndexedDB).
- No analytics, cookies, ads, third-party scripts, fonts or embeds (Content-Security-Policy blocks them).

## Run it locally (computer)

You need Python 3 (free). In the project folder:

```bash
python3 -m http.server 8080        # Windows: py -m http.server 8080
```

Open **http://localhost:8080** in Chrome, Edge, Firefox or Safari.
`localhost` counts as a secure address, so offline mode and install work there.

> A phone opening your computer's address (e.g. `http://192.168.1.5:8080`) is **not** secure,
> so offline mode and install will not work that way. Use GitHub Pages (HTTPS) to test on phones.

Quick self-checks (optional):

```bash
python3 tools/check.py     # versions match, every file is cached for offline, EN/AR strings match
node tests/run.mjs         # scheduler, points/streak/badges, exercises, lesson validation (needs Node.js, free)
```

## Put it online with GitHub Pages (optional, you do this — I don't create accounts for you)

1. Create a free GitHub account if you don't have one.
2. New repository → name it e.g. `family-english` → **Public** → Create.
3. "Add file → Upload files" → drag in **everything inside** this folder (keep the folders `css`, `js`, `icons`, `tools`, and the file `.nojekyll`). Commit.
   *Tip: uploading folders is easiest from a computer browser.*
4. Settings → Pages → Source: **Deploy from a branch** → Branch `main`, folder `/ (root)` → Save.
5. Wait 1–2 minutes. Your app is at `https://<your-username>.github.io/family-english/`.

Never upload backup files (`family-english-backup-*.json`) to the repository.

## Install on a device

Open the HTTPS address once while online, then:
- **Android** (Chrome/Edge/Samsung Internet): ⋮ menu → *Install app* / *Add to Home screen*.
- **iPhone/iPad**: Share → *Add to Home Screen* (Safari; on iOS 16.4+ also other browsers' Share menu).
- **Windows/Mac** (Chrome/Edge): install icon in the address bar, or menu → Install.
- **Mac Safari 17+**: File → Add to Dock.
- **Firefox desktop**: may not offer install — just bookmark it. It works the same as a website.

The in-app screen **Settings → Install the app** shows the same steps.

## Updating safely

When a new version is uploaded, the app shows **"A new version is ready → Update now"**.
Updating replaces only the app files (the shell cache). Profiles and progress in IndexedDB are not touched.
Still: export a backup before big updates.

**For whoever edits the code:** after changing any file, bump `VERSION` in `sw.js` **and**
`APP_VERSION` in `js/config.js` to the same value, add new files to the `SHELL` list in `sw.js`,
then run `python3 tools/check.py`.

## Points, streaks and review (Batch 2)

- Every profile has **play mode** (points, levels, streak, badges, celebrations) or **normal mode** (calm screen).
  Switch any time in Settings → *Practice & fun*. Nothing is lost: normal mode only hides things.
- The exact rules (XP per activity, levels, the forgiving streak, the review schedule) are in the app under
  Settings → *How points work*, and in `js/rules.js` and `js/srs.js`.
- Review words come from `content/starter/a1-starter-01.json` (20 A1 words). Daily packs of 100 words arrive with the import milestone.

## Lessons, audio and speaking (Batch 3)

- **Learn** tab → A1 · Unit 1 "Hello! Me and my family": words, grammar, listening, listen-and-repeat,
  role-play (everyday / work / travel), reading, writing, progress check. Lesson files live in `content/a1/` as JSON (data only).
- **Audio** uses the device's own English voice (Settings → *Voice & microphone*). A voice that runs on the device
  is preferred because it works offline. If there is no usable English voice, lessons show transcripts instead of audio buttons.
- **Recording** is optional. Recordings stay on the screen only — never saved, never uploaded — and vanish when you leave.
  A blocked or missing microphone just shows a friendly note; practice continues.
- The app uses **no speech recognition** and gives **no pronunciation score**. Role-plays are scripted, not AI.

## Placement test (Batch 4)

- **Learn → Find your level** (or the Home tile). Up to 36 original questions, A1 → C2: vocabulary, grammar,
  reading, and listening only when a voice works (otherwise listening is "not assessed", never zero).
- It stops at the first level you don't secure (60%+). That level is the recommendation, marked **provisional** —
  not a certificate, and it does not measure speaking or writing.
- You can choose a different level any time; your test result is kept separately and never changes.
- If your level has no lessons yet, the app says so and A1 stays open for practice.
- Questions live in `content/placement/bank-v1.json`; the scoring rules are in `js/placement.js`.

## Kids' corner (Batch 5)

- A child profile opens straight into **games**: matching cards, listen-and-tap, colour hunt, and a short story with picture questions.
- Finishing a game earns a **sticker** for the sticker book. Children never see numbers, points or comparisons (XP is kept quietly).
- **No** chat, ads, purchases, external links, network features or recording in the kids' corner.
- Grown-up screens (settings, profiles, backups…) need a **2-second press-and-hold** from a child profile. It keeps little fingers in the games; it is not a lock.
- The optional age range only changes difficulty (3–5: 3 pairs and 3 choices; 9–12: picture ↔ written word).
- **Teacher guide** (Settings → *Kids teacher guide*): goal, steps, English phrases with Arabic, off-screen ideas, and good habits for every game. Printable.

## Library: dictionary, irregular verbs, course map (Batch 6)

- **Learn → Dictionary**: the most useful English words in frequency order (8,000 now, growing to 10,000 — about 500 per batch). Most words have a **Word family** box (happy → happiness, unhappy, happily) with the type and Egyptian Arabic of each member; searching a family word ("eagerness") finds its base word.
  Search in English or Arabic (also by forms like "went" → go), filter by level and word type. Each word has US IPA,
  🔊 (device voice), Egyptian Arabic meaning, English definition, an example with translation, tips, and
  *Add to my review cards*. Nouns, verbs, adjectives and adverbs from the dictionary also flow into the daily review after the starter words.
- **Report a problem** on any word: saved on the device; copy your reports into your Claude chat to get them fixed.
- **Learn → Irregular verbs**: 171 verbs with the three forms, IPA and Arabic, grouped by sound pattern with a memory tip for each group, plus a 10-verb drill.
- **Learn → Course map**: every area of English (grammar A1–C2, vocabulary, pronunciation, spelling, listening, speaking, reading, writing, exams, kids) — 156 topics with status and tips & tricks. Green = ready.
- Licences for the word list (wordfreq, CC BY-SA 4.0) and pronunciations (CMUdict) are in `CREDITS.md`.

## Grammar course (Batch 7)

- **Learn → Grammar**: topic pages with the rules (English + Egyptian Arabic), a form table, examples with 🔊,
  common mistakes (especially for Arabic speakers), **tips & tricks to level up**, and 10 practice questions with explanations.
- **A1 is complete (20 topics)**: present simple, present continuous, articles, there is/are, plurals, possessives, have / have got, adverbs of frequency, can / can’t, imperatives, question words, prepositions of place, in / on / at for time, subject/object pronouns, this / that / these / those, countable / uncountable + some / any, like / love / hate + -ing, past simple of be, past simple regular, past simple irregular.
- **A2 is complete (16 topics)**: past continuous, present perfect, comparatives and superlatives, going to and will, much / many / a lot of / a few / a little, adverbs of manner, should / must / have to, subject and object questions, possessive pronouns, too and enough, first conditional, infinitive of purpose, used to, relative clauses, prepositions of movement, phrasal verbs basics.
- **B1 complete (18 topics)**: present perfect vs past simple, present perfect continuous, zero and second conditionals, past perfect, passive voice, reported speech, modals of deduction (must / might / can’t), question tags, verb + -ing or to + verb, future arrangements (present continuous), so / such, all / both / either / neither / none, articles: the full rules, indirect questions, wish (present), be used to / get used to, make / let / allow, reflexive pronouns.
- **B2 complete (12 topics)**: third and mixed conditionals, future continuous and future perfect, wish / if only (past regrets), passive in all tenses + have something done, reporting verbs, non-defining relative clauses, modal perfects (should / must / could have), linking words, gerund vs infinitive (change of meaning), participle clauses, narrative tenses, the more…, the more…
- **C1 complete (11 topics)**: inversion for emphasis, cleft sentences, It is said that… / He is thought to…, the subjunctive, ellipsis and substitution, nominalisation, advanced conditionals, discourse markers and hedging, future in the past, needn’t have / would rather / had better, fronting and complex noun phrases.
- **C2 complete (5 topics)**: tense and aspect (fine distinctions), determiners and articles (advanced), stylistic inversion and emphasis, register (formal vs informal grammar), academic grammar features. **The grammar course A1–C2 is now complete (82 topics).**
- **Learn → Phrasal verbs** (🔗): the most useful phrasal verbs in sets of 10 — meaning in Egyptian Arabic, real examples, common mistakes, tips and 10 exercises per set. So far: Set 1 everyday life, Set 2 work and the office, Set 3 people and relationships, Set 4 travel and getting around, Set 5 problems and solutions, Set 6 money and shopping (60 verbs). More sets with every update.
- Dictionary parts you open while online are kept for offline use automatically; the Offline screen shows each part.

## Backups (important)

- Each profile can be exported from **Settings → Export this profile** as a private `.json` file.
- **Restore** from Settings → *Restore from a backup file* (or the Welcome screen). Nothing changes until you confirm; a bad file changes nothing.
- Clearing browser data, uninstalling, private browsing, or changing devices can erase progress unless you have a backup.
- Keep backup files private. They are not encrypted.

## Profiles are not accounts

Profiles separate progress for convenience. There is no password: anyone using the device can open any profile.
Child profiles never store a name, birth date, email or recording — only a picture and an optional age range.

## Project layout

See `BUILD-STATUS.md` for the file tree, schema version, what's done, known limits and the next step.
