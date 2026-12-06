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
