# Claudrift — project map

Claudrift (formerly ccwraper) is a Windows desktop GUI for Claude Code. An Electron main process drives the
Claude Agent SDK (one SDK `query` per chat tab) and edits Claude's config files; a React renderer shows chats,
tool cards, diffs, permissions, and editors for settings, MCP, plugins, skills, hooks, memory and usage.
Feature list and user-facing limits: [README.md](README.md). Original design: [SPEC.md](SPEC.md).

## Stack
- Electron 45 + electron-vite 6 (main / preload / renderer bundles), TypeScript 7, Node 26 in CI.
- Main: `@anthropic-ai/claude-agent-sdk` (pinned exact), `node-pty`, `chokidar`, `zod`, `yaml`, `electron-updater`.
- Renderer: React 19, Tailwind 4, zustand (stores), TanStack Query (config reads), TanStack Virtual,
  radix-ui, motion, sonner (toasts), CodeMirror 6, xterm 6, shiki, react-markdown, lucide-react.
- Tests: vitest 5 (node + jsdom projects), Testing Library. Packaging: electron-builder (NSIS, unsigned).
- All dependency versions are pinned exactly; only main-process runtime deps go in `dependencies`.

## Folder map
```
src/main/index.ts          app entry: window, services, tray, updater, quit guard; wires IPC
src/main/paths.ts          all path logic (claude.exe resolution, asar -> asar.unpacked, userData)
src/main/ipc/              one file per domain (session, config, history, mcp, pty, git, usage, ...); index.ts registers all
src/main/services/         the real work: session-manager, sdk-adapter, config-service, history-service, pty-service, ...
src/preload/index.ts       contextBridge: exposes `window.claudrift` (type ClaudriftApi from shared/ipc.ts)
src/shared/                types + zod schemas used by both sides
  channels.ts              IPC channel names (zod-free: the sandboxed preload bundles it)
  ipc.ts                   IPC payload schemas + the ClaudriftApi type
  events.ts                normalized SessionEvent union (the main -> renderer chat protocol)
src/renderer/main.tsx      renderer entry; app/App.tsx hash router (#/design, #/debug, else shell)
src/renderer/app/shell/    AppShell, LeftRail, TitleBar, StatusBar, SessionList, ContextPanel
src/renderer/app/design/   design-system page (#/design)
src/renderer/features/     one folder per screen/feature (chat, settings, mcp, plugins, hooks, usage, terminal, ...)
  chat/model/              pure chat logic: reducer.ts (SessionEvent -> conversation state), selectors, recap/compact helpers
src/renderer/components/   shared UI: ui/ (Button, Chip, Dialog, Toggle...), editor/ (CodeMirror), charts/
src/renderer/stores/       zustand: chat-store (convs), session-store, workspace-store (tabs/active conv), dirty-registry
src/renderer/lib/          ipc-bridge (event subscription), config-queries (react-query), buses, cn()
src/renderer/styles/       design tokens (CSS custom properties)
tests/                     vitest setup files + fixtures/ (recorded SDK events, configs, history jsonl)
scripts/                   spike (live SDK), cdp-smoke, pkg-smoke, check-main-deps, make-icon
docs/                      phase plans and findings P0..P5 (decisions, live-test notes, known limits)
build/                     app icons;  electron-builder.yml = packaging config
.github/workflows/         ci.yml (typecheck/test/build), release.yml (NSIS + GitHub release)
vendor/ponytail/           vendored plugin bundled into the app (see VENDORED.md)
.design-sync/, ds-bundle/  design-system export tooling (see .design-sync/NOTES.md); not app code
.ux/                       ad-hoc UI screenshot scripts
```

## Data flow
1. Renderer calls `window.claudrift.<domain>.<method>()` → preload `ipcRenderer.invoke(channel)` →
   `src/main/ipc/<domain>.ts` validates with zod schemas from `shared/ipc.ts` → calls a service.
2. Chat: `session:start` → `SessionManager` creates a session via `sdk-adapter.ts`, which runs SDK `query()`
   and maps every SDK message to a `SessionEvent`. Events go to the renderer on `session:event {localId, event}`.
3. Renderer: `lib/ipc-bridge.ts` subscribes → `chat-store` → `features/chat/model/reducer.ts` folds events into
   conversation state → `ChatView`/`MessageList`/`ToolCard` render it. Edit/Write diffs are computed in the renderer.
4. Permissions: SDK `canUseTool` is held open as a Promise in main until `session:permissionReply` arrives
   from `PermissionDialog`.
5. Config: `config-service` reads/writes `~/.claude/settings.json`, project `.claude/*`, `.mcp.json`, skills,
   commands, agents, CLAUDE.md (map in SPEC.md §7). `config-watcher` (chokidar) pushes `fs:changed` so the UI refetches.
