# BUILD-STATUS

**App version:** 0.2.0 · **Data schema:** 1 (unchanged) · **Current batch:** Phase 1 / Batch 2 of 5 · **Updated:** 2026-12-10

## Phase 1 plan (5 small batches)

| Batch | Contents | Status |
|---|---|---|
| 1 | App shell, EN/AR UI with RTL, PWA install + offline, versioned caches + safe update, IndexedDB, profiles (adult / child / guest), settings, export / restore / delete one profile, offline & storage, install help, privacy & cost | ✅ Passed (your test) |
| 2 | Fun-layer core: XP per activity, levels, forgiving daily streak, 11 badges + collection screen, level-up / streak celebrations, play/normal mode per profile, rules screen. Spaced repetition (Again/Hard/Good/Easy, documented schedule), both directions, multiple accepted answers, daily new-word choice, 20-word A1 starter deck | **Delivered, tested in headless Chrome** |
| 3 | A1 starter unit (vocabulary, grammar, listening with transcript reveal, speaking listen-and-repeat + optional record/replay, reading, writing with model answer + checklist, progress check). Device voice only when verified; text fallback. Lesson XP + "first lesson" badge go live | Next |
| 4 | Provisional A1–C2 placement test, skill breakdown, reasons, retake + manual override, honest "level not ready yet" | Planned |
| 5 | Sample kids activity (picture-and-sound matching + stickers), teacher guide, Phase 1 acceptance pass | Planned |

## File tree (✅ = exists now)

```
family-english/
├─ ✅ index.html · manifest.webmanifest · sw.js · .nojekyll · package.json
├─ ✅ README.md · BUILD-STATUS.md
├─ ✅ css/app.css
├─ ✅ icons/ (192, 512, maskable 512, apple-touch 180)
├─ js/
│  ├─ ✅ app.js            router, top bar, 4-tab nav (Home · Review · Profiles · Settings)
│  ├─ ✅ config.js · i18n.js · db.js · prefs.js · ui.js · pwa.js
│  ├─ ✅ profiles.js       + mode, dailyNew
│  ├─ ✅ backup.js         + dailyNew
│  ├─ ✅ srs.js            NEW · pure scheduler, queue builder, answer matching
│  ├─ ✅ rules.js          NEW · pure XP table, levels, streak, badge catalogue
│  ├─ ✅ gamify.js         NEW · records XP/streak/badges inside the same transaction
│  ├─ ✅ review.js         NEW · load cards, grade card, finish session
│  ├─ ✅ content.js        NEW · loads + validates vocabulary packs (data only)
│  ├─ views/
│  │  ├─ ✅ profiles.js · settings.js (+ Practice & fun) · device.js
│  │  ├─ ✅ home.js         + fun panel (play mode) + daily review tile
│  │  ├─ ✅ review.js       NEW · review session
│  │  ├─ ✅ fun.js          NEW · badges collection + rules page
│  │  ├─    lesson.js       (B3) · placement.js (B4) · kids.js (B5)
│  ├─    audio.js           (B3)
├─ content/
│  ├─ ✅ starter/a1-starter-01.json   20 A1 words, one 20-word set
│  ├─    a1/unit-01.json (B3) · placement/bank-v1.json (B4) · kids/activity-01.json (B5)
├─ ✅ tools/check.py       versions, offline list (now incl. content), string parity, JSON validity
└─ ✅ tests/run.mjs        40 logic tests (scheduler, answers, levels, streak, badges)
```

## Data model (schema 1 — no migration needed)

- `profiles`: adds `dailyNew` (0/5/10/15/20, default 10). Older profiles get the default automatically.
- `records` types now used: `srs` (id `wordId:recog|recall`), `day` (id `YYYY-MM-DD`: xp, reviews, newIntroduced, sessions), `stat` (id `totals`), `badge` (id = badge id, `earnedAt`).
- Grading a card writes the card, the day, the totals and any new badge in **one transaction**.

