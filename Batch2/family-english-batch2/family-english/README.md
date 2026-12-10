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
node tests/run.mjs         # scheduler + points/streak/badge rules (needs Node.js, free)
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
