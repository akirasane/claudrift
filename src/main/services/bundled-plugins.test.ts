import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { PONYTAIL_ENV, bundledPlugins, userHasPonytail } from './bundled-plugins'

let root: string
let ponytailDir: string
let configDir: string

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'bundled-plugins-'))
  ponytailDir = join(root, 'ponytail')
  configDir = join(root, 'config')
  mkdirSync(join(ponytailDir, '.claude-plugin'), { recursive: true })
  writeFileSync(join(ponytailDir, '.claude-plugin', 'plugin.json'), '{"name":"ponytail"}')
  mkdirSync(join(configDir, 'plugins'), { recursive: true })
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const installed = (plugins: Record<string, unknown>): void =>
  writeFileSync(join(configDir, 'plugins', 'installed_plugins.json'), JSON.stringify({ plugins }))

const deps = (over: Partial<Parameters<typeof bundledPlugins>[0]> = {}): Parameters<typeof bundledPlugins>[0] => ({
  ponytailDir,
  configDir,
  enabled: () => true,
  hasNode: () => true,
  ...over
})

describe('bundledPlugins', () => {
  it('loads Ponytail with its env when enabled', () => {
    expect(bundledPlugins(deps())).toEqual({ paths: [ponytailDir], env: PONYTAIL_ENV })
  })

  it('skips when the preference is off', () => {
    expect(bundledPlugins(deps({ enabled: () => false }))).toBeUndefined()
  })

  it('skips when the bundled folder is missing', () => {
    expect(bundledPlugins(deps({ ponytailDir: join(root, 'nope') }))).toBeUndefined()
  })

  it('skips when node is not on PATH', () => {
    expect(bundledPlugins(deps({ hasNode: () => false }))).toBeUndefined()
  })

  it('skips when the user installed Ponytail themselves', () => {
    installed({ 'ponytail@ponytail': [{}] })
    expect(bundledPlugins(deps())).toBeUndefined()
  })
})

describe('userHasPonytail', () => {
  it('is false without the file or with other plugins only', () => {
    expect(userHasPonytail(configDir)).toBe(false)
    installed({ 'caveman@caveman': [{}], 'ponytail-extras@x': [{}] })
    expect(userHasPonytail(configDir)).toBe(false)
  })

  it('is false for malformed JSON', () => {
    writeFileSync(join(configDir, 'plugins', 'installed_plugins.json'), '{oops')
    expect(userHasPonytail(configDir)).toBe(false)
  })
})
