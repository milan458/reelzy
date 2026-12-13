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

## Test recordings

Kept in `testdata/` (ignored by git; they show personal names and app IDs, so
they never leave the machine).

| File | App | Notes |
| --- | --- | --- |
| `rec-01-iphone-web.mp4` | none | Synthetic ffmpeg test pattern, 1206 x 2622 HEVC, 16.34 s, tone audio. Stand-in for the integration test only |
| `rec-02-real.mp4` | DayXero | 1206 x 2622 HEVC, 15.17 s, silent audio track, variable frame rate (about 53 fps average). Splash, "One week free" milestone with a counter, Today screen, scroll, Program tab "Prep week" |

Found in `rec-02-real.mp4`, to carry into Task 8 and the planning step:

- A Superwall "Test Mode Active" debug sheet is on screen at about 2 to 3 s,
  showing the bundle ID and alias ID. Planning must trim it out; a render that
  shows it fails review.
- The iPhone status bar and Dynamic Island (with the red recording dot) are
  recorded into the footage. Inside the generic phone frame this still reads as
  a real phone model. **Decided by Milan (13 Dec 2026): crop phone screen
  recordings below the status bar.** Measured on `rec-02-real.mp4`: the island
  ends at about y 152 and app content starts at about y 210 of 2622, so a crop
  of 186 px (iOS's 62 pt top inset at 3x, 7.1% of the height) is the starting
  value. For Task 8: other iPhones use other insets, so check every test
  recording, and decide whether the footage reader measures it. Zoom rects stay
  normalised to the full source frame, so the template must map them into the
  cropped picture.
- Variable frame rate: the template must play footage by timestamp, never by
  counting source frames.

Four more recordings are still needed for Tasks 5 and 8.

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

## Task 7a look choices for Milan to judge

Preview them with `npm run studio` (folder "parts") or as stills of
`part-phone`, `part-hook`, `part-caption` and `part-endcard`. Choices the look
sheet left open, all starting values:

- Hook and caption pill are left-aligned at x 72 and vertically centred in the
  words band.
- Accent tint behind the phone: centre (540, 1100), radius 760 px
  (`BACKDROP_TINT` in `video/src/parts/Backdrop.tsx`).
- End card: icon 220 px with radius 48, gaps 40 and 36, CTA pill padding
  22 x 44. The CTA text takes whichever of the brand's text and background
  colours contrasts more with the accent (dark text on the sample purple).
- With no brand icon, the end card draws an accent square with the name's
  first letter.
- Credit line text is "Edited with reelzy"
  (`CREDIT_TEXT` in `video/src/parts/EndCard.tsx`).
- A font that lacks a weight renders at its nearest real weight (Bebas Neue and
  Instrument Serif at 400), never a browser-faked bold.

## Fonts in a cloud workspace

Chrome there rejects the egress gateway's certificate on fonts.gstatic.com, so
font stills fail with `ERR_CERT_AUTHORITY_INVALID`. A scratch NSS store built
from the workspace CA bundle, with `HOME` pointed at it for the render, works;
nothing in the project changes. Not expected on a Mac.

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

## Task 4 sales site

- No support email yet. The landing page says "Email us for a full refund" and
  some unlock and download errors say "Email us", with no address. Milan to give
  one; it also goes into the Dodo `reelzy` brand's support email.
- The end-to-end purchase is untested: the hosted checkout and `*.netlify.app`
  are blocked in the cloud workspace. After deploy, one Dodo test-card purchase
  must show the key on the unlock page; then download with `PACK_AVAILABLE`
  unset (expect 409) and `true` (expect the placeholder zip, which also proves
  Netlify bundles `private/reelzy-pack.zip`).
- The unlock page shows a key to anyone holding the payment id. Payment ids are
  long and random and only reach the buyer, and Dodo emails the key anyway, so
  this is accepted for the presale. If it matters later: show the key once, or
  also require the checkout session id.
- The download check pages through the product's licence grants (up to 2,000).
  Fine for the presale; needs a better lookup at higher volume.
- Possible polish for Milan to judge: a second buy button under "Founder pack".
- Dodo test-mode ids are in `site/dodo.test.json`. Live mode needs
  `DODO_ENV=live npm run setup-dodo` with the live key, run by Milan.
- Deployed 13 Dec 2026 to Netlify project `reelzy-wg7h`
  (https://reelzy-wg7h.netlify.app; the name `reelzy` was taken). Settings
  set: `DODO_ENV=test`, `DODO_PRODUCT_ID`. Milan sets `DODO_API_KEY` (his Dodo
  test key, marked secret) in the Netlify UI. The Dodo brand URL was updated to
  the real address; `site/scripts/setup-dodo.ts` still names
  `https://reelzy.netlify.app` for new brands, so fix that before running it
  in live mode.
- The Netlify team requires a team login to view every project, so the site is
  private. Good while in test mode; must be made public before the presale.

## Task 8 demo reel template

- Built and reviewed on one recording (DayXero). Render with
  `npm run reel -- <plan> <brand> out/x.mp4` (or `out/x.png --frame=N`). It
  links sources into `video/public/.staged/` for the run, removes them after,
  and sweeps runs older than an hour. A render takes about 50 s for 11.6 s here.
- Motion blur (Task 8c) is built. The phone layer is drawn once per sample
  over a half-frame shutter, with 4 to 24 samples by travel (about 3 px
  apart). It uses "over" compositing at opacity 1/i, so every copy weighs
  the same, and the shadow is drawn once. Frames without camera movement are
  pixel-identical to before. On DayXero it blurs 21 frames and adds about
  11 s to a 54 s render. Known limits, to judge on playback:
  - On a zoom-out the phone's outer edge stays hard at the earliest
    position, and the smear runs inward, because the first copy is opaque.
    On a zoom-in the edge fades outward.
  - On the fastest frame (145, capped at 24 samples, 5.4 px apart), small
    text shows as a fine comb, not a clean smear.
  - The phone's one-pixel anti-aliased outline gets slightly darker where
    copies stack. Not visible in stills.
  - Two rounds were rejected on the way. Round 1 stacked the shadow, which
    darkened a halo around the phone. Round 2 used plus-lighter averaging,
    whose 8-bit alpha rounding turned the screen yellow at high sample
    counts.
  - Untested: `keepSourceAudio: true` across blurred frames (copy 0 carries
    the audio and is never remounted), and Studio preview speed.
- Not rendered yet: `keepSourceAudio: true`, a music bed, macOS, Windows (the
  copy fallback on a real Windows disk).
- Plan rule 7 (no zoom under the hook) came from the first render; the example
  plan and the defaults were moved to satisfy it.
- A caption's entrance starts at opacity 0 on its scene's first frame. Accepted:
  it is the look sheet's caption-in.
- A render running over an hour could have its staged folder swept by a second
  run started meanwhile. Unlikely at current lengths.
- The DayXero recording shows "Good morning, Milan"; use a test account or a
  different display name for anything public.
