import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

/** Manifest file (exact name or extension) at the project root -> label. */
const FILES: [RegExp, string][] = [
  [/^Cargo\.toml$/, 'Rust'],
  [/^go\.mod$/, 'Go'],
  [/^(pyproject\.toml|requirements\.txt|setup\.py|Pipfile)$/, 'Python'],
  [/^(pom\.xml|build\.gradle(\.kts)?)$/, 'Java/Kotlin'],
  [/\.(csproj|sln|fsproj)$/, '.NET'],
  [/^Gemfile$/, 'Ruby'],
  [/^composer\.json$/, 'PHP'],
  [/^pubspec\.yaml$/, 'Dart'],
  [/^Package\.swift$/, 'Swift'],
  [/^CMakeLists\.txt$/, 'C/C++'],
  [/^(Dockerfile|docker-compose\.ya?ml|compose\.ya?ml)$/, 'Docker']
]

/** package.json dependency -> label, first match per row wins; order is display order. */
const DEPS: [string[], string][] = [
  [['next'], 'Next.js'],
  [['nuxt'], 'Nuxt'],
  [['@sveltejs/kit', 'svelte'], 'Svelte'],
  [['astro'], 'Astro'],
  [['react'], 'React'],
  [['vue'], 'Vue'],
  [['@angular/core'], 'Angular'],
  [['electron'], 'Electron'],
  [['express', 'fastify', 'hono', '@nestjs/core'], 'Node server'],
  [['tailwindcss'], 'Tailwind'],
  [['vite'], 'Vite'],
  [['vitest', 'jest'], 'Tests']
]

/** Short labels for the project's stack, read from manifest files at the root only (no recursion). */
export async function detectStack(cwd: string): Promise<string[]> {
  const names = await readdir(cwd).catch(() => [] as string[])
  const out: string[] = []
  if (names.includes('package.json')) {
    try {
      const pkg = JSON.parse(await readFile(join(cwd, 'package.json'), 'utf8')) as Record<string, unknown>
      const deps = { ...(pkg['dependencies'] as object), ...(pkg['devDependencies'] as object) }
      out.push('typescript' in deps || names.includes('tsconfig.json') ? 'TypeScript' : 'JavaScript')
      for (const [keys, label] of DEPS) if (keys.some((k) => k in deps)) out.push(label)
    } catch {
      out.push('Node')
    }
  }
  for (const [re, label] of FILES) if (!out.includes(label) && names.some((n) => re.test(n))) out.push(label)
  return out
}
