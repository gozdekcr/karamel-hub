// "Goal met" (ADR-0025, DATABASE.md §7): minutes ≥ the current goal. Goals are optional;
// without one there is nothing to evaluate. Past days use the current goal (no history).

export type GoalStatus =
  | { kind: 'none' }
  | {
      kind: 'set'
      goal: number
      minutes: number
      met: boolean
      /** 0 … 1, for a ring; capped at 1 when the goal is passed. */
      progress: number
    }

export function goalStatus(minutes: number, goal: number | null): GoalStatus {
  // The database allows only goals > 0 (DATABASE.md §3); anything else counts as no goal.
  if (goal === null || !(goal > 0)) return { kind: 'none' }
  const done = Math.max(0, minutes)
  return {
    kind: 'set',
    goal,
    minutes: done,
    met: done >= goal,
    progress: Math.min(1, done / goal),
  }
}
