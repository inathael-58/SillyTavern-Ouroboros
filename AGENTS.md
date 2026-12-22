# Ouroboros — handoff for coding agents

Repo `inathael-58/SillyTavern-Ouroboros` (public) · SillyTavern extension · version **0.7.15** · default branch `main` · handoff written 2026-12-09.

The README is the user guide (Thai). This file is for whoever changes the code.

## What it does

A hidden co-author for the story. After each reply a Scout notes open threads (seeds); an Architect writes several secret possible fates, scores and prunes them, and locks the one that fits the real story best. The writing model only gets the next beat, the threads to pick up and constraints, never the full plan. Spoiler-free panel.

## Where its data lives

Chat metadata `ouroboros`. **The data model is specified in `docs/SPEC.md`; read it first.**

## Talks to

`globalThis.Ouroboros`. Reads Memory Hub's chat metadata. Floating button can be docked into Quick Dock. Works with Megumin Suite (see README).

## Files

- `README.md` (270 lines) — User guide (Thai).
- `ai.js` (133 lines) — Ouroboros — calling a model in the background. Each role (Scout, Architect) uses 'main' (SillyTavern's current API) or a Connection Manager profile id. If the profile is…
- `diag.js` (65 lines) — Ouroboros — on-screen diagnostics (phones have no console). Adapted from the shared overlay checklist.
- `docs/SPEC.md` (318 lines)
- `engine.js` (530 lines) — Background jobs: one at a time, never while the chat is generating; results dropped if the chat changed meanwhile.
- `icon.js` (64 lines) — Ouroboros — the snake that eats its tail. One drawing, two uses: the 24×24 mark (launcher, wand menu, settings, panel) and the head that closes the story ring on the…
- `index.js` (584 lines) — Ouroboros — เรื่องเบื้องลึกที่ไม่มีใครรู้ (SillyTavern extension) เก็บปมที่เรื่องปูไว้ วางชะตาลับหลายทางพร้อมกัน แล้วล็อกทางที่เข้ากับเรื่องจริงที่สุด…
- `launcher.js` (170 lines) — Ouroboros — floating button. Tap = open the panel · drag = move (snaps to the nearest edge). Placed in px from visualViewport, never with transform (ST puts a 3D…
- `lib.js` (1684 lines) — All state logic, pure, heavily tested.
- `manifest.json` (12 lines) — ST extension manifest.
- `package.json` (6 lines)
- `panel.js` (720 lines) — Ouroboros — the spoiler-free panel. Full screen on phones, a centred window on wide screens. Tabs: หน้าหลัก (counts and controls) · ปม (seeds) · ชะตา (peek) · คลัง…
- `style.css` (456 lines) — Ouroboros — panel and settings. Colors come from theme-palette.js (--ouro-p-*), with the theme's own variables as a fallback until the palette has been computed. One…
- `tests/ai.test.mjs` (41 lines) — Run: npm test
- `tests/engine.test.mjs` (75 lines) — Run: npm test The prompts are laid out for providers that cache a prompt's opening: what stays the same from call to call comes first, so two calls a few messages apart…
- `tests/icon.test.mjs` (27 lines) — Run: npm test
- `tests/launcher.test.mjs` (13 lines) — Run: npm test
- `tests/lib.test.mjs` (1064 lines) — Run: npm test
- `theme-palette.js` (247 lines) — Shared file (same in every repo). Copy whole; never edit here only.

## Build, test, release

- Tests: `npm test` (runs `node --test tests/*.test.mjs`). Run before every commit.
- Release: bump `manifest.json` version **and** `const VERSION` in `index.js` together.

## Watch out

- Prompts put the stable parts first so provider prompt caches hit (0.7.15). `tests/engine.test.mjs` checks this; keep the order.
- The panel must never render anything from an unrevealed fate (no spoilers), not even in tooltips or debug text.
- Thinking models run out of room on big Architect passes; work per pass was reduced on purpose (0.7.14).

## Latest changes (newest first)

- 2026-12-08 Prompts: stable parts first so provider caches bill more input at the cached rate (0.7.15)
- 2026-12-07 Architect: less work per pass so thinking models stop running out of room (0.7.14)
- 2026-12-07 Floating button: size works inside Quick Dock, live preview in settings (0.7.13)
- 2026-12-07 Floating button: adjustable size and shape (0.7.12)
- 2026-12-06 Mood chips: a 2–3 sweet-spot hint and gentle clash warnings (0.7.11)
- 2026-12-06 New mood: เซ็กซี่ (sexy) (0.7.10)

---

## Rules shared by every inathael-58 SillyTavern extension

These repos were built as one family. The same rules hold in all of them.

### Who uses this and where
- Owner: Kitima (GitHub `inathael-58`), Thai. User-facing text (UI labels, toasts, README) is **Thai**; code comments and commit messages are **English**.
- Runs on **hosted SillyTavern** (a VPS the owner cannot configure: no server plugins, no config changes) and **TauriTavern** (native SillyTavern port) on iPhone and iPad. Phones are the main screen. Every iPhone browser is WebKit, so test assumptions against iOS Safari, not desktop Chrome.
- Installed through SillyTavern → Extensions → Install extension → repo URL. Anything that needs a server plugin is not an option.

### Workflow
- Work on a branch, open a PR, merge into the default branch. Past branches are named `claude/<name>`; use any name you like.
- Commit messages: one English line in the imperative, with the new version in parentheses when it is a release, e.g. `Keep the tray under Quick Dock's z-index (1.6.4)`.
- Change only what the task asks. Do not rewrite or reformat whole files; these files are tuned by hand and a rewrite loses fixes that are not obvious from the code.

### Versions (this has broken several times)
- A release bumps **both** `manifest.json` → `"version"` **and** `const VERSION` in the code (see the repo section for which file). The update toast compares the two; if they differ it loops forever ("tap to load the new version" never goes away).
- After editing `manifest.json`, check it still parses (`node -e "JSON.parse(require('fs').readFileSync('manifest.json'))"`). A commit once left it empty and the extension stopped loading.

### Shared files: copy whole, never edit in one repo only
These files are identical across repos. Never patch them locally. If one must change, bump its version constant and copy the same file to every repo that has it.
- `theme-palette.js` (`PALETTE_VERSION 4`): readable, opaque colors computed from the user's theme.
- `float-colors.js`: adaptive colors for floating buttons.
- `night-palette.js` (`NIGHT_VERSION 1`): dark-room night mode.
- `diagnostics.js`: on-screen Diagnose button (phones have no console).

### Code layout
- Pure logic lives in `lib.js` / `core.js` / `engine.js` with **no DOM and no SillyTavern imports**, so it runs under `node --test`. Keep it that way: put new logic there and test it.
- Run the tests before every commit when the repo has them (`npm test` or `node --test …`, see the repo section).
- Prefer `SillyTavern.getContext()` over importing ST's internal modules (`../../../script.js` etc.); internal imports break when ST updates.
- Each extension exposes itself on `globalThis.<Name>` and some talk to each other (see "Talks to"). Do not rename those globals, events or element ids.

### Phone UI rules (each one cost a release)
- **No `transform` on `position: fixed` elements.** ST puts a 3D perspective on `<html>`; WebKit then draws fixed layers wrongly. Place floating buttons in px from `visualViewport`.
- Size full-screen layers with `100vh` then `100dvh`, never `height: 100%` or `top:0; bottom:0` (can be 0px tall on iPhone).
- Open panels from `click`, not `pointerup`/`touchend` (the same tap otherwise closes it). Let the backdrop ignore clicks for ~450 ms after opening.
- Un-hide the panel first, then render, and catch render errors so they show on screen.
- Settings panel (Extensions tab): long dropdown options and unbroken Thai text widen the whole column on iPhone. Constrain width (`min-width: 0`, `max-width: 100%`, `overflow-wrap: anywhere`) and test at 375 px.
- Respect Reduced Motion, but keep busy spinners turning (slower).

### Look: one visual system
- Information panels are **opaque**; floating buttons may stay translucent.
- Contrast floor on panels: text 4.5:1; icons, accent borders, state colors 3:1. Take colors from the palette variables, never literal hex.
- One accent per extension. One grey family. At most four border radii, defined once as tokens on `:root`.
- Icons are Font Awesome classes (ST already loads them), not emoji. No decorative gradients, glow, sparkles or confetti on extension chrome.
- Old code breaks some of these; apply them to what you touch, don't mass-rewrite.

Full guides are in the `skills/` folder of the handoff pack: `sillytavern-extension-overlays`, `sillytavern-extension-settings-ui`, `sillytavern-theme-colors`. Read the matching one before UI work.

### Thai text
- When writing Thai text that a chat model will read (prompts, greetings), put no space before or after names or `{{user}}`; models copy the spacing.
- Thai has no word spaces. Word splitting uses `Intl.Segmenter('th')`. Keep this in mind for search, keyword matching and line wrapping.

## Efficient Execution & Token Budget
- **Targeted Reads:** Read only files directly relevant to the task. Avoid broad codebase scans when target files are known.
- **No Redundant Reads:** Do not reread an already-inspected file unless it was modified, new evidence requires it, or prior details were lost after context compaction.
- **No Loop Verification:** Reuse findings from previous reads and tool outputs. Do not repeatedly summarize, re-plan, or re-verify established facts.
- **Strict Subagent & Browser Policy:** Never spawn subagents, browser agents, or Playwright unless explicitly requested or strictly required for the task.
- **Scoped Testing:** Run only tests directly related to the changed files or functions (e.g., skip full test suites for CSS/UI tweaks).
- **Stop When Done:** Make focused edits, verify once, then stop immediately and report. If blocked, state the exact blocker instead of repeating the same checks.
