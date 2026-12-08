<p align="center"><img src="docs/assets/logo-wordmark.svg" alt="Claudrift" width="360" /></p>

Claudrift is a desktop GUI for Claude Code, built on the Claude Agent SDK (Electron, TypeScript, React). Windows is the supported platform. See [SPEC.md](SPEC.md) for the original plan. Claudrift is an unofficial project, not affiliated with or endorsed by Anthropic.

## Features

- Sessions in tabs, with resumable history and a command palette.
- Tool cards for tool calls, with diffs for edits.
- Subagent (Task) activity view and a task panel.
- Image attachments and `@file` mentions in the composer.
- File rewind: restore files changed by the edit tools to an earlier turn.
- Slash commands, permission modes and a model menu.
- Plugins and MCP server management, including Chrome presets.
- Settings, memory, skills, commands, agents and hooks editors.
- Usage page with 5-hour and 7-day limit bars in the status bar, and optional auto-resume after a limit.
- Ultra token-saver mode (status bar switch).
- Remote control toggle that runs `claude remote-control`.
- Extra folders: add more directories to a session's working set.
- Git status view, embedded terminal, update banner for installed builds.
- Settings panel "Claude Code & SDK": active CLI path, version and source, latest npm versions, and an Update button for a user-installed CLI.

## Install

Download the latest `Claudrift-Setup-<version>.exe` from the GitHub Releases page of akirasane/claudrift and run it. The installer is unsigned, so Windows SmartScreen warns on first run. It is a one-click install for all users: it asks for admin rights, installs to Program Files and replaces an older per-user install. The app itself runs as the normal user. It bundles the `claude` CLI from the Agent SDK; a `claude` already installed on your PC is used when present.

## Develop

```
npm install
npm run dev          # electron-vite dev (HMR)
npm run typecheck
npm test             # vitest run
npm run build        # electron-vite build
npm run dist:dir     # unpacked app in distwin-unpacked
npm run dist:win     # NSIS installer
npm run smoke        # CDP smoke of the built app
npm run icon         # regenerate build/icon.png, icon.ico and docs/assets from build/icon.svg
```

## Known limitations

Details are in [docs/P5-FINDINGS.md](docs/P5-FINDINGS.md).

- File rewind restores only files changed by the edit tools. Shell side effects are not undone and the conversation is not rewound.
- Extra folders apply to sessions started after they are added; a live session is not changed.
- Resumed history does not show images from old turns.
- Remote control sessions are separate sessions driven from claude.ai/code or the phone app, and the folder must be trusted by Claude Code; the app offers to grant that (after confirmation) by writing `hasTrustDialogAccepted` for the folder to `~/.claude.json`. The "on" detection is unverified against a live run.
- Auto-resume works only while Claudrift is running.
- The bundled CLI and the pinned Agent SDK update only with a new Claudrift release. Install `@anthropic-ai/claude-code` globally and the app prefers it, and can update it. Running chats keep the old CLI until restarted. Latest versions come from the npm registry and show "unknown" when offline.
- In-app updates need the GitHub repo and its releases to be publicly readable.

## Renamed from ccwraper

The app was called ccwraper before. On first start, Claudrift moves `%APPDATA%ccwraper` (dev: `ccwraper-dev`) to `%APPDATA%Claudrift` (dev: `Claudrift-dev`) and copies old `ccwrap.*` browser-storage keys (tabs, last folder, preferences) to `claudrift.*`. If the move fails, the old folder keeps being used. Nothing is deleted. The installer appId changed to `com.claudrift.app`, so an existing ccwraper install will not upgrade in place: install Claudrift, then uninstall ccwraper (your data is not removed). The environment variables are now `CLAUDRIFT_*` instead of `CCWRAP_*`.

## License

