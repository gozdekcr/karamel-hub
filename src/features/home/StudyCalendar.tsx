import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { addDays, weekStart, type IsoDate } from '@/domain/stats/calendarDate'
import { moveInMonth, type CalendarDay } from '@/domain/stats/monthCalendar'
import { useDuration } from '@/shared/format/duration'
import { Card } from '@/shared/ui/Card'
import { CardState } from './CardState'
import styles from './HomePage.module.css'
import type { useHome } from './useHome'

type Props = { home: ReturnType<typeof useHome> }

const MOVES: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

function utc(day: IsoDate): Date {
  return new Date(`${day}T00:00:00Z`)
}

// The monthly study calendar (UI_UX.md §2.2, §6.2, task 038-v2): Monday-first weeks, each
// day with 1–4 dots in its tone's colour (the count tells the tone without colour), today
// framed. One Tab stop: the arrow keys move between days (Home/End: first/last day); every
// day has a label with its minutes, shown as a tooltip on hover and focus. Day numbers sit on
// the card colour, never on a tone (contrast rule 5). The heading opens the month in
// Statistics.
export function StudyCalendar({ home }: Props) {
  const { t, i18n } = useTranslation('home')
  const duration = useDuration()
  const locale = i18n.language
  const [focused, setFocused] = useState<IsoDate | null>(null)
  const moved = useRef(false)
  const grid = useRef<HTMLTableElement>(null)

  useEffect(() => {
    if (!moved.current || !focused) return
    moved.current = false
    grid.current?.querySelector<HTMLElement>(`[data-day="${focused}"]`)?.focus()
  }, [focused])

  if (home.state !== 'ready') {
    return (
      <Card title={t('calendar.subtitle')} className={styles.calendarCard}>
        <CardState {...home} />
      </Card>
    )
  }

  const { calendar, day: today } = home
  const month = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    utc(calendar.month),
  )
  const dayDate = (day: IsoDate) =>
    new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(
      utc(day),
    )
  const label = (cell: CalendarDay) => {
    const date = dayDate(cell.day)
    if (cell.isFuture) return date
    const text =
      cell.minutes > 0 ? t('calendar.day', { date, time: duration(cell.minutes) }) : t('calendar.dayNone', { date })
    return cell.isToday ? `${text} (${t('calendar.today')})` : text
  }
  // The day that holds the Tab stop: the last one moved to, else today.
  const active = focused && focused.slice(0, 7) === today.slice(0, 7) ? focused : today
  const monday = weekStart(today)
  const weekdays = Array.from({ length: 7 }, (_, i) => addDays(monday, i))

  function onKeyDown(event: KeyboardEvent<HTMLTableElement>) {
    let next: IsoDate | null = null
    const step = MOVES[event.key]
    if (step !== undefined) next = moveInMonth(active, step)
    else if (event.key === 'Home') next = calendar.month
    else if (event.key === 'End') next = moveInMonth(active, 31 * 2)
    if (next === null) return
    event.preventDefault()
    moved.current = true
    setFocused(next)
  }

  const title = (
    <Link to="/statistics?view=month" className={styles.titleLink} aria-label={t('calendar.open', { month })}>
      {month}
    </Link>
  )

  return (
    <Card title={title} action={<span className={styles.note}>{t('calendar.subtitle')}</span>} className={styles.calendarCard}>
      <table ref={grid} role="grid" aria-label={t('calendar.label', { month })} className={styles.calendar} onKeyDown={onKeyDown}>
        <thead>
          <tr>
            {weekdays.map((d) => (
              <th
                key={d}
                scope="col"
                abbr={new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(utc(d))}
              >
                {new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(utc(d))}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {calendar.weeks.map((week, row) => (
            <tr key={row}>
              {week.map((cell, col) =>
                cell === null ? (
                  <td key={`blank-${col}`} className={styles.blank} />
                ) : (
                  <td
                    key={cell.day}
                    role="gridcell"
                    data-day={cell.day}
                    data-minutes={cell.minutes}
                    data-dots={cell.dots}
                    tabIndex={cell.day === active ? 0 : -1}
                    aria-label={label(cell)}
                    aria-current={cell.isToday ? 'date' : undefined}
                    className={[
                      styles.day,
                      cell.isToday && styles.today,
                      cell.isFuture && styles.future,
                      col === 0 && styles.firstCol,
                      col === 6 && styles.lastCol,
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    onFocus={() => setFocused(cell.day)}
                  >
                    <span aria-hidden="true" className={styles.dayNumber}>
                      {Number(cell.day.slice(8))}
                    </span>
                    <span aria-hidden="true" className={styles.dots}>
                      {Array.from({ length: cell.dots }, (_, i) => (
                        <span key={i} className={`${styles.dot} ${styles[cell.tone]}`} />
                      ))}
                    </span>
                    <span aria-hidden="true" className={styles.tooltip}>
                      {label(cell)}
                    </span>
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
      <div className={styles.legend}>
        <span aria-hidden="true">{t('calendar.less')}</span>
        {(['tone1', 'tone2', 'tone3', 'tone4'] as const).map((tone, i) => (
          <span key={tone} aria-hidden="true" className={styles.legendStep}>
            {Array.from({ length: i + 1 }, (_, j) => (
              <span key={j} className={`${styles.dot} ${styles[tone]}`} />
            ))}
          </span>
        ))}
        <span aria-hidden="true">{t('calendar.more')}</span>
        <span className={styles.srOnly}>{t('calendar.legend')}</span>
      </div>
      {!home.hasAnySession && <p className={styles.note}>{t('calendar.empty')}</p>}
    </Card>
  )
}
