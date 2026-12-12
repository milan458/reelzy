# Product in one page

Full spec and execution plan: https://claude.ai/artifact/E9VWLVfvukWrbtJkZstBUt
(two tabs). This page is the short version for anyone working in the repo.

## What it is

A Claude skill pack. An indie developer gives Claude a screen recording of
their app and gets back a finished marketing video, rendered on their own
computer. Pitch: "Record your app once. Get a launch video and a week of Reels."

Buyer: indie developers and small app teams who already use Claude Code.

## Formats

Each format is one command and one fixed template.

| Format | Command | Free or paid | Output |
| --- | --- | --- | --- |
| Screen demo reel | `/demo-reel` | Free, with an "edited with" credit on the end card | 9:16, 15 to 30 s |
| Launch teaser | `/launch-teaser` | Paid | 20 to 30 s in 16:9, 9:16, 1:1 |
| Feature walkthrough | `/walkthrough` | Paid | 30 to 60 s in 16:9 and 9:16 |
| App Store preview | `/store-preview` | Paid | 15 to 30 s at Apple's sizes; no device frame, minimal zoom, fades only |

Later: Talking head, Update announcement, Faceless explainer, Podcast clip.

Shared by all formats: a brand kit (`brand.json`, written by `/brand-setup`),
a self-review step that checks stills of the render, and an editable plan file.

## How a command runs

1. **Read the footage** (`tools/ingest`): facts, about 30 small frames, a
   transcript when there is speech, and later a map of where the screen changes.
2. **Plan**: Claude writes `plan.json` to `docs/plan-format.md`.
3. **Validate**: `npm run validate` in `video/`.
4. **Render**: the format's Remotion template renders the plan.
5. **Review**: stills at set frames are checked against the format's look
   sheet; a failed check changes the plan and re-renders, at most twice.
6. **Deliver** the MP4 and the plan file.

## What ships in the download

Only this kit's own code, plus material under MIT, Apache-2.0, BSD, SIL OFL or
CC0 with a notices file. Remotion, ffmpeg, whisper.cpp, model weights and stock
media are installed or fetched on the buyer's machine and never shipped.

## Selling

- Free skill unlocked by following on X and posting a link.
- Paid pack: founder price $49 once with a 14-day refund, then $79.
- Payments and licence keys through Dodo Payments.
- Stop rule: fewer than 10 founder sales three weeks after the presale opens
  means the standalone product stops and the engine moves into a hosted web
  version.

## Dates

| Milestone | By |
| --- | --- |
| Founder deal open for presale | 16 Dec 2026 |
| Free skill released | 20 Dec 2026 |
| Paid pack delivered to founders | 27 Dec 2026 |
| Fourth format shipped, price reviewed, stop rule checked | 3 Jan 2027 |
