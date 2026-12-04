import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import styles from './RoomsPage.module.css'

// The invite link (UI_UX.md §2.6; ADR-0023: every member sees it): masked, with Show and Copy
// (U14), so it does not leak on a shared screen; "Copied" as a polite status. Right after
// creating the room the card is highlighted (an accent ring; the text keeps its contrast on the
// usual card) and Copy gets the focus (task 055, S2 (a)).
export function InviteLinkCard({ token, highlighted }: { token: string; highlighted: boolean }) {
  const { t } = useTranslation('rooms')
  const [shown, setShown] = useState(false)
  const [status, setStatus] = useState<'copied' | 'copyFailed' | null>(null)
  const copyRef = useRef<HTMLButtonElement>(null)
  const url = `${window.location.origin}/invite/${token}`

  useEffect(() => {
    if (highlighted) copyRef.current?.focus()
  }, [highlighted])

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setStatus('copied')
    } catch {
      setStatus('copyFailed')
    }
  }

  return (
    <Card title={t('inviteLink.title')} className={highlighted ? styles.highlighted : undefined}>
      <div className={styles.stack}>
        <p>{highlighted ? t('inviteLink.created') : t('inviteLink.text')}</p>
        {shown ? (
          <p className={styles.link} data-testid="invite-link">
            {url}
          </p>
        ) : (
          <p className={styles.link} aria-label={t('inviteLink.masked')}>
            {`${window.location.origin}/invite/${'•'.repeat(12)}`}
          </p>
        )}
        <div className={`${styles.buttons} ${styles.start}`}>
          <Button ref={copyRef} onClick={() => void copy()}>
            {t('inviteLink.copy')}
          </Button>
          <Button variant="secondary" aria-pressed={shown} onClick={() => setShown((value) => !value)}>
            {shown ? t('inviteLink.hide') : t('inviteLink.show')}
          </Button>
        </div>
        <p role="status" className={styles.status}>
          {status && t(`inviteLink.${status}`)}
        </p>
      </div>
    </Card>
  )
}
