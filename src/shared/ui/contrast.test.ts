import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { contrastRatio, MIN_LARGE_OR_GRAPHIC, MIN_TEXT } from './contrast'

// The colour pairs that UI_UX.md §6.2 allows, checked with the values in tokens.css, so a
// changed token cannot silently break contrast. Text 4.5:1; large text and graphics 3:1.

const tokensCss = readFileSync(join(import.meta.dirname, 'tokens.css'), 'utf8')
const tokens = Object.fromEntries(
  [...tokensCss.matchAll(/--color-([\w-]+):\s*(#[0-9a-f]{6})\b/gi)].map(([, name, hex]) => [
    name!,
    hex!.toLowerCase(),
  ]),
)

function color(name: string): string {
  const hex = tokens[name]
  if (!hex) throw new Error(`No token --color-${name} in tokens.css`)
  return hex
}

// Surfaces that carry text (UI_UX.md §6.2 table columns).
const SURFACES = ['app-bg', 'card', 'outer-bg', 'inactive', 'pink-light']
const except = (...names: string[]) => SURFACES.filter((s) => !names.includes(s))

type Pair = [foreground: string, background: string]
const pairs = (foreground: string, backgrounds: string[]): Pair[] =>
  backgrounds.map((background) => [foreground, background])

const NORMAL_TEXT: Pair[] = [
  ...pairs('text', SURFACES),
  ...pairs('text-muted', SURFACES),
  // Rule 4: on the inactive colour, secondary text is text-muted instead.
  ...pairs('text-secondary', except('inactive')),
  // Rule 2: links.
  ...pairs('accent-darker', SURFACES),
  ...pairs('studying-text', SURFACES),
  // Rule 1: normal-size text on the accent sits on the dark caramel (hover: darker).
  ...pairs('text-on-accent', ['accent-dark', 'accent-darker', 'pink']),
]

// Rule 3: the accent and the pink as text only at large sizes.
const LARGE_TEXT: Pair[] = [...pairs('accent', SURFACES), ...pairs('pink', SURFACES)]

// Rings, icons, dots, the focus ring.
const GRAPHICS: Pair[] = [
  ...pairs('accent', SURFACES),
  ...pairs('pink', SURFACES),
  ...pairs('studying-dot', SURFACES),
  ...pairs('accent-darker', SURFACES),
]

// Form-field borders identify the field (its background is the panel's, the app background),
// so they need 3:1 (UI_UX.md §6.2 "Form fields", task 021-v3): resting, hover, focused.
const FIELD_BORDERS: Pair[] = [
  ['text-secondary', 'app-bg'],
  ['text', 'app-bg'],
  ['accent', 'app-bg'],
]

const ratio = ([fg, bg]: Pair) => contrastRatio(color(fg), color(bg))

describe('contrast formula', () => {
  it('matches the ratios calculated in UI_UX.md §6.2', () => {
    expect(contrastRatio('#4a3426', '#fbf6ef')).toBeCloseTo(10.79, 2)
    expect(contrastRatio('#a8642a', '#fbf6ef')).toBeCloseTo(4.32, 2)
    expect(contrastRatio('#fff8f0', '#8e5222')).toBeCloseTo(5.9, 2)
    expect(contrastRatio('#7a5e4b', '#ead8c3')).toBeCloseTo(4.28, 2)
  })

  it('gives 21 for black on white and 1 for a colour on itself, in either order', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 5)
    expect(contrastRatio('#a8642a', '#a8642a')).toBe(1)
  })
})

describe('token contrast (UI_UX.md §6.2)', () => {
  it.each(NORMAL_TEXT)('normal text: %s on %s ≥ 4.5', (fg, bg) => {
    expect(ratio([fg, bg])).toBeGreaterThanOrEqual(MIN_TEXT)
  })

  it.each(LARGE_TEXT)('large text: %s on %s ≥ 3', (fg, bg) => {
    expect(ratio([fg, bg])).toBeGreaterThanOrEqual(MIN_LARGE_OR_GRAPHIC)
  })

  it.each(GRAPHICS)('graphic: %s on %s ≥ 3', (fg, bg) => {
    expect(ratio([fg, bg])).toBeGreaterThanOrEqual(MIN_LARGE_OR_GRAPHIC)
  })

  it.each(FIELD_BORDERS)('form-field border: %s on %s ≥ 3', (fg, bg) => {
    expect(ratio([fg, bg])).toBeGreaterThanOrEqual(MIN_LARGE_OR_GRAPHIC)
  })

  // The pairs the contrast rules forbid really fail; if one starts passing, the rule in
  // UI_UX.md §6.2 can be revisited.
  it.each<[string, Pair, number]>([
    ['rule 1: text-on-accent on the accent', ['text-on-accent', 'accent'], MIN_TEXT],
    ['rule 3: the accent as normal text', ['accent', 'card'], MIN_TEXT],
    ['rule 3: the pink as normal text', ['pink', 'card'], MIN_TEXT],
    ['rule 4: text-secondary on inactive', ['text-secondary', 'inactive'], MIN_TEXT],
    ['rule 5: caramel mid as a graphic', ['caramel-mid', 'app-bg'], MIN_LARGE_OR_GRAPHIC],
    ['rule 5: caramel light as a graphic', ['caramel-light', 'app-bg'], MIN_LARGE_OR_GRAPHIC],
    ['rule 7: the inactive colour as a field border', ['inactive', 'app-bg'], MIN_LARGE_OR_GRAPHIC],
  ])('%s stays below its minimum', (_rule, pair, minimum) => {
    expect(ratio(pair)).toBeLessThan(minimum)
  })
})
