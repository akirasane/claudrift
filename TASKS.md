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
