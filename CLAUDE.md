# reelzy (working name)

A Claude skill pack that turns an indie developer's screen recordings into
launch videos and Reels, rendered on the user's own computer. Claude writes a
`plan.json`; one fixed Remotion template per format reads `{plan, brand}` and
renders. Templates hold all motion. Plans hold content only.

Read these before doing anything:

- `docs/product.md`: what is being built, for whom, and what ships first.
- `docs/plan.md`: how work is split, the task list and its current state.
- `docs/rules.md`: binding rules for all code. A hand-in that breaks one is rejected.
- `docs/plan-format.md`: the plan and brand file format.
- `docs/look-sheet-demo-reel.md`: how the first format looks and moves.
- `docs/open-items.md`: known gaps found in review.
- `docs/research-open-source.md`: repos, licences and licence traps. Check it
  before bringing in any outside code or asset.

## How this repo is worked on

The main session is the **reviewer**. It does not write feature code.

1. The reviewer writes a brief from `docs/brief-template.md`.
2. It hands the brief to a subagent: `coder` (Sonnet) by default, `coder-hard`
   (Opus) for tasks marked Opus in `docs/plan.md`.
3. The coder returns a hand-in in the format set by `docs/rules.md`.
4. The reviewer re-runs the checks itself, reads the key files, and for
   anything visual renders stills and looks at them. It never accepts a
   coder's claim without re-running it.
5. A failed review goes back to the same coder with specific notes. After two
   failed rounds on `coder`, the task moves to `coder-hard`.
6. Only reviewed work is committed, one commit per task, by the reviewer.
7. Milan approves anything visual before it counts as done.

Keep usage low: small tasks, `coder` by default, review by reading the change
and a few stills, never full videos.

## Commands

```
cd video && npm install
npm run typecheck
npm test
npm run validate -- ../examples/demo-reel.plan.json ../examples/brand.json
npm run still -- demo-reel out/still.png --frame=60
npm run studio

cd tools/ingest && npm install
npm run typecheck && npm test
npm run ingest -- <recording> --out <folder>
```

`ffmpeg` and `ffprobe` must be on PATH. They are never added as packages.

In a cloud workspace where Remotion cannot download its own browser, pass the
pre-installed one to `still`, `render` and `studio`:
`--browser-executable=/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell`
(the folder name may differ; look under `/opt/pw-browsers`). `testdata/` can
hold a synthetic stand-in made with ffmpeg; it is ignored by git.

## First session on the Mac

The work so far was done in a cloud workspace that could not render video or
run speech transcription. Do these before any new task, and record the results
in `docs/open-items.md`:

1. Install and run typecheck and tests in both packages.
2. Render the first still: `npm run still -- demo-reel out/still.png --frame=60`
   in `video/`. Expect 1080 x 1920, the brand background, and the label
   "s1 / HOOK / ...". Open `npm run studio` and confirm four compositions load
   at 1080 x 1920, 1080 x 1920, 1920 x 1080 and 886 x 1920.
3. The default plans in `video/src/defaults.ts` point at a recording path from
   the cloud workspace. Put a real screen recording in `testdata/` (ignored by
   git) and fix that path, or the open item about bundled samples.
4. Install whisper.cpp and one model, then run the footage reader on a clip
   that has speech. The flags and JSON field names in
   `tools/ingest/src/transcript.ts` have never met a real whisper build.
5. Record the macOS version. Remotion's documentation lists macOS 15 or later.

## Hard limits

- Outside code must be MIT, Apache-2.0 or BSD and listed in
  `THIRD_PARTY_NOTICES.md`. Assets must be CC0 or SIL OFL.
- Never copy from Remotion's repo, templates or skills. Never ship ffmpeg.
- No Apple device artwork; device frames are generic and drawn in code.
- Name every model explicitly; never rely on a tool's default model.
- No Python. Node and ffmpeg only, unless Milan decides otherwise.

## Decisions already made

- Launch formats: Screen demo reel (free), Launch teaser, Feature walkthrough,
  App Store preview. Talking head comes later.
- Product name: reelzy (working name, lower case). Sales site on Netlify,
  payments and licence keys through Dodo Payments under a `reelzy` brand.
- The zoom detector is tried first with ffmpeg and plain code; OpenCV is the
  fallback only if accuracy is short.
- Remotion is an accepted dependency. Buyers at companies of four or more need
  their own Remotion licence; the sales page and README must say so.
