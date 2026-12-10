# BUILD-STATUS

**App version:** 0.1.0 · **Data schema:** 1 · **Current batch:** Phase 1 / Batch 1 of 5 · **Updated:** 2026-12-10

## Phase 1 plan (5 small batches)

| Batch | Contents | Status |
|---|---|---|
| 1 | App shell, EN/AR UI with RTL, PWA install + offline, versioned caches + safe update, IndexedDB, profiles (adult / child / guest), per-profile settings, export / restore / delete one profile, offline & storage screen, install help, privacy & cost screen | **Delivered, tested in headless Chrome** |
| 2 | Fun layer core: XP per activity, learner level, forgiving daily streak, starter badges, play/normal mode per profile. Spaced-repetition engine (Again/Hard/Good/Easy, documented schedule) + review screen with a small card set | Next |
| 3 | A1 starter unit (vocabulary, grammar, listening with transcript reveal, speaking listen-and-repeat + optional record/replay, reading, writing with model answer + checklist, progress check). Audio via verified device voice, text fallback | Planned |
| 4 | Provisional A1–C2 placement test (vocab, grammar, reading; listening only if audio works, else "unassessed"), skill breakdown, reasons, retake + manual override, honest "level not ready yet" result | Planned |
| 5 | Sample kids activity (picture-and-sound matching + stickers), parent teacher guide, Phase 1 acceptance pass | Planned |

## File tree (Phase 1 target — ✅ = exists now)

```
family-english/
├─ ✅ index.html               app shell, strict CSP (no third-party anything)
├─ ✅ manifest.webmanifest     relative start_url/scope → works under /<repo>/
├─ ✅ sw.js                    versioned shell cache, waits for "Update now"
├─ ✅ .nojekyll                GitHub Pages: serve files as-is
├─ ✅ README.md
├─ ✅ BUILD-STATUS.md
├─ ✅ css/app.css              mobile-first, logical properties (auto RTL), dark mode
├─ ✅ icons/                   192, 512, maskable 512, apple-touch 180
├─ js/
│  ├─ ✅ app.js                boot, hash router, top bar, nav, banners
│  ├─ ✅ config.js             APP_VERSION, SCHEMA_VERSION, backup limits
│  ├─ ✅ i18n.js               EN + Egyptian-friendly AR strings, dir/lang switch
│  ├─ ✅ db.js                 IndexedDB + migrations + one-transaction helper
│  ├─ ✅ prefs.js              localStorage: UI language, active profile only
│  ├─ ✅ ui.js                 safe DOM builder (no innerHTML), dialog, toast
│  ├─ ✅ profiles.js           create / update / delete one profile
│  ├─ ✅ backup.js             export / validate / transactional restore
│  ├─ ✅ pwa.js                SW register, install prompt, update, storage
│  ├─ ✅ views/profiles.js     welcome, who's learning, new profile
│  ├─ ✅ views/home.js         adult/guest home, kids home placeholder
│  ├─ ✅ views/settings.js     settings, export, delete, restore screen
│  ├─ ✅ views/device.js       offline & storage, install help, privacy & cost
│  ├─    gamify.js             (B2) XP, levels, streak, badges, modes
│  ├─    srs.js                (B2) spaced repetition scheduler
│  ├─    views/review.js       (B2)
│  ├─    audio.js              (B3) device-voice check, playback, recorder
│  ├─    views/lesson.js       (B3)
│  ├─    placement.js          (B4) scoring + recommendation
│  ├─    views/placement.js    (B4)
│  └─    views/kids.js         (B5)
├─ content/                    (B2+) public, non-private lesson data (JSON)
│  ├─    a1/unit-01.json
│  ├─    placement/bank-v1.json
│  └─    kids/activity-01.json
└─ ✅ tools/check.py           version / shell-list / string-parity check
```

## Data model (schema 1)

