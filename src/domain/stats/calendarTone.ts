// Study calendar tones (UI_UX.md §6.2, task 010-v3): none · 1–29 · 30–59 · 60–119 · ≥ 120
// minutes. The colours belong to the UI; this only picks the step.

export type CalendarTone = 'none' | 'tone1' | 'tone2' | 'tone3' | 'tone4'

export function calendarTone(minutes: number): CalendarTone {
  if (minutes >= 120) return 'tone4'
  if (minutes >= 60) return 'tone3'
  if (minutes >= 30) return 'tone2'
  if (minutes >= 1) return 'tone1'
  return 'none'
}
