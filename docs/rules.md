# Rules for every coding task

These apply to all code in this repo. A hand-in that breaks one is rejected.

## Licences

1. Write your own code. Do not copy code from the web or from other repos
   unless the task brief names the repo and file.
2. Third-party code that the brief allows must be MIT, Apache-2.0 or BSD. Add
   each use to `THIRD_PARTY_NOTICES.md` with repo URL, licence and what was taken.
3. Never copy from Remotion's own repo, its templates (for example
   `template-tiktok`, `helloworld`) or `remotion-dev/skills`. Do not run
   `npx create-video` and commit its output. Remotion is an npm dependency only.
4. Never add a package that ships an ffmpeg binary (`ffmpeg-static`,
   `@ffmpeg-installer/*`, `ffprobe-static`). ffmpeg and ffprobe are found on PATH.
5. No GPL or AGPL dependencies. Check a package's licence before adding it.
6. No fonts, music, sounds, images or device artwork from the web. Draw shapes
   in code. Real assets are added by the reviewer.
7. No device frame may imitate a real phone model.

## Code

1. TypeScript, strict mode. Node 20 or later. No Python.
2. Keep dependencies few. Say why each one is needed in the hand-in.
3. In Remotion code, all motion comes from the current frame through
   `interpolate` and `spring`. No CSS transitions, no CSS animations, no
   Tailwind animation classes. Clamp every interpolation.
4. Convert seconds to frames with the composition's fps. Never hard-code a
   frame count that stands for a time.
5. Errors a user can cause (bad file, missing tool) end with a clear
   one-line message and a non-zero exit code. No stack trace for those.
6. Every module that holds logic has unit tests.

## Scope

1. Touch only the folder named in the brief.
2. Do not run `git commit`, `git add` or any other git command that changes
   the repo. The reviewer commits.
3. Do the task in the brief and nothing more. Put ideas in the hand-in notes.
4. If the network blocks a download, say so in the hand-in. Do not work
   around it with mirrors or alternative hosts.

## Hand-in format

End with a report that has exactly these parts:

1. **Files**: each file created or changed, one line on what it holds.
2. **Proof**: each command you ran to check the work and the last lines of
   its output. State plainly which "done when" checks pass and which do not.
3. **Dependencies**: each package added, its licence, and why.
4. **Deviations**: anything done differently from the brief, and why.
5. **Not verified**: what you could not test here and how to test it on a Mac.
6. **Questions**: anything the reviewer must decide.
