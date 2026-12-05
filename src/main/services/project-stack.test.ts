import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { detectStack } from './project-stack'

const dirs: string[] = []
function project(files: Record<string, string>): string {
  const d = mkdtempSync(join(tmpdir(), 'stack-'))
  dirs.push(d)
  for (const [n, c] of Object.entries(files)) writeFileSync(join(d, n), c)
  return d
}
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })))

describe('detectStack', () => {
  it('reads package.json deps in display order', async () => {
    const d = project({
      'package.json': JSON.stringify({ dependencies: { react: '1' }, devDependencies: { typescript: '5', electron: '1', vitest: '1' } })
    })
    expect(await detectStack(d)).toEqual(['TypeScript', 'React', 'Electron', 'Tests'])
  })
  it('combines manifests from other ecosystems', async () => {
    expect(await detectStack(project({ 'Cargo.toml': '', 'App.csproj': '', Dockerfile: '' }))).toEqual(['Rust', '.NET', 'Docker'])
  })
  it('survives a broken package.json and a missing dir', async () => {
    expect(await detectStack(project({ 'package.json': '{' }))).toEqual(['Node'])
    expect(await detectStack(join(tmpdir(), 'no-such-dir-xyz'))).toEqual([])
  })
})