[MIT](LICENSE) for Claudrift's own code. The bundled `claude` CLI and Agent SDK belong to Anthropic and are covered by [Anthropic's terms](https://code.claude.com/docs/en/legal-and-compliance), not by this license. `vendor/` keeps its own licenses.

# Developer notes

## Run

```
node node_modules/electron/install.js   # only if node_modules/electron/dist is missing
npm run build && npx electron .         # run the built app
npm run spike                           # headless live SDK check, spends API budget (see docs/P0-FINDINGS.md)
```

- `#/design` renders the design system page, `#/debug` the raw event log.
- Add `--remote-debugging-port=9222` to `electron .` to drive the app over CDP (see `docs/P1-FINDINGS.md`).
- Sessions load the user, project and local Claude settings; a fresh session costs about $0.08 to $0.13 in cache creation.

## Sandboxed runs (P2)

- Launch with a scratch config so editors can write safely: `CLAUDE_CONFIG_DIR=D:\claude-tmp\p2-cfg npx electron . --user-data-dir=D:\claude-tmp\p2-ud --remote-debugging-port=9333`. Do not redirect `USERPROFILE` / `HOME` for the Electron process itself (it crashes); a sandboxed config has no login, so live chat needs the real config.
- `scripts/cdp-smoke.ts` / `scripts/cdp-client.ts` launch the built app, visit Settings / MCP / Memory, open the terminal and save PNGs to `D:\claude-tmp\p2-shots` (`CLAUDRIFT_SMOKE_*` env vars override paths, see the file header). They never send messages or save anything.
- Config backups are written under `<userData>/backups/` (last 5 per file).

## Live checks (P3)

- Sandbox for the skills / commands / agents / hooks editors: `CLAUDE_CONFIG_DIR=D:\claude-tmp\p3-cfg npx electron . --user-data-dir=D:\claude-tmp\p3-ud --remote-debugging-port=9444`. Deleted items go to `<userData>\trash` (the delete dialog shows the path). Never start a chat in a sandbox that has a saved hook; hooks are real code (Claudrift itself never runs them).
- `npm run smoke` also visits Skills, Commands, Agents, Hooks (scopes and Effective view) and the lazy JSON editor. `CLAUDRIFT_SMOKE_LIVE=1 npm run smoke` adds one cheap haiku subagent turn (needs the login in the real config, costs about $0.02). Findings: `docs/P3-FINDINGS.md`.

## Packaging (P4)

- `npm run dist:dir` builds the unpacked app to `dist\win-unpacked\Claudrift.exe`; `npm run dist:win` also builds the NSIS installer `dist\Claudrift-Setup-<version>.exe` (one-click, per-machine, needs admin; user data survives an uninstall). Both pass `--publish never`; `dist\` is git-ignored. Config: `electron-builder.yml`.
- The installer is unsigned (SmartScreen will warn); see Updates for in-app updating. Never run the installer on a dev machine you care about; test the unpacked build instead.
- `node-pty` and the SDK's `claude.exe` are `asarUnpack`ed; `paths.ts` maps `app.asar` to `app.asar.unpacked` so the bundled CLI always spawns from disk. `npm run icon` regenerates `build\icon.png` (runs under Electron).
- `npx tsx scripts/check-main-deps.ts` (after `npm run build`) asserts the main bundle only requires declared dependencies or Node builtins.
- `npx tsx scripts/pkg-smoke.ts` launches the unpacked app (sandbox `CLAUDE_CONFIG_DIR`, `--user-data-dir` under `D:\claude-tmp`) and checks fonts and CSP from `file://`, `app.info`, pwsh and Git Bash with `OpenConsole.exe` running from `app.asar.unpacked`, no DevTools or reload shortcuts, and single instance. `CLAUDRIFT_PKG_LIVE=1` instead runs one haiku turn against the real config to prove the bundled `claude.exe` spawns from `app.asar.unpacked` (about $0.01).

## Auto-resume (P4)

- When a plan limit (for example the 5-hour limit) stops a session, the tab shows a countdown and, if "Auto-resume after usage limit" is on in Preferences (off by default), sends the continuation message once the limit resets (plus a 15 s margin). **Auto-resume only works while Claudrift is running**: closing the app, or a sleeping or powered-off machine, cancels nothing but sends nothing either. A pause that was pending when the app was closed is restored on the next start and resumes at once if its reset time has passed. It never approves permission requests, and at most 3 automatic resumes per session per hour are sent. The app keeps the PC awake while a pause is pending.
- `npm run smoke` also covers Usage, Git, Preferences, the command palette and opening and closing a tab. `CLAUDRIFT_SMOKE_EXE=dist\win-unpacked\Claudrift.exe npm run smoke` runs the same checks against the packaged app.

## Updates

- Installed builds check GitHub releases for a newer version about 10 s after start and every 6 h (Preferences, Updates: "Check for updates automatically", on by default; "Check for updates" always works). A new version downloads in the background; a banner under the title bar then offers "Restart to update" (running sessions still trigger the usual quit confirmation), and it installs on quit otherwise. Because the app lives in Program Files, installing an update shows a Windows admin (UAC) prompt. Dev and unpacked builds never update.
- Updating works only when the GitHub repo and its releases are **publicly readable** (they are). If a check fails, Preferences shows the error; this never blocks the app.
- The installer is **unsigned**, so Windows SmartScreen may warn on the first install; the updater does not verify a publisher signature.

## CI and releases (GitHub Actions)

- **CI** (`.github/workflows/ci.yml`): every push to `main` and every pull request runs typecheck, tests, build and the main-bundle dependency check on `windows-latest` (Node 26). Pushes to `main` also build the unpacked app (`npm run dist:dir`) to catch packaging breakage. Nothing is published by CI.
- **Release** (`.github/workflows/release.yml`) builds the NSIS installer and publishes a GitHub release with `Claudrift-Setup-<version>.exe` and a `.sha256` file, using generated release notes. A version with a `-` (for example `1.0.0-rc.1`) is published as a pre-release. It refuses to overwrite an existing release and re-runs typecheck, tests and the dependency check first. Two ways to start it:
  1. **Tag push:** `npm version minor` (or `patch`, `major`, `1.0.0`), then `git push --follow-tags`. The tag must equal `v<package.json version>`.
  2. **Manual:** Actions, Release, Run workflow, from `main`, choose a bump. The workflow bumps `package.json`, commits `chore(release): x.y.z`, tags, pushes, then builds and publishes. If the build fails after the push, delete the tag (`git push origin :refs/tags/vX.Y.Z`) and fix forward; the version commit stays.
- The installer is **unsigned**, so Windows SmartScreen warns on first run. It bundles Anthropic's `claude.exe` from the Agent SDK (about 300 MB): check the SDK's license terms before making the repository or its releases public.
- Releases also carry `latest.yml` and the installer `.blockmap`, which the in-app updater reads (see Updates).