6. History: `history-service` reads `~/.claude/projects/<encoded-cwd>/*.jsonl` for the session list and resume.
7. Other main→renderer pushes: `pty:data`, limits/caveman/remote/schedule/update state (see preload `subscribe`).

## Commands
```
npm install
npm run dev                         # electron-vite dev with HMR
npm run typecheck                   # tsc on tsconfig.node.json + tsconfig.web.json
npm test                            # vitest run (both projects)
npx vitest run path/to/file.test.ts # single test file
npm run build                       # electron-vite build -> out/
npx tsx scripts/check-main-deps.ts  # after build: main bundle only requires declared deps/builtins
npm run smoke                       # CDP smoke of the built app (no messages sent)
npm run dist:dir                    # unpacked app: dist/win-unpacked/Claudrift.exe
npm run dist:win                    # NSIS installer (never run it on your dev machine)
npm run spike                       # live SDK check, SPENDS API budget
```
- There is no linter or formatter configured; `npm run typecheck` + `npm test` are the gates (CI runs both,
  plus build and check-main-deps). Run them before calling work done.
- If `node_modules/electron/dist` is missing: `node node_modules/electron/install.js`.
- Releases: `npm version <bump>` + `git push --follow-tags`, or the manual Release workflow (details in README).

## Conventions
- Tests are colocated: `foo.ts` → `foo.test.ts`. `src/main` and `src/shared` tests run in node; `src/renderer`
  tests run in jsdom. Phase-specific tests use suffixes like `.p4.test.ts`. Use `tests/fixtures/` for recorded events.
- Aliases: `@shared/*` → `src/shared`, `@/*` → `src/renderer` (renderer only).
- New IPC: add the channel to `shared/channels.ts`, schema + API type to `shared/ipc.ts`, handler in
  `src/main/ipc/<domain>.ts` (register in `ipc/index.ts`), expose in `src/preload/index.ts`.
- New SDK message handling goes in `sdk-adapter.ts`; renderer only ever sees `SessionEvent`. Other services
  that need the SDK use a lazy `await import('@anthropic-ai/claude-agent-sdk')` (assistant/schedule tools,
  sdk-history, sdk-settings, session-summary, usage-probe). SDK types must not reach `shared/` or the renderer.
- Services take their dependencies as constructor/`deps` objects so tests can inject fakes (`queryImpl`, fs, clock).
- Config writes: atomic temp+rename (`atomic-write.ts`), keep unknown keys, back up to `<userData>/backups/`
  (last 5). Deletes go to `<userData>/trash`, never hard-delete.
- UI: dark-only. Use CSS tokens (`--bg-0..3`, `--text-*`, `--accent-*`, `--ok/warn/danger`) and the
  `components/ui` primitives; see [.design-sync/conventions.md](.design-sync/conventions.md). Dense: 13px base.
- Windows first: keep path/shell logic in `paths.ts` and `shells.ts`.

## Gotchas
- `shared/channels.ts` must stay zod-free (bundled into the sandboxed preload).
- Renderer has no Node access (`contextIsolation`, no `nodeIntegration`); everything goes through preload.
- Packaged builds: `node-pty` and the SDK's `claude.exe` are `asarUnpack`ed; `paths.ts` rewrites `app.asar`
  to `app.asar.unpacked`. Adding a native/runtime dep means updating `dependencies` and possibly `asarUnpack`.
- A user-installed global `claude` CLI is preferred over the bundled one (`claude-cli-service.ts`).
- Sessions load user/project/local settings explicitly (`settingSources`); a fresh session costs ~$0.08–0.13.
- Live testing: use a scratch `CLAUDE_CONFIG_DIR` and `--user-data-dir` (README "Sandboxed runs"). Do not
  redirect `USERPROFILE`/`HOME` for Electron (it crashes). Never start a chat in a sandbox with a saved hook.
- Drive the running app over CDP with `--remote-debugging-port=9222` (see docs/P1-FINDINGS.md).
- `~/.claude.json` may be written concurrently by the CLI; prefer `claude mcp ...` for MCP mutations.
- Dev userData is `%APPDATA%\Claudrift-dev`; env vars are `CLAUDRIFT_*` (old `CCWRAP_*`/ccwraper names are migrated).
- Auto-update only works if the GitHub repo/releases are public; dev and unpacked builds never update.

## Deeper docs
- [README.md](README.md) — features, dev notes, sandboxed runs, packaging, auto-resume, CI/releases
- [SPEC.md](SPEC.md) — architecture, event model, IPC contract, config file map, design system
- [docs/](docs/) — P0–P5 plans and findings (live SDK behavior, known limitations: P5-FINDINGS.md)
- [tests/fixtures/README.md](tests/fixtures/README.md) — test fixtures
- [.design-sync/NOTES.md](.design-sync/NOTES.md) — design-system export tooling
