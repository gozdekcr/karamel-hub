import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { summaryDecision } from '@/domain/rooms/liveSummary'
import type { SummaryCounts } from '@/domain/rooms/memberStatus'
import styles from './RoomPage.module.css'

// The room page's live summary (U10; UI_UX.md §2.6): the visible line always shows the current
// counts and is not a live region. A separate polite status region announces them only when a
// count changed, at most once every 30 seconds (domain/rooms/liveSummary.ts). The announcement
// is cleared after a while, so reading the page later does not find it twice.

const CLEAR_AFTER_MS = 10_000

/** ready: Presence has joined and the sessions are loaded, so the first counts are real. */
export function LiveSummary({ counts, ready }: { counts: SummaryCounts; ready: boolean }) {
  const { t } = useTranslation('rooms')
  const [spoken, setSpoken] = useState('')
  const baseline = useRef<SummaryCounts | null>(null)
  const lastAt = useRef<number | null>(null)
  const { online, members, studying } = counts

  useEffect(() => {
    if (!ready) return
    const current = { online, members, studying }
    if (baseline.current === null) {
      baseline.current = current // the counts the page opened with are not announced
      return
    }
    let timer: number | undefined
    // A change during the wait re-runs this effect with the newer counts (merged changes).
    const decide = () => {
      const decision = summaryDecision(baseline.current!, lastAt.current, current, Date.now())
      if (decision.kind === 'now') {
        baseline.current = current
        lastAt.current = Date.now()
        setSpoken(t('room.summary', current))
      } else if (decision.kind === 'later') {
        timer = window.setTimeout(decide, decision.at - Date.now())
      }
    }
    decide()
    return () => window.clearTimeout(timer)
  }, [ready, online, members, studying, t])

  useEffect(() => {
    if (spoken === '') return
    const timer = window.setTimeout(() => setSpoken(''), CLEAR_AFTER_MS)
    return () => window.clearTimeout(timer)
  }, [spoken])

  return (
    <>
      <span data-testid="room-summary">{t('room.summary', counts)}</span>
      <span role="status" className={styles.srOnly} data-testid="live-summary">
        {spoken}
      </span>
    </>
  )
}
