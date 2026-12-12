# Brief template

Copy this for each task. Keep it short and exact. The coder sees nothing but
the brief and the files it names.

```
Build Task <number> exactly as briefed. A reviewer will check your hand-in
against the "Done when" list and reject anything outside the brief.

## Read first
- docs/rules.md (binding rules and the hand-in format)
- <each doc and source file the task depends on>

## Context
<Two to four sentences: what the piece is for and where it sits.>

## Task <number>: <name>
Work only inside <folder>.

Build:
1. <file or module>: <what it does, inputs, outputs, exact rules>
2. ...

Tests:
- <each case that must be covered, with expected values where they are known>

## Done when
- <a command and the result it must give>
- <...>
- <what must be reported honestly if it cannot be tested on this machine>

## Not in scope
<What the coder must not build, even if it seems helpful.>
```

## What makes a brief work

- State rules as numbers and formulas, not adjectives.
- Name the outside code that may be used, or say none.
- Every "Done when" line is something the reviewer can re-run.
- Say what is out of scope. Coders add things when the edge is unclear.
- For anything visual, name the still frames to render and what each must show.
