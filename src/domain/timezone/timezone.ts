// Timezone choices for Settings (P1-13, UI_UX.md §2.9). The browser lists the IANA names it
// knows (Intl.supportedValuesOf('timeZone')); the saved value is always offered too, even
// when the browser leaves it out (e.g. "UTC", the database's fallback at sign-up), so the
// picker never shows a value that is not the saved one. The database checks the name again
// (pg_timezone_names, P1-04).

export function timezoneOptions(supported: readonly string[], current: string): string[] {
  const names = new Set(supported)
  if (current) names.add(current)
  return [...names].sort((a, b) => a.localeCompare(b, 'en'))
}

/** The browser's list of IANA names, or an empty list where the browser has none. */
export function browserTimezones(): string[] {
  return typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : []
}
