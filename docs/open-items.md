# Open items found in review

- video/src/defaults.ts points default plans at a recording path in the build workspace. Before release, defaults must use a sample that ships with the kit, or the templates must show a clear message when a source file is missing.
- No render has been run yet: the build workspace cannot download the browser Remotion needs. First render check is due on a Mac (`npm run still -- demo-reel out/still.png --frame=60` in `video/`).
- Real whisper.cpp transcription is untested; the flags and JSON field names in tools/ingest/src/transcript.ts need one run on a Mac with a clip that has speech.
- Windows is untested for both packages.
- `video/src/camera/ZoomPan.tsx` typechecks but has never been rendered. Check in Studio that a zoom lands on its rect, the view never shows outside the frame, and a pan between two close zooms is smooth.
- The `enter` curve is very front-loaded: a zoom is about 96% of the way in at half its time. Judge on real stills whether zooms feel too abrupt; the numbers live in `video/src/motion.ts`.
