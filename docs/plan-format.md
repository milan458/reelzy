# Plan and brand file format (v1)

Every video is rendered from two JSON files:

- `plan.json`: what this one video contains. Claude writes it.
- `brand.json`: how the user's brand looks. Written once by `/brand-setup`.

The template holds all motion. The plan holds content decisions only: which
parts of the recording to keep, where to zoom, what the words say. A plan never
contains easing, colours, font sizes or frame numbers.

The format is independent of the rendering engine. Nothing in it names Remotion.

## Conventions

- All times are **seconds** as decimals. The template converts to frames.
- Times inside a scene (`start`, `end`, `zooms[].at`) are **source time**: the
  position in the original recording. Retrimming a scene therefore never
  detaches a zoom from the moment it belongs to.
- Rectangles are **normalised** to the source frame: `x`, `y`, `w`, `h` are
  each 0 to 1, with the origin at the top left.
- File paths are absolute.
- Unknown keys are an error. A typo must fail validation, not be ignored.

## plan.json

| Key | Type | Required | Rule |
| --- | --- | --- | --- |
| `version` | number | yes | Must be `1` |
| `format` | string | yes | `demo-reel`, `launch-teaser`, `walkthrough` or `store-preview` |
| `output` | object | yes | See Output |
| `sources` | object | yes | Map of source id to Source; at least one |
| `hook` | object | for `demo-reel` | See Hook |
| `scenes` | array | yes | 1 to 12 Scene objects, in playing order |
| `captions` | object | yes | See Captions |
| `audio` | object | yes | See Audio |
| `endCard` | object | no | See End card; omitted for `store-preview` |
| `credit` | boolean | no | Default `true`. Shows the "edited with" line on the end card |

### Output

| Key | Type | Rule |
| --- | --- | --- |
| `aspect` | string | `9:16`, `16:9` or `1:1`. `demo-reel` allows `9:16` only in v1 |
| `fps` | number | `30` only in v1 |
| `maxSeconds` | number | Upper limit for the finished video, 5 to 90 |

Pixel sizes come from the aspect: 1080 x 1920, 1920 x 1080, 1080 x 1080.
`store-preview` uses Apple's accepted sizes instead: 886 x 1920 for `9:16` and
1920 x 886 for `16:9`. It does not allow `1:1`.

### Source

| Key | Type | Rule |
| --- | --- | --- |
| `path` | string | Absolute path to the file |
| `kind` | string | `screen`, `camera` or `image` |
| `width`, `height` | number | Pixels, after rotation is applied |
| `duration` | number | Seconds; `0` for an image |
| `hasAudio` | boolean | From the footage reader |

### Hook

| Key | Type | Rule |
| --- | --- | --- |
| `text` | string | 1 to 48 characters, at most 8 words, no line breaks |
| `holdSeconds` | number | 1.2 to 3. Default 2 |

The hook plays over the start of the first scene. It adds no time of its own.

### Scene

| Key | Type | Required | Rule |
| --- | --- | --- | --- |
| `id` | string | yes | Unique within the plan |
| `source` | string | yes | A key of `sources` |
| `start`, `end` | number | yes | Source seconds; `0 <= start < end <= duration`; a scene lasts at least 0.8 s after speed. For an `image` source, `start` is 0, `end` is the seconds on screen (0.8 to 8) and `speed` must be absent or 1 |
| `beat` | string | yes | `HOOK`, `STEP`, `PAYOFF` or `CTA` |
| `reason` | string | yes | One sentence on why this part was kept. For review; never shown |
| `speed` | number | no | 1 to 3. Default 1. Use above 1 for typing and loading |
| `caption` | object | no | `{ "text": string, "emphasis": string }`. `text` is 1 to 56 characters. `emphasis`, if present, must appear in `text` exactly once |
| `zooms` | array | no | 0 to 3 Zoom objects, ordered by `at` |

### Zoom

