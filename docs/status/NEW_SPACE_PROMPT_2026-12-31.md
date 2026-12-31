# Restart prompt: Poker Score V3 theme work (written 31 Dec 2026, 16:25 UTC)

Paste everything below the line into a new space.

> UPDATE 16:50 UTC: the interaction pass in section 5 was committed and pushed after a short real-Firebase smoke (5 hands, 9 all-ins, Run it twice, Rail, straddles, 0 problems) and the V3 suite (177/177). The full audit was NOT run. `tools/live-v3.js` now blocks service workers when `LOCAL=1`: without that, the browser's own update check fetches the real live `sw.js`, finds it different from the local one and reloads every phone 2-10 s after load, which looks like "players could not take a seat". That is a harness artifact, not a product bug. Production phones reload once after a deploy by design.

---

You are continuing work on **Poker Score**, my poker-night app. Work in `/shared/user/personal/Poker`. First read, in this order: `AGENTS.md`, `.context/2026-12-31-theme-lab-candidate.md`, `docs/status/V3_AUDIT_2026-12-31.md`, `docs/status/BUG_REPORT_CLAUDE_2026-12-31.txt`, `docs/status/THEME_RENDER_REVIEW_FIXES_2026-12-31.md`, `v3/THEME_WORLDS_SPEC.md`. A readable copy of the previous chat is at `/shared/user/personal/chat-recovery-2026-12-31.md` (my messages and the assistant's text replies). Read it before asking me anything I may already have answered.

## 1. What the app is

- Static web app on GitHub Pages: https://giacomosainaghi80-svg.github.io/Poker-/ (repo `giacomosainaghi80-svg/Poker-`). Firebase Realtime Database backs multi-phone tables. No server of ours.
- **V3 is the stable app** (`v3/`). `v3-test/` is a generated copy plus the Theme Lab, shown only in the V3 Test menu. V2 is older; do not touch it.
- Modes: app-dealt Hold'em (cards, equity, All-in Show), physical cards with digital chips, and a point tracker.
- The whole game is an event log replayed identically on every phone (`v3/src/core/engine.js`, `sync.js`). Never add a Firebase path or event type for visuals. Visuals are display only and derive from shared state.
- `v3/cash.html` is generated: edit sources under `v3/src/`, then run `node tools/build-v3.js`, then `node tools/build-v3-test.js`. Both have `--check` modes. Some code (All-in Show, UI) lives directly in `cash.html`; it is not all generated.

## 2. Rules I want you to follow (important)

1. **Do not push without my explicit approval.** Commit locally, tell me the commit, wait for "push".
2. **Check with me before running any full audit.** I said this explicitly. Build first, then ask.
3. GitHub pushes need a credential I cache myself (never ask me to paste a token in chat). Use `GIT_TERMINAL_PROMPT=0`. If push fails with "could not read Username", give me the cache command and wait.
4. Never weaken Firebase rules. No schema changes without asking.
5. Original art only. No third-party or generated-at-runtime media. No emoji in key UI (iPhone shows them, but the headless test browser shows empty boxes; see the open item below).
6. Be concise, plain language, no filler. Tell me what you verified and what you did not.
7. Production hygiene: tests create real Firebase tables; make sure they are deleted afterwards.

## 3. Where the code lives and how to publish

- `/shared/user/personal/Poker` is the **working tree and is not a git repo**.
- The authoritative git clone is `.kiro/scratch/publish-theme-lab-20261231` (branch `main`). To publish: copy changed files from the working tree into that clone (previously done with a small python overlay of `v3/`, `v3-test/`, `tools/`, `AGENTS.md`, `docs/status/`), re-run `node tools/build-v3.js --check`, `node tools/build-v3-test.js --check` and the V3 tests **inside the clone**, `git diff --check`, commit, then ask me to approve the push.
- Git state at handoff: remote `origin/main` = `41ea3d8` ("Fix themed tables and all-in presentation flow", **live**). Local clone is one commit ahead: `b136a27` ("Gate new tables to polished themes"), **audited but not pushed**. Everything in section 5 is **in the working tree only, not yet in the clone, not committed**.
- After a push: watch GitHub Actions ("V3 tests", "pages build and deployment"), then compare SHA-256 of every changed runtime file against Pages, then smoke-load the live page. Clear the credential cache afterwards (`git credential-cache exit`).

## 4. Design decisions already made (do not reopen without asking)

- Only **three polished worlds** are offered for new tables: **Private Casino, Clockwork, Wonderland** (plus "Surprise me", which picks only among those). The other five (comic, underground, arcana, grimoire, dystopia) stay in the engine for old tables and for forcing in test mode. Do not delete them.
- Style is fixed per table at creation. Each phone can set its own All-in Show intensity (Off / Mild / Spicy / Acid trip).
- During flop and turn of an all-in, the **normal probability screen stays up**; effects are background only. The river keeps a dedicated show. Final showdown and winner get the takeover.
- Story chapters (cheerful, mild, dark, horror) are chosen deterministically from shared context by `v3/src/theme-story.js`. The first all-in is cheerful or mild. Dark and horror unlock only after history or harm. Never jump from dark/horror straight to cheerful.
- **Card backs** (`PokerThemeStory.cardBack(theme, table, allInsSeen)`): Casino alternates red and blue after each completed all-in, with a deterministic **2%** green-and-gold prestige back after an all-in. Clockwork cycles brass/cyan/enamel; Wonderland cycles checkerboard/Queen/Cheshire. Generated by `tools/make-theme-card-backs.js`.
- Table art must leave empty space so the **backgrounds are visible**. I love the backgrounds; they must be used well.
- Mid-hand events (comeback, suck-out, bad beat, rivered) must happen **on the table in the background**, not open a new full-screen page.
- Physical-card and point-tracker modes must never show cards, equity, outs or a river reveal they do not know.

## 5. Built since the last push, NOT yet audited, NOT committed (working tree only)

Shell is `poker-score-v3-shell-39`. V3 suite: 177/177. Both `--check` builds pass. A focused browser check passed (3 themes, no page errors).

1. Comeback / suck-out / bad beat / rivered now use `scenicBeat` + `scenicAmbient` (background) instead of `scenicStage('shock')`.
2. **Theme-specific river shows** from existing assets: `river-world` layers (Casino spotlight + fin + back, Clockwork ring/orbit/gear, Wonderland eyes/grin/rising cards) behind the generic river mechanics. CSS at the end of `v3/cash-v3.css`.
3. **Backgrounds restored**: `#tableArt` world layer forced to z-index 0 with art at full strength, so Clockwork gears/pistons/steam and the other worlds show in the space around the smaller table. (This answers "where are the gears?": they were a world layer sitting behind the page; after the table shrank they were hidden. It was a regression, now fixed. Verified in a 390×844 screenshot.)
4. **Menu bug with Deal-cards options open**: modals now set `body.modal-open`, sit above the bottom bar (z-index 1200), hide the bar and scroll fully. Verified at 390×844.
5. **Run it twice: local "Skip Run it twice animations"** button (`#btnSkipRunTwice`, `skipRunTwiceAnimations`). It sends no game event and does not change consent, boards or payouts.
6. **Player-order dial per world**: Casino = roulette wheel, Clockwork = clock face with hand, Wonderland = Mad Hatter hat on a Cheshire-style face. (`.dialbox.dial-<world>` in `cash-v3.css`, class set in `renderTable`.) Looked good in screenshots.
7. From `BUG_REPORT_CLAUDE_2026-12-31.txt`:
   - **#1 (HIGH) full replay on every event**: `sync.js` now applies append-only events incrementally and falls back to full replay for undo, reordering, removal, metadata change. Counters exposed via `replayMetrics()`. Tests in `v3/tests/incremental-sync.test.cjs` (equivalence with full replay, undo fallback, 2,000-event log stays incremental). Also private-card updates no longer clear the cache, and the story-history cache key was loosened.
   - **#3 (MEDIUM) "Deal queued…" never deals**: hard cap per intensity (10/16/25 s), second tap on the button deals at once (label "Deal now (queued)").
   - **#2 (LOW)** 4 px under the bottom bar at 360×640: portrait compact seat rows tightened. **Not re-measured yet.**
   - Raise-panel Back button now has its own id `#btnRaiseBack`; `tools/live-v3.js` closes stale panels and waits out the 600 ms tap guard.
   - Casino winner figure given a tuxedo/gold rim; Clockwork lower machinery lit (theme suggestions T6, T8; not visually re-reviewed).
8. Removed the mushroom emoji from the "Acid trip" labels (it rendered as an empty box).

## 6. What to do next (in this order)

1. Sync the working tree into the publish clone, commit as a separate commit on top of `b136a27`.
2. **Ask me** whether to run the audit. If I say yes: `tools/check.sh` (takes about 45 minutes, mostly the money test, run in the background with `setsid nohup`), jsdom UI suites (`mkdir -p /tmp/jsd && cd /tmp/jsd && npm install jsdom`, then `node v2/tests/ui-*.test.js`), `tools/layout-shots.js` matrix (cash/dealt, 2/4/6/9 players, 360×640 and 393×852, long names), `tools/theme-table-shots.js` (casino, clockwork, wonderland at 360×640, 393×852, 844×390), `tools/soak.js` (use `STUCK_MS=35000` for Acid), and `tools/live-v3.js` with `LOCAL=1` against real Firebase (dealt and cash, two phone sizes, `RAIL=1`). Playwright is expected at `/tmp/pw/node_modules/playwright-core`, Chrome at `~/shared/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome`; reinstall if `/tmp` was cleared.
3. Specifically re-verify: the 4 px layout case; Deal queued on a real all-in hand (the original bug reproduces with `MODE=dealt PLAYERS=4 HANDS=8 CHAOS=1 ALLIN=0.15 SIZES=390x844,360x640 node tools/live-v3.js`); the Run-it-twice skip on a real table; the modal on a real 360×640; the new river shows on Spicy and Acid; reduced-motion; no text or cards covered; Skip button always visible.
4. Also performance-test the incremental replay: `node tools/perf-long-night.cjs` then `node tools/perf-replay-phone.js` (should no longer reach seconds at 300 hands).
5. Delete the stray cash table **CWRUYE** left in Firebase by a previous test run (host delete, console Data tab, or the 12-hour idle rule).
6. Ask me before pushing.

## 7. Open questions for me (I said I would answer later; ask again when relevant)

- Should All-in Show extend to **every V3 mode**? The assistant proposed: app-dealt = full experience; physical cards with digital chips = themed table, background pressure and host-confirmed winner finale only; point tracker = themed celebration when a hand is marked all-in. Nothing was built for this yet.
- Which of the five hidden worlds should be polished next, and when do they come back into setup?
- Open design questions about the Casino sharks, Casino climax, Clockwork machine and climax are listed in the recovered chat (search "How literal should the sharks be"). Treat my later answers as the decision.

## 8. Still open from earlier reports (not touched, not re-checked)

From `BUG_REPORT_CLAUDE_2026-12-30.txt`: Show/Muck buttons below the screen with 6+ players in portrait (MEDIUM); a Deal tap can be lost between hands (MEDIUM, possibly the same root cause as Deal queued); "Bet 200" cut on a 9-player tile at 360×640; All-in Show caption over the Deal button; empty space in the bottom bar; board scrolls away in landscape; seat picture redraws after a join link opens.
Theme render review (`theme-render-review-2026-12-31/README.md` and the BUG_REPORT "THEME RENDERING" section) suggestions T1, T4, T5, T7 are only partly addressed; T1 (empty lower half of all-in scenes) and T5 (Lab quiet preview) are the main ones left.

## 9. Known test-environment quirks

- The headless Chrome has no colour-emoji font, so emoji (for example the gacha machine in the river show) appear as empty boxes in screenshots. Real iPhones render them. Do not report that as a product bug, but do prefer SVG over emoji for anything important.
- A 20-hand cash soak once lost its browser context; reruns with fewer hands passed. Acid trip can legitimately take 28 s, so use `STUCK_MS=35000`.
- The previous chat summary lost the first 522 messages. Full history is in `/shared/user/.kiro/sessions/cli/b362f412-60fa-4eee-8632-8ce900e07355.jsonl` if you need exact wording.

Start by reading the files in the first paragraph, summarise your understanding in a few lines, then do step 1 of section 6 and ask me about the audit.
