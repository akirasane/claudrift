## 2026-12-07 — live edit side panel + collapse thinking/tool lines

- [x] Collapse thinking-only messages between tool calls into the tool group (one line per turn): `tool-groups.ts`, `ToolGroup.tsx`
- [x] Slide-in right panel with the live diff while Edit/Write/MultiEdit runs: `activity/LiveEditPanel.tsx`, mounted in `ChatView`
- [x] Test for the grouping change
- [x] Typecheck clean; renderer tests pass. 5 main-process tests fail (test-isolation, caveman-service, trash dir) in files I did not touch; not checked against a clean tree
- [ ] Not eyeballed in the running app (open: slide-in panel placement, group look)

## 2026-12-07 — stream Edit/Write input into the live panel
- [x] Event `tool_input_delta` (shared/events.ts); adapter batches Edit/Write `input_json_delta` to ~6 events/s, main thread only
- [x] Renderer: `activity/live-edit.ts` store + lenient partial-JSON reader; bridge feeds it, bypassing chat-store; panel builds a running tool from it
- [x] Tests: adapter batching, partial JSON reader. Typecheck + renderer/main-services tests pass
- [ ] Not run against the real SDK or eyeballed; MultiEdit not streamed (appears when complete)

## 2026-12-07 — docked live-edit panel with history
- [x] Panel is a flex column beside the chat (pushes it, width transition) instead of an overlay; `ChatView` layout split into chat column + panel
- [x] Auto-opens on a running edit, lingers 5s after it ends, then collapses; hand-opened/picked edits stay pinned until closed
- [x] History button (list of last 30 edits, click to view diff) + "Edits (n)" tab to reopen; test added
- [ ] Not committed/pushed; not eyeballed in the running app (width animation reflows the virtualized list)

## 2026-12-07 — one-click admin installer + kinetic welcome screen
- [x] `electron-builder.yml`: oneClick, perMachine (installer elevates; app stays asInvoker)
- [x] `features/onboarding/Welcome.tsx` shown once, mounted in `App`; test
- [x] README and smoke scripts updated
- [x] Typecheck clean, 799 renderer tests pass, installer builds (`dist/Claudrift-Setup-0.39.0.exe`, `isAdminRightsRequired: true`)
- [x] Welcome screen checked in the unpackaged app (screenshot, button closes it)
- [ ] Open: installer not run (test on a spare PC or VM, including upgrade from a per-user install); not committed

## 2026-12-07 — composer toolbar overflows when the edit panel narrows the chat
- [x] `Composer.tsx` bottom row wraps; key hint + Send/Stop stay together on the right
- [x] Typecheck, chat tests; nothing sticks out at 760/650/450px box width (idle state, CDP)
- [x] Installer in `dist/` rebuilt with this fix

## 2026-12-07 — test the installer, then commit, push, release
- [x] Sandbox test prepared: `D:\claude-tmp\installer-test\test-installer.wsb` (upgrade, uninstall, fresh install; results in `results\results.txt`)
- [x] Commit and push (4 main-process tests fail locally in untouched files)
- [ ] User: enable Windows Sandbox (admin + reboot), run the test
- [ ] Release after the test passes

## 2026-12-08 — clear the 1.0 blockers
- [x] (agent) Anthropic terms: bundling claude.exe allowed with conditions (unmodified binary, users sign in themselves, Commercial Terms); subscription use and the name "Claudrift" unclear -> user to ask Anthropic
- [x] (agent) Tests green: sandbox guard no longer false-alarms when temp is under home; caveman poll deterministic; service no longer broadcasts after dispose
- [x] `npm audit`: cross-spawn, hono, @hono/node-server updated in the lockfile only; production audit 0 (dev-only electron-builder glob advisories remain)
- [x] README: repo is public now; unofficial-project note
- [x] LICENSE file (MIT, user chose)
- [x] Installer test prepared: released 0.40.0 in `D:\claude-tmp\installer-test\new`; `test-installer.wsb` + `test-update.wsb`
- [ ] User: enable Windows Sandbox, run both .wsb files, check `results\`
- [x] Final gates: typecheck, 1618 tests, build, check-main-deps, smoke
- Not in scope without a go-ahead: commit, push, `1.0.0-rc.1` release

## 2026-12-08 — commit, push, release 1.0.0-rc.1
- [x] Committed and pushed; CI green after fixing a CI-only test assumption
- [x] Push to main auto-releases (`release.yml`): the 0.40.1 run was cancelled after its bump, so tag `v0.40.1` exists with no release
- [ ] Release `v1.0.0-rc.1` (pre-release) via tag push
- [ ] User: run installer test on the rc; ask Anthropic about the name and subscription use
- [ ] Release 1.0.0
