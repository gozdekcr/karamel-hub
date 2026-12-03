import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { DateRange, IsoDate } from '@/domain/stats/calendarDate'
import { barHeight, chartScale } from '@/domain/stats/chartScale'
import type { StatsView } from '@/domain/stats/statsRange'
import type { DayMinutes } from '@/domain/stats/totals'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import styles from './StatisticsPage.module.css'
import { useStatsFormat } from './format'

// Study time per day as a hand-written SVG bar chart (ADR-0037; UI_UX.md §2.4). The SVG is
// hidden from screen readers; "Show as table" switches the card to a real table with the same
// values. Colours and sizes come from CSS classes; positions are SVG attributes, never inline
// styles. Nothing depends on colour alone: goal-met days have a ✓, the goal line is dashed
// and labelled.

const HEIGHT = 260
// The left margin fits the longest axis label ("1 h 30 min" / "1 sa 30 dk").
const MARGIN = { top: 20, right: 12, bottom: 48, left: 80 }
const PLOT_HEIGHT = HEIGHT - MARGIN.top - MARGIN.bottom

type Props = {
  days: readonly DayMinutes[]
  range: DateRange
  view: StatsView
  today: IsoDate
  goal: number | null
  /** No session ever: the empty state (UI_UX.md §4, D7). */
  neverStudied: boolean
  /** The empty state's "Add a session manually" (D7, P2-07). */
  onAddSession: () => void
}

/** The element's width in pixels, so text keeps its size at any window width. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(640)
  useEffect(() => {
    const element = ref.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(320, Math.floor(entry.contentRect.width)))
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

export function DailyBarChart({ days, range, view, today, goal, neverStudied, onAddSession }: Props) {
  const { t } = useTranslation('statistics')
  const format = useStatsFormat()
  const [asTable, setAsTable] = useState(false)
  const [ref, width] = useWidth()
  const tableId = useId()

  const scale = chartScale(
    days.map((d) => d.minutes),
    goal,
  )
  const plotWidth = width - MARGIN.left - MARGIN.right
  const slot = plotWidth / Math.max(1, days.length)
  const barWidth = Math.max(4, Math.min(36, slot * 0.62))
  const y = (minutes: number) => MARGIN.top + PLOT_HEIGHT - barHeight(minutes, scale, PLOT_HEIGHT)
  const met = (minutes: number) => goal !== null && minutes >= goal

  const goalText = (d: DayMinutes) => {
    if (d.day > today) return t('chart.future')
    if (met(d.minutes)) return t('chart.yes')
    return d.day === today ? t('chart.notYet') : t('chart.no')
  }

  const toggle = (
    <Button
      variant="secondary"
      aria-expanded={asTable}
      aria-controls={tableId}
      onClick={() => setAsTable((v) => !v)}
    >
      {asTable ? t('chart.showChart') : t('chart.showTable')}
    </Button>
  )

  return (
    <Card title={t('chart.title')} action={toggle} className={styles.chartCard}>
      <div ref={ref} className={styles.chartBox}>
        {asTable ? (
          <table id={tableId} className={styles.table}>
            <caption>{t('chart.caption', { range: format.rangeLabel(range, view) })}</caption>
            <thead>
              <tr>
                <th scope="col">{t('chart.day')}</th>
                <th scope="col">{t('chart.time')}</th>
                {goal !== null && <th scope="col">{t('chart.goalMet')}</th>}
              </tr>
            </thead>
            <tbody>
              {days.map((d) => (
                <tr key={d.day}>
                  <th scope="row">{format.dayLong(d.day)}</th>
                  <td>{d.day > today ? t('chart.future') : format.duration(d.minutes)}</td>
                  {goal !== null && <td>{goalText(d)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <svg
            id={tableId}
            className={styles.chart}
            width={width}
            height={HEIGHT}
            viewBox={`0 0 ${width} ${HEIGHT}`}
            aria-hidden="true"
            focusable="false"
          >
            {scale.ticks.map((tick) => (
              <g key={tick}>
                <line
                  className={styles.gridLine}
                  x1={MARGIN.left}
                  x2={width - MARGIN.right}
                  y1={y(tick)}
                  y2={y(tick)}
                />
                <text className={styles.axisText} x={MARGIN.left - 8} y={y(tick) + 4} textAnchor="end">
                  {format.axisTick(tick)}
                </text>
              </g>
            ))}
            {days.map((d, i) => {
              const x = MARGIN.left + slot * i + (slot - barWidth) / 2
              const center = MARGIN.left + slot * i + slot / 2
              const label =
                view === 'week' ? format.weekdayShort(d.day) : d.day === range.from || isMonday(d.day) ? format.dayOfMonth(d.day) : ''
              return (
                <g key={d.day} data-day={d.day} data-minutes={d.minutes}>
                  {d.minutes > 0 && (
                    <rect
                      className={d.day === today ? `${styles.bar} ${styles.barToday}` : styles.bar}
                      x={x}
                      y={y(d.minutes)}
                      width={barWidth}
                      height={MARGIN.top + PLOT_HEIGHT - y(d.minutes)}
                      rx={4}
                    />
                  )}
                  {label && (
                    <text className={styles.axisText} x={center} y={HEIGHT - MARGIN.bottom + 18} textAnchor="middle">
                      {label}
                    </text>
                  )}
                  {met(d.minutes) && (
                    <text className={styles.check} x={center} y={HEIGHT - 8} textAnchor="middle">
                      ✓
                    </text>
                  )}
                </g>
              )
            })}
            {goal !== null && (
              <g>
                <line
                  className={styles.goalLine}
                  x1={MARGIN.left}
                  x2={width - MARGIN.right}
                  y1={y(goal)}
                  y2={y(goal)}
                />
                <text className={styles.goalText} x={width - MARGIN.right} y={y(goal) - 6} textAnchor="end">
                  {t('chart.goalLine', { goal: format.duration(goal) })}
                </text>
              </g>
            )}
            <line
              className={styles.baseLine}
              x1={MARGIN.left}
              x2={width - MARGIN.right}
              y1={MARGIN.top + PLOT_HEIGHT}
              y2={MARGIN.top + PLOT_HEIGHT}
            />
          </svg>
        )}
        {neverStudied && !asTable && (
          <div className={styles.empty}>
            <img src="/art/cats/karamel.png" alt="" width={72} height={72} />
            <p className={styles.emptyTitle}>{t('empty.title')}</p>
            <Link to="/" className={styles.emptyLink}>
              {t('empty.goHome')}
            </Link>
            <Button variant="secondary" onClick={onAddSession}>
              {t('history.add')}
            </Button>
          </div>
        )}
      </div>
    </Card>
  )
}

function isMonday(day: IsoDate): boolean {
  return new Date(`${day}T00:00:00Z`).getUTCDay() === 1
}
