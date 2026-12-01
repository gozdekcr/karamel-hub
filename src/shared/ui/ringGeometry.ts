// Geometry of a progress ring (goal rings, UI_UX.md §2.2). The ring is an SVG circle whose
// stroke is drawn for `progress` of its length.

export const RING_RADIUS = 40
export const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

/** progress clamped to 0…1; anything that is not a finite number counts as 0. */
export function clampProgress(progress: number): number {
  if (!Number.isFinite(progress)) return 0
  return Math.min(1, Math.max(0, progress))
}

/** The stroke-dasharray that draws `progress` of the ring, e.g. "188.5 251.3". */
export function ringDashArray(progress: number): string {
  const drawn = RING_CIRCUMFERENCE * clampProgress(progress)
  return `${drawn.toFixed(1)} ${RING_CIRCUMFERENCE.toFixed(1)}`
}
