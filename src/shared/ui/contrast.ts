// WCAG 2 contrast ratio (UI_UX.md §6.2 "Contrast check"): relative luminance of each colour,
// then (lighter + 0.05) / (darker + 0.05). Normal text needs 4.5:1; large text (about 24 px,
// or 18.7 px bold) and non-text graphics need 3:1.

export const MIN_TEXT = 4.5
export const MIN_LARGE_OR_GRAPHIC = 3

/** "#a8642a" → [168, 100, 42]. Only six-digit hex colours. */
export function hexToRgb(hex: string): [number, number, number] {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex)
  if (!match) throw new Error(`Not a six-digit hex colour: ${hex}`)
  return [
    Number.parseInt(match[1]!, 16),
    Number.parseInt(match[2]!, 16),
    Number.parseInt(match[3]!, 16),
  ]
}

/** Relative luminance, 0 (black) … 1 (white). */
export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const c = channel / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Contrast ratio between two colours, 1 … 21; the order does not matter. */
export function contrastRatio(a: string, b: string): number {
  const [lighter, darker] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x) as [
    number,
    number,
  ]
  return (lighter + 0.05) / (darker + 0.05)
}
