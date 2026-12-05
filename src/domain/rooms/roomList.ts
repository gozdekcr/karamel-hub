// The Rooms page (UI_UX.md §2.5; task 055). Rooms are ordered by name (U7); a card shows up
// to four members (MEMBER_LINES_MAX), with live status since P3-09 (homeRooms.ts). Values match
// the database checks of create_room (DATABASE.md §5.5).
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
