import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

// Source checks of SECURITY.md §3.4 (P1-14). The built bundle is checked separately by
// tools/check-bundle.mjs (no secret key, one publishable key, the hosted URL on deploy).
const root = join(import.meta.dirname, '..')

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(path)
    return /\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.test.ts') ? [path] : []
  })
}

const sources = sourceFiles(join(root, 'src')).map((path) => ({
  path: relative(root, path),
  text: readFileSync(path, 'utf8'),
}))

describe('frontend keys and secrets (SECURITY.md §3.4)', () => {
  it('uses only VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (K1, K2)', () => {
    const used = new Set(sources.flatMap(({ text }) => text.match(/\bVITE_[A-Z0-9_]+/g) ?? []))
    expect([...used].sort()).toEqual(['VITE_SUPABASE_PUBLISHABLE_KEY', 'VITE_SUPABASE_URL'])
  })

  it('keeps *.local files out of git and real values out of .env.example (K3)', () => {
    const gitignore = readFileSync(join(root, '.gitignore'), 'utf8').split(/\r?\n/)
    expect(gitignore).toContain('*.local')
    const example = readFileSync(join(root, '.env.example'), 'utf8')
    const assignments = example.split(/\r?\n/).filter((line) => /^[A-Z_]+=/.test(line))
    expect(assignments.length).toBeGreaterThan(0)
    for (const line of assignments) expect(line).toMatch(/^[A-Z_]+=$/)
  })

  it('never uses dangerouslySetInnerHTML (X1)', () => {
    const offenders = sources.filter(({ text }) => text.includes('dangerouslySetInnerHTML'))
    expect(offenders.map(({ path }) => path)).toEqual([])
  })
})