## Rules (also shown in-app: Settings → How points work)

- **XP:** review card 2 (any grade) · finished session 10 · lesson 30, listening/speaking/writing 10, exam drill 15, placement 20 (when those exist).
- **Levels:** level n needs 50·n·(n−1) XP total → 0, 100, 300, 600, 1000…
- **Streak:** a day counts with any XP. One missed day keeps the streak; two missed days in a row start a new one. Milestones 7/30/100. Broken streaks get a "welcome back" message, never a scolding.
- **Review schedule:** learning steps 1 min → 10 min → graduate 1 day (Easy: 4 days). Review: Good ×ease (2.5 start), Hard ×1.2 & ease −0.15, Easy ×ease×1.3 & ease +0.15, Again → relearn 10 min, interval halved, ease −0.2. Min +1 day, max 365, ease ≥ 1.3. Recall card (meaning → English) unlocks the day after recognition graduates.
- **Arabic help:** full = Arabic meaning shown · some = behind a tap · off = English only (recall prompts use the English definition, no Arabic typing).

## Tested (Batch 2) — run by Claude on 2026-12-10, headless Google Chrome, 360×740, localhost

- `node tests/run.mjs`: **40/40** passed.
- Batch 2 browser test: **29/29** passed — includes typed variant accepted (`ميه` for مية), wrong answer flagged gently, grade buttons show next times, Enter/Space/1–4 keyboard, 10 words learned → 10 recall cards scheduled for tomorrow, XP = 2×reviews + 10, badges awarded, other adult untouched, daily new limit respected and adjustable, normal mode hides fun panel and badges while XP is kept, back to play shows same XP, level-up and 7-day-streak celebrations, grace / welcome-back messages, Arabic help off, backup includes all new record types, review offline saves, no console errors.
- Batch 1 regression: **25/25** passed (offline count now 29/29 files).
- Upgrade from 0.1.0 → 0.2.0 with an existing profile: update banner, data kept, old profile can review.
- Fixed during testing: empty items showed the word "null" in some panels; celebration dialog sat at the top of the screen; tapping the tab you're already on now restarts that screen.

**Not tested by me:** real phones, iOS Safari, Firefox, Samsung Internet, GitHub Pages.

## Known limits

- No audio yet: pronunciation is shown as IPA + an Arabic-letter cue. Real audio comes in Batch 3.
- Only 20 starter words; once all are started, only reviews remain until more content arrives.
- Learning cards due in more than 20 minutes wait for the next session.
- Day boundaries use the device's local time.
- Profiles are not secure logins; backups are unencrypted JSON.

## Acceptance checklist

### Batch 2 (test now)
- [ ] Home (play mode) shows level, XP bar, 🔥 streak, badges count, and the Daily review tile.
- [ ] Review: choose new words for today, answer a few cards, try typing an Arabic variant (e.g. `ميه`, `شكرا`).
- [ ] Finish a session → summary with XP; badges *First step* and *Session star* appear in **My badges**.
- [ ] Switch to **normal mode** → points/streak/badges disappear; switch back → all still there.
- [ ] Second adult has their own (empty) review queue and XP.
- [ ] Set Arabic help to *Off* → cards become English-only.
- [ ] Airplane mode: review still opens and saves.
- [ ] Settings → Offline & storage shows **29 of 29**.
- [ ] Export → restore a profile → review progress and badges come back.
- [ ] Optional, on a computer: `node tests/run.mjs` → 40 passed.

### Later Phase 1 batches
- [ ] B3: lesson works offline and saves; denied microphone → clear message and practice continues; no device voice → transcript/manual practice, never a broken button.
- [ ] B4: result for a level without lessons shown honestly, A1 practice allowed, result unchanged; no audio → listening "unassessed".
- [ ] B5: kids activity offline, no links/ads/chat; teacher guide readable.

## Next step

**Batch 3:** A1 starter unit with all core skills, verified device voice + text fallback, optional record-and-replay, lesson XP and the *First lesson* badge.
