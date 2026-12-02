// The y axis of the daily bar chart (ADR-0037; UI_UX.md §2.4). Values are minutes. The axis
// ends at a round step above the tallest bar and the goal, so the goal line is always
// inside the chart; at most four steps, so the labels stay readable.

/** Step sizes in minutes: quarter hours for small values, whole hours above. */
const STEPS = [15, 30, 60, 120, 180, 240, 360, 480] as const
const LARGEST_STEP = 480
const MAX_STEPS = 4

export type ChartScale = {
  /** The top of the axis, in minutes (> 0). */
  max: number
  /** Gridline values from 0 to max, both included. */
  ticks: number[]
}

export function chartScale(values: readonly number[], goal: number | null): ChartScale {
  const top = Math.max(0, goal ?? 0, ...values)
  const step: number = STEPS.find((s) => Math.ceil(top / s) <= MAX_STEPS) ?? LARGEST_STEP
  // An empty chart (all 0) still has one step, so the axis is drawn.
  const max = Math.max(1, Math.ceil(top / step)) * step
  const ticks: number[] = []
  for (let value = 0; value <= max; value += step) ticks.push(value)
  return { max, ticks }
}

/** Height of `minutes` in a plot `height` pixels tall (0 … height). */
export function barHeight(minutes: number, scale: ChartScale, height: number): number {
  return (Math.min(Math.max(0, minutes), scale.max) / scale.max) * height
}
