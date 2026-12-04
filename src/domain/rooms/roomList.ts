// The Rooms page (UI_UX.md §2.5; task 055). Rooms are ordered by name (U7); a card shows up
// to four members by display name. Who is online or studying comes with Presence (task 055,
// S3 (a): P3-09). Values match the database checks of create_room (DATABASE.md §5.5).
// Pure TypeScript (ADR-0002).

export const ROOM_NAME_MAX = 50
export const MEMBER_LIMIT_MIN = 1
export const MEMBER_LIMIT_MAX = 20
export const MEMBER_LIMIT_DEFAULT = 10
export const MEMBER_LINES_MAX = 4

/** The name as the database stores it: btrim removes spaces only, not other whitespace. */
export function trimRoomName(name: string): string {
  return name.replace(/^ +| +$/g, '')
}

/** Length in characters as PostgreSQL's char_length counts them (code points). */
export function roomNameLength(name: string): number {
  return Array.from(trimRoomName(name)).length
}

export type Named = { name: string; id: string }

/** By name in the UI language, then by id so equal names keep a fixed order. */
export function sortByName<T extends Named>(items: readonly T[], compare: (a: string, b: string) => number): T[] {
  return [...items].sort((a, b) => compare(a.name, b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

/** The members shown on a card: the first MEMBER_LINES_MAX by name, and how many are left. */
export function memberLines<T extends Named>(
  members: readonly T[],
  compare: (a: string, b: string) => number,
): { shown: T[]; more: number } {
  const sorted = sortByName(members, compare)
  return { shown: sorted.slice(0, MEMBER_LINES_MAX), more: Math.max(0, sorted.length - MEMBER_LINES_MAX) }
}
