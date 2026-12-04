import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/** Environment the bundled Ponytail hooks read: skip their terminal-statusline setup. */
export const PONYTAIL_ENV = { CLAUDRIFT_PONYTAIL: '1' }

export interface BundledPluginsDeps {
  /** vendor/ponytail in a dev run, <resources>/plugins/ponytail when installed. */
  ponytailDir: string
  /** The Claude config dir; its plugins/installed_plugins.json says whether the user installed Ponytail. */
  configDir: string
  /** Reads the `ponytail` preference at call time. */
  enabled: () => boolean
  /** Test seam: whether `node` runs. Ponytail's hooks are `node -e ...` commands. */
  hasNode?: () => boolean
}

let nodeChecked: boolean | undefined
function nodeOnPath(): boolean {
  nodeChecked ??= spawnSync('node', ['--version'], { timeout: 5000, windowsHide: true, stdio: 'ignore' }).status === 0
  return nodeChecked
}

/** True when the user's own Claude Code already has a Ponytail plugin, which the session loads anyway. */
export function userHasPonytail(configDir: string): boolean {
  try {
    const raw = JSON.parse(readFileSync(join(configDir, 'plugins', 'installed_plugins.json'), 'utf8')) as {
      plugins?: Record<string, unknown>
    }
    return Object.keys(raw.plugins ?? {}).some((k) => k.split('@')[0] === 'ponytail')
  } catch {
    return false
  }
}

/** The bundled plugins for a new user session, or undefined when there are none to load. */
export function bundledPlugins(deps: BundledPluginsDeps): { paths: string[]; env: Record<string, string> } | undefined {
  if (!deps.enabled()) return undefined
  if (!existsSync(join(deps.ponytailDir, '.claude-plugin', 'plugin.json'))) return undefined
  if (userHasPonytail(deps.configDir)) return undefined
  if (!(deps.hasNode ?? nodeOnPath)()) return undefined
  return { paths: [deps.ponytailDir], env: { ...PONYTAIL_ENV } }
}