| Key | Type | Rule |
| --- | --- | --- |
| `at` | number | Source seconds when the zoom should be fully in; `start <= at <= end` |
| `hold` | number | Seconds to stay in, 0.6 to 6; `at + hold <= end` |
| `rect` | object | `{x, y, w, h}` normalised; `w` and `h` at least 0.08; must lie inside the frame |
| `scale` | number | 1.25 to 3.5. Default 1.8 |

Zooms in one scene must not overlap. Two zooms closer than 1.5 s are joined by
a pan in the template; the plan does not say so.

### Captions

| Key | Type | Rule |
| --- | --- | --- |
| `mode` | string | `step` (one caption per scene, from `scene.caption`), `speech` (word-timed, from a transcript) or `none` |
| `transcript` | string | Required when `mode` is `speech`: absolute path to the footage reader's transcript file |

### Audio

| Key | Type | Rule |
| --- | --- | --- |
| `music` | string or null | Id of a bundled music bed, or `null` |
| `keepSourceAudio` | boolean | Default `false` for `screen` sources |
| `sounds` | boolean | Default `true`. Zoom and caption sound cues, placed by the template |

Levels, ducking and final loudness are fixed in the template.

### End card

| Key | Type | Rule |
| --- | --- | --- |
| `headline` | string | 1 to 40 characters |
| `cta` | string | 1 to 32 characters |
| `seconds` | number | 1.5 to 4. Default 2.5 |

### Whole-plan rules

1. Finished length is the sum over scenes of `(end - start) / speed`, plus the
   end card. It must not exceed `output.maxSeconds`.
2. `demo-reel` needs a `hook`, at least 2 scenes, and finished length of 8 s or more.
3. Scene ids are unique. Every `scene.source` exists in `sources`.
4. When `captions.mode` is `step`, at least one scene has a caption.
5. `store-preview` has finished length from 15 to 30 s, no `endCard`, no zoom
   with `scale` above 1.5.
6. A plan is rendered only by the template named in its `format`. Rendering a
   plan with another template fails with a message naming both.
7. `demo-reel`: no zoom in the first scene starts zooming in while the hook is
   on screen. In output seconds, `(at - start) / speed` minus the template's
   zoom-in time (0.8 s) must be at least `hook.holdSeconds`. The hook is an
   establishing shot: the phone stays unzoomed under it. (Added 13 Dec 2026
   after the first real render, where a zoom pushed the phone under the hook.)

Each failed rule reports the path to the bad value and the rule in plain
words, for example: `scenes[2].zooms[0].at: 14.2 is after the scene ends (12.5)`.

## brand.json

| Key | Type | Required | Rule |
| --- | --- | --- | --- |
| `version` | number | yes | Must be `1` |
| `name` | string | yes | App or product name, 1 to 30 characters |
| `tagline` | string | no | Up to 60 characters |
| `icon` | string | no | Absolute path to a square PNG, 512 px or larger |
| `logo` | string | no | Absolute path to a PNG or SVG |
| `colors.background` | string | yes | Hex colour, `#RRGGBB` |
| `colors.text` | string | yes | Hex colour |
| `colors.accent` | string | yes | Hex colour. The one accent; templates never use a second |
| `colors.surface` | string | no | Hex colour for caption pills and cards. Derived from background when absent |
| `fonts.display` | string | yes | A name from the font list |
| `fonts.body` | string | yes | A name from the font list |
| `storeUrl` | string | no | https URL |
| `handle` | string | no | Social handle, starts with `@` |

Text on `colors.background` must reach a contrast ratio of 4.5 to 1 with
`colors.text`. Validation fails with both colours named when it does not.

### Font list (v1)

`Inter`, `Inter Tight`, `Manrope`, `DM Sans`, `Space Grotesk`, `Sora`,
`Bebas Neue`, `Instrument Serif`.

Fonts are loaded from Google Fonts on the user's machine at render time. No
font files ship in the pack. A name outside the list fails validation and the
message lists the allowed names.
