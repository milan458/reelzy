# Plan and task state

Updated: 12 Dec 2026 (cloud workspace, render check). The reviewer updates this file when a task changes state.

## Who does what

| Role | Who | Does |
| --- | --- | --- |
| Director | Milan | Decisions, test recordings, judging looks by eye, daily posts, accounts and payments |
| Reviewer | The main Claude session | Writes briefs, designs formats and look sheets, reviews every hand-in, checks licences, commits |
| Coder, default | `coder` subagent (Sonnet) | Scaffolding, scripts, parts built to a look sheet, pages, integrations |
| Coder, hard tasks | `coder-hard` subagent (Opus) | The zoom detector, template motion, any task `coder` fails twice |

## Review checklist

- Runs clean from a fresh checkout with the documented commands.
- Meets every "Done when" line in the brief, and adds nothing beyond it.
- Plan and brand files are validated, and a bad file fails with a clear message.
- Stills match the look sheet: safe areas, type sizes, easing, nothing covering
  the key part of the screen.
- All motion is frame-based.
- Outside code is MIT, Apache-2.0 or BSD and listed in `THIRD_PARTY_NOTICES.md`.
- Nothing from Remotion, ffmpeg, Apple's device artwork or stock libraries is
  copied into the repo.
- Every model is named explicitly.
- `npm audit` shows no high or critical findings.

## Tasks

State: done, review (handed in, being checked), ready, blocked.

### Week 1 (14 to 20 Dec)

| # | Task | Who | State | Done when |
| --- | --- | --- | --- | --- |
| 1 | Plan and brand file format; look sheet for the Screen demo reel | Reviewer | done; look sheet awaits Milan's approval | Format covers trims, zooms, captions, audio, output size |
| 2 | Project scaffold with validation, motion and theme data | coder | done; renders (cloud workspace) | A sample plan renders a placeholder video in 9:16 |
| 3 | Footage reader: facts, sampled frames, transcript wrapper | coder | done; flags checked against whisper.cpp, a speech run still due | Three test recordings each produce frames and a word-timed transcript |
| 4 | Landing page, checkout and unlock page | coder | built and reviewed; test purchase after deploy still due | A test purchase issues a key; the unlock page releases the download |
| 5 | Zoom detector for recordings with no tap data | coder-hard | blocked: needs five test recordings | On five recordings, at least 8 in 10 proposed zoom regions are right against before and after stills |
| 6 | Zoom and pan camera | coder | done; `ZoomPan.tsx` rendered and checked | Zooms chain without snapping |
| 7 | Kit of parts: device frame, captions, hook title, end card, music and sound cues | coder | done (7a visual parts, 7b sound cues); stills await Milan; whoosh and pop added, no music bed for now | Each part renders alone from sample data and follows the look sheet |
| 8 | Screen demo reel template | coder-hard | done on one recording (DayXero), motion approved by Milan; motion blur done and reviewed (8c); the rest of the look awaits Milan | Five test recordings render with no hand edits and pass the look sheet (one for now; the other four when they arrive) |
| 9 | Self-review step: one still per beat, checklist, loudness check | coder | after 8 | A planted fault, a caption over the key area, is caught and fixed |
| 10 | Skill instructions for `/demo-reel` and `/brand-setup`, with install steps | coder, edited by reviewer | after 8 | A fresh Claude Code session installs and renders from the instructions alone |
| 11 | Install test on a clean Windows machine and an older Mac | Milan | after 10 | Both render the sample, or the limits are stated on the page |

### Week 2 (21 to 27 Dec)

| # | Task | Who | Done when |
| --- | --- | --- | --- |
| 12 | Look sheets for the Launch teaser and Feature walkthrough | Reviewer | Milan approves both |
| 13 | Launch teaser template | coder-hard | Three apps' screenshots render in 16:9, 9:16 and 1:1 |
| 14 | Feature walkthrough template | coder-hard | Three recordings render with one scene per feature |
| 15 | Extra output sizes from one template | coder | Every format renders every listed size with captions inside the safe areas |
| 16 | Licence key check and gated download | coder | A valid key downloads the pack; an invalid key gets a clear message |
| 17 | Licence audit: notices file, built-with-Remotion notice, buyer licence note | Reviewer | Every borrowed file is listed; nothing restricted is in the repo |

### Week 3 (28 Dec to 3 Jan)

| # | Task | Who | Done when |
| --- | --- | --- | --- |
| 18 | App Store preview template | coder-hard | Output passes Apple's length, size and frame-rate limits |
| 19 | Style memory | coder | A correction made on one video applies to the next |
| 20 | Affiliate links | coder | A tracked link credits a test sale |
| 21 | Price review and stop-rule check | Milan and reviewer | The decision is recorded |

## Decided by Milan (13 Dec 2026)

- Working product name: **reelzy** (lower case).
- Dodo Payments approved: checkout under a new `reelzy` brand, test mode first.
- Site hosted on Netlify at a free subdomain (reelzy.netlify.app) for now.
- Phone screen recordings are cropped below the status bar.
- Work continues with one recording (DayXero) for now. Task 8 is built on it; Task 5 waits for the others.
- Whoosh and pop are made in house with ffmpeg; no music bed for now.
- Source files are linked into `video/public/` at render time (Task 8).
- Demo reel motion approved on the first DayXero render: zoom size and feel,
  curves, cut settle. Motion blur on the phone layer follows as Task 8c.

## Waiting on Milan

- Approve or change `docs/look-sheet-demo-reel.md` and the Task 7 parts: Milan judges them on the first real DayXero render from Task 8.
- Five test screen recordings: Noxium, DayXero and three other apps, in `testdata/`.
- Email to Remotion asking for written confirmation that a paid template pack is allowed.
- Which X account to grow.
