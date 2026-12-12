# Look sheet: Screen demo reel (v0)

One page that fixes how the Screen demo reel looks and moves. The template is
built to this sheet and reviewed against it. Values marked "starting value" are
tuned on the first real stills; everything else is a rule.

Canvas: 1080 x 1920, 30 frames per second, 15 to 30 seconds.

## The shape of the video

| Beat | Time | What the viewer sees |
| --- | --- | --- |
| Hook | 0 to about 2 s | The app already moving in the phone, with the hook line above it |
| Steps | 2.5 to 5 s each | One action per step: a caption says what happens, the camera zooms to where it happens |
| Payoff | 2 to 4 s | The result on screen, zoomed out, one caption |
| End card | 2.5 s | App icon, name, one call to action |

Something changes at least every 2 seconds: a cut, a zoom, or a new caption.
The first frame is never empty or static.

## Layout

Safe box (starting values): x 60 to 960, y 220 to 1500. Reels and Shorts cover
the area outside it with their own buttons and text. All words stay inside the
safe box. The phone may extend below it.

| Element | Position and size |
| --- | --- |
| Background | `colors.background`, with one soft radial tint of `colors.accent` at 14% opacity behind the phone. No second colour |
| Words band | y 240 to 430. Holds the hook, then the step captions. Left edge x 72, right edge x 948 |
| Phone | Centred. Top at y 470, width 590, height follows the recording. Bottom may run past y 1500 |
| End card | Centred in the safe box |

Phone frame: a generic phone drawn for the kit. Body `#0E0E10`, bezel 12 px,
outer corner radius 72, screen corner radius 60, one soft shadow
(0 40px 120px at 45% black). No notch, sensor island, side buttons or any
detail that identifies a real phone model.

## Type

Two families at most: `fonts.display` and `fonts.body`.

| Use | Font | Size | Weight | Rules |
| --- | --- | --- | --- | --- |
| Hook | display | 92 | 800 | At most 2 lines; line height 1.02; tracking -2% |
| Step caption | body | 54 | 600 | At most 2 lines; sits in a pill |
| End card name | display | 76 | 800 | One line |
| End card call to action | body | 40 | 600 | In a pill filled with `colors.accent` |
| Credit line | body | 28 | 500 | 60% opacity |

Caption pill: `colors.surface` at 92% opacity, corner radius 28, padding 18 x 28.
The `emphasis` word is set in `colors.accent`. Nothing else is coloured.

## Motion

Named curves, used everywhere and nowhere else:

| Name | Curve | Used for |
| --- | --- | --- |
| `enter` | cubic-bezier(0.16, 1, 0.3, 1) | Things arriving, zooming in |
| `pan` | cubic-bezier(0.1, 0, 0.2, 1) | Moving between two zooms |
| `exit` | cubic-bezier(0.4, 0, 1, 1) | Things leaving |

Durations in frames (starting values):

| Move | Frames | Detail |
| --- | --- | --- |
| Zoom in | 24 | `enter`; reaches the target at `zoom.at` |
| Zoom out | 18 | `enter`; starts when the hold ends |
| Pan between zooms | 20 | `pan`; used when two zooms are under 1.5 s apart, with no zoom-out between |
| Hook words in | 12 each | `enter`; each word rises 24 px and fades in; 4 frames between words |
| Hook out | 8 | `exit`; fades and rises 16 px |
| Caption in | 10 | `enter`; pill rises 16 px and fades in |
| Caption out | 6 | `exit`; fade only |
| Cut between scenes | 0 | Hard cut. The phone scales 1.015 to 1 over 8 frames after the cut |
| End card | 14 | Icon scales 0.82 to 1 with no bounce; name and button follow, 5 frames apart |

The camera moves the phone and its screen together. Words are a separate layer
and never move with the camera. While zoomed, the phone may leave the canvas;
the caption pill stays readable because of its own background.

Motion blur is applied to the phone layer only, and only during zoom and pan
frames.

## Sound

| Sound | Level | When |
| --- | --- | --- |
| Music bed | 20 dB under full scale | Whole video; fades out over the last 15 frames |
| Whoosh | -12 dB | Starts 4 frames before each zoom in |
| Pop | -16 dB | On each caption's first frame |
| Source audio | muted | Unless the plan sets `keepSourceAudio` |

Finished loudness: -14 LUFS, true peak no higher than -1 dB.

## Never

- Linear easing, or any bounce on text.
- Two things entering on the same frame.
- Gradient text, glows, drop shadows on text.
- A second accent colour.
- A caption that covers the place the camera is zooming to.
- Words outside the safe box.
- Invented interface: the phone shows only the user's real recording.

## Review stills

Every render of this format is checked on four stills:

1. Frame 20: hook words mid-entrance, app visible and moving.
2. The frame where the first zoom is fully in.
3. The first frame after a caption change.
4. The middle frame of the end card.
