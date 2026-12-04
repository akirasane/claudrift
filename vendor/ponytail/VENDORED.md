# Ponytail (vendored)

Source: https://github.com/dietrichgebert/ponytail at `ebd8654c2c627f721eb8f9c0d1bd4090a29f9e10` (plugin 5.3.3), MIT (see LICENSE).

Claudrift loads this folder into its own sessions through the Agent SDK's local-plugin option. It does not
install anything into the user's Claude config.

Kept: `skills/`, the session hooks in `hooks/` and the LICENSE. Dropped: the band (task board, CSV ledger,
webhook), the statusline scripts and the ports to other agents.

Changed:
- `.claude-plugin/plugin.json`: only the session hooks; no band hooks or band settings.
- `hooks/ponytail-activate.js`: the statusline setup step is skipped when `CLAUDRIFT_PONYTAIL` is set.

To update, copy the same files from a newer commit, then apply the two changes again.
