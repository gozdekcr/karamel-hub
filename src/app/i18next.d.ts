// Type-checked translation keys (ADR-0015). English is the reference language; the
// locales test checks that Turkish has the same keys.
import 'i18next'
import type auth from '@/locales/en/auth.json'
import type common from '@/locales/en/common.json'
import type courses from '@/locales/en/courses.json'
import type home from '@/locales/en/home.json'
import type rooms from '@/locales/en/rooms.json'
import type settings from '@/locales/en/settings.json'
import type statistics from '@/locales/en/statistics.json'
import type timer from '@/locales/en/timer.json'

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common'
    resources: {
      auth: typeof auth
      common: typeof common
      courses: typeof courses
      home: typeof home
      rooms: typeof rooms
      settings: typeof settings
      statistics: typeof statistics
      timer: typeof timer
    }
  }
}
