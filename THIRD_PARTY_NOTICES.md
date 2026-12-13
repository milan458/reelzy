# Third-party notices

This file lists every outside work that code or data in this repo draws on.
The reviewer adds an entry before the work that uses it is merged.

## OpenScreen

- Repository: https://github.com/siddharthvaddem/openscreen (continued at
  https://github.com/getopenscreen/openscreen)
- Licence: MIT
- What is used: the zoom easing curve values (0.16, 1, 0.3, 1) and
  (0.1, 0, 0.2, 1), and the idea of joining two nearby zooms with a pan instead
  of zooming out between them. No source code is copied; the camera code in
  `video/src/camera/` is written for this kit.

## Runtime dependencies installed from npm (not included in this repo)

- Remotion and `@remotion/*` packages: Remotion License
  (https://github.com/remotion-dev/remotion/blob/main/LICENSE.md). Free for
  individuals and for companies of up to three people; larger companies need a
  company licence from Remotion. This kit is built with Remotion.
- React, React DOM: MIT
- Zod: MIT
- `@remotion/google-fonts` 4.0.549: MIT. Loads the eight brand fonts from Google
  Fonts at render time (`video/src/parts/fonts.ts`).
- `@remotion/layout-utils` 4.0.549: MIT. `measureText`, used to measure text for
  line fitting (`video/src/parts/measure.ts`).

## Site dev dependencies (site/, installed from npm, not shipped to buyers)

- `typescript` (Apache-2.0), `vitest` (MIT), `tsx` (MIT), `@types/node` (MIT),
  `@netlify/functions` (MIT, types only). No runtime dependencies. Fonts Inter
  and Inter Tight (SIL OFL) are loaded from Google Fonts by the landing page.

## Assets made for this kit

- `video/public/sounds/whoosh.wav`, `video/public/sounds/pop.wav`: synthesised
  with ffmpeg for reelzy, CC0. How they were made: `docs/assets.md`.
