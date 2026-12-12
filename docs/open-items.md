# Open items found in review

## Source media cannot be opened by path (blocks Task 8)

Plans and brands hold absolute file paths (`sources.*.path`, `brand.icon`,
`brand.logo`), but Remotion renders inside a browser, which cannot open
`/Users/.../rec.mp4`. Before the demo reel template can show a recording, the
render step must make each file reachable, for example by linking or copying
it into `video/public/` and loading it with `staticFile()`, or by passing a
local URL. Decide this in the Task 8 brief. Parts built in Task 7 take a
ready-to-use `src` URL, never a file path.

## Defaults point at a test recording

`video/src/defaults.ts` points the default plans at
`/home/claude/video-kit/testdata/rec-01-iphone-web.mp4`. Nothing loads that
file yet (the placeholder draws labels only). Before release, defaults must use
a sample that ships with the kit, or the templates must show a clear message
when a source file is missing. Settle together with the item above.

## Checks still due on a Mac

- Real whisper.cpp transcription. Checked on 12 Dec 2026 in the cloud
  workspace against whisper.cpp built from source (commit c331e9c, 11 Dec
  2026): every flag the wrapper passes (`-m -f -l -ml -oj -of -np`) exists, and
  the JSON keys it reads (`transcription[].offsets.from/to` in milliseconds,
  `result.language`) match what `whisper-cli` writes. Not yet run on speech: the
  model host (huggingface.co) is blocked in the cloud workspace. One run on a
  clip with speech is still due.
- macOS version (Remotion lists macOS 15 or later) and a render there.
- Windows is untested for both packages.

## Motion to judge by eye

- The `enter` curve is very front-loaded. Measured on 12 Dec 2026: a 24-frame
  zoom in covers 24% of its move on the first frame and 43% by the second; an
  18-frame zoom out covers 31% on its first frame (a 2.5x zoom drops to about
  1.9x in one frame). Judge on real stills whether zooms feel abrupt; the
  numbers live in `video/src/motion.ts`.

## Resolved

- First render (12 Dec 2026, cloud workspace with Chromium headless shell
  passed as `--browser-executable`): `demo-reel` frame 60 renders at
  1080 x 1920 with the brand background and the label "s1 / HOOK / ...". The
  other compositions render at 1080 x 1920 (`launch-teaser`), 1920 x 1080
  (`walkthrough`) and 886 x 1920 (`store-preview`).
- `ZoomPan.tsx` rendered over a labelled grid with a corner zoom at 3.5x, a
  pan to a second zoom 1 s later, and a zoom out. Each zoom lands on its rect,
  a zoom at the frame edge is clamped so no empty space shows, and the pan
  moves in a straight line with the zoom held.
- Footage reader end-to-end test passes on a synthetic HEVC stand-in for
  `testdata/rec-01-iphone-web.mp4` (1206 x 2622, 16.34 s, with audio). Real
  recordings from Milan are still needed for Task 5.
