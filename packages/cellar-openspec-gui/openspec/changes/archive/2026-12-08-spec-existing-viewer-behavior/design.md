# Design

## Context

See proposal.md (Why). The behavior lives in three places:

- `mods/openspec-viewer/parse.js` holds pure helpers with no Herdr imports. `test/parse.test.mjs` already runs them in plain Node, using `node:assert` and no test framework.
- `mods/openspec-viewer/link.js` imports `herdr`, so it can't run outside Herdr. Choosing which file a change opens to happens in `main.js`, which is also Herdr-only.
- `mods/openspec-viewer/mod.json` declares two `link_handlers` regexes. Herdr matches them against the clicked path before calling the handler. The second regex starts with an inline `(?i)` flag, which JavaScript regexes don't accept as written.

## Goals / Non-Goals

**Goals:**
- Back every `openspec-parsing` and `openspec-path-scope` scenario with an automated check that runs in plain Node.
- Check every `link-opening` scenario by hand in Herdr, since it can't run elsewhere.

**Non-Goals:**
- Changing any mod code, including the gaps listed below.
- Adding a test runner, a `package.json` or a mock of Herdr.

## Decisions

**Specs describe the code as it is.** Where the code has a gap, the spec leaves that case out instead of describing the bug as required behavior or describing a fix that doesn't exist yet. Each gap is listed under Risks so a later change can choose the intended behavior. The alternative was to write the intended behavior now and fix it in this change, but that would mix a behavior change into a change meant only to record behavior.

**Parsing tests extend `test/parse.test.mjs`.** It already covers part of `openspec-parsing`, so the missing scenarios go in the same file, in the same plain `assert` style.

**Path-scope tests read `mod.json` itself.** A new `test/link-patterns.test.mjs` loads the `link_handlers` patterns from the manifest, turns a leading `(?i)` into the JavaScript `i` flag, and checks each path from the spec scenarios. Reading the manifest keeps the test tied to the patterns Herdr actually uses. Copying the regexes into the test would let the two drift apart. The README's Develop section will list the new command.

**Link opening is checked by hand.** Mocking `herdr` would only test the mock. tasks.md lists the clicks to make in Herdr, one per `link-opening` scenario.

## Risks / Trade-offs

These are gaps found while writing the specs. The specs leave them out on purpose:

- **The archive folder opens as if it were a change.** The change-folder pattern matches `openspec/changes/archive` itself, but change detection rightly says it isn't a change. The viewer then tries to read the folder as a file and shows "Can't read". → Follow-up change: stop matching the archive folder, or open the change picker for it.
- **Task progress can differ from `openspec status`.** OpenSpec counts any box holding only `x` as done, including `- [ x]`, and counts `- [~]`, `- [-]` and `- []` as unfinished. The viewer ignores all four forms. So the viewer's "n/m tasks" can disagree with the CLI. → Follow-up change: match the CLI's checkbox rules.
- **Letter case is inconsistent.** The Markdown pattern ignores case for the whole path, so `/r/OpenSpec/changes/x/a.md` is handled. Change detection is case-sensitive, so that file opens on its own instead of within its change. → Low impact. Decide in the same follow-up as the archive folder.
- **A stale comment.** The header comment in `link.js` still says Cmd-click opens any Markdown file. → Fix it together with the first follow-up that touches `link.js`, to keep this change free of code edits.
- [Manual checks can be skipped] → tasks.md gives each `link-opening` check its own task, so a skipped check shows as unfinished.