IndexedDB database `family-english`:
- `profiles` — `{ id, kind: adult|child|guest, nickname (adults only), avatar, ageRange (child, optional), uiLang, arabicHelp: full|some|off, mode: play|normal, createdAt, updatedAt }`
- `records` — every per-learner item: `{ key: "profileId|type|id", profileId, type, id, data, updatedAt }`, indexed by profile and by profile+type. Future batches add types (`srs`, `lesson`, `attempt`, `xp`, `badge`…) without a migration.
- `content` — imported packs (Batch 2+), shared by the family.
- `meta` — app-level values.

localStorage holds only `fe.uiLang` and `fe.activeProfile`.

Backup file: `{ format: "family-english-backup", schemaVersion, appVersion, exportedAt, profile, records[] }`.

## Tested (Batch 1)

Run by Claude on 2026-12-10 in headless Google Chrome at 360×740, served from `localhost`: **25/25 automated checks passed**, plus a CSP run with no console errors or warnings.
Covered: Arabic RTL first launch; service worker takes control; 2 adults + guest + child created; empty nickname rejected; child and guest have no name field; child stores age range only; export of one profile contains only its records; deleting one profile leaves the others' data intact; 4 corrupt imports rejected with nothing changed (bad JSON, wrong format, unsafe field, newer schema); restore from file; re-import detects existing profile (replace / copy); EN⇄AR toggle; offline screen shows 21/21 files; **reopens in offline mode** with the profile; a setting saved offline survives reload; simulated version bump shows "Update now" and, after updating, only the new cache remains and all 8 records are kept.

**Not yet tested by me:** real phones, iOS Safari, Firefox, Samsung Internet, the actual install prompt, GitHub Pages deployment. Those are on your checklist below.

## Known limits

- Profiles are not secure logins; there's no lock on the child's "Grown-ups" screen.
- Backups are plain JSON (not encrypted). Future voice recordings will **not** be included in backups unless a later batch adds that explicitly.
- Opening the app from a phone at `http://<computer-ip>` won't enable offline/install (needs HTTPS). Use GitHub Pages for phone testing.
- If the browser denies "protected storage", it may clear data under storage pressure. Back up.
- Only the app shell works offline in Batch 1; lessons arrive in Batches 2–5.

## Acceptance checklist

### Batch 1 (test now)
- [ ] Opens normally in a browser (local or GitHub Pages).
- [ ] Installs (or shows install steps + "use as a website" fallback when install isn't offered).
- [ ] After the first online visit, turn on **airplane mode** → reopen → app loads with profiles.
- [ ] Settings → Offline & storage shows **21 of 21** files ready.
- [ ] Create 2 adults + a guest + a child. Each keeps its own language / Arabic-help setting.
- [ ] Child profile asks no name; only a picture and optional age range.
- [ ] Change a setting in airplane mode → refresh → still saved.
- [ ] Export one adult → delete that adult → the other adult and guest are unchanged → restore the file → it comes back.
- [ ] Paste junk into Restore → error message, nothing changes.
- [ ] On a narrow phone in Arabic: text right-to-left, nicknames in English display correctly, nothing cut off.
- [ ] Refresh the page many times → nothing lost.

### Later Phase 1 batches (added as features land)
- [ ] B2: XP and streak shown in play mode, hidden but kept in normal mode; switching never loses points/streak/badges; review queue separate per profile.
- [ ] B3: lesson works offline and saves progress; **denied microphone** → clear message, practice continues without recording; **no device voice** → transcript/manual practice shown, not a broken button.
- [ ] B4: placement result for a level without lessons → result shown honestly, "lessons not ready", A1 practice allowed, result unchanged; no audio → listening marked "unassessed", not zero.
- [ ] B5: kids activity works offline with no links, ads or chat; teacher guide readable.

## Next step

**Batch 2:** fun-layer core (XP, levels, streak, starter badges, play/normal mode) + spaced-repetition engine and a review screen with a small A1 card set.
