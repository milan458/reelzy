# Open items found in review

- video/src/defaults.ts points default plans at a recording path in the build workspace. Before release, defaults must use a sample that ships with the kit, or the templates must show a clear message when a source file is missing.
- No render has been run yet: the build workspace cannot download the browser Remotion needs. First render check is due on a Mac (`npm run still -- demo-reel out/still.png --frame=60` in `video/`).
- Real whisper.cpp transcription is untested; the flags and JSON field names in tools/ingest/src/transcript.ts need one run on a Mac with a clip that has speech.
- Windows is untested for both packages.
