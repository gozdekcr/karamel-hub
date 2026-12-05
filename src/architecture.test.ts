import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// .oxlintrc.json needs one override block per feature so that a feature cannot import
// another feature (ADR-0029). This test fails when a new feature folder has no block.
const root = join(import.meta.dirname, '..')

function stripComments(jsonc: string): string {
  return jsonc.replace(/^\s*\/\/.*$/gm, '')
}

const config = JSON.parse(stripComments(readFileSync(join(root, '.oxlintrc.json'), 'utf8'))) as {
  overrides: { files: string[] }[]
}

const features = readdirSync(join(root, 'src', 'features'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)

describe('import rules', () => {
  it.each(features)('feature "%s" has its own lint block', (feature) => {
    const blocks = config.overrides.filter((block) =>
      block.files.includes(`src/features/${feature}/**`),
    )
    expect(blocks).toHaveLength(1)
    const text = JSON.stringify(blocks[0])
    expect(text).toContain(`"!@/features/${feature}/**"`)
  })
})

// Zod without its JIT (src/data/zodConfig.ts, task 032): every module that imports zod for its
// values imports '@/data/zodConfig' first, so the configuration runs before any schema is
// created, whatever chunk the bundler puts the module in (task 057).
function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(path)
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : []
  })
}

const zodModules = sourceFiles(join(root, 'src'))
  .filter((path) => !path.endsWith('zodConfig.ts'))
  .filter((path) => /^import \{[^}]*\} from 'zod'/m.test(readFileSync(path, 'utf8')))

describe('zod configuration', () => {
  it('finds the modules that use zod', () => {
    expect(zodModules.length).toBeGreaterThan(5)
  })

  it.each(zodModules.map((path) => [path.slice(root.length + 1)]))('%s imports zodConfig first', (path) => {
    const firstImport = readFileSync(join(root, path), 'utf8').match(/^import .*$/m)?.[0]
    expect(firstImport).toBe("import '@/data/zodConfig'")
  })
})
