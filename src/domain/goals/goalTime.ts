// Goals are stored in minutes (ADR-0025) and entered as hours + minutes (UI_UX.md §2.9,
// task 033-v2, K4). Minutes in the form are 0–59 (task 036-v2).

export type HoursMinutes = { hours: number; minutes: number }

export function toMinutes({ hours, minutes }: HoursMinutes): number {
  return hours * 60 + minutes
}

export function fromMinutes(total: number): HoursMinutes {
  const whole = Math.max(0, Math.floor(total))
  return { hours: Math.floor(whole / 60), minutes: whole % 60 }
}
