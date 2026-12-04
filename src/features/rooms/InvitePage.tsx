import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { ApiError } from '@/data/apiErrors'
import { clearPendingInvite, pendingInvite } from '@/data/rooms/pendingInvite'
import { useInviteRoom, useJoinRoom } from '@/data/rooms/useRooms'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { ErrorIcon } from '@/shared/ui/ErrorIcon'
import { Page } from '@/shared/ui/Page'
import styles from './RoomsPage.module.css'
import { useRoomErrorText } from './useErrorText'

// The invite confirmation (UI_UX.md §3.2; P3-06, task 055). The token was moved from the
// address bar into the tab's session storage (/invite/<token>, app/InviteLinkRoute); this
// page reads it once. The preview names the room; a current member goes straight to the
// room (task 050, P2, P3). Every outcome removes the pending invite (S6 (a)): joined,
// cancelled, already a member, or any error (a wrong, regenerated or deleted room's token
// all read the same, F7; room full; 10 rooms).
export function InvitePage() {
  const { t } = useTranslation('rooms')
  const errorText = useRoomErrorText()
  const navigate = useNavigate()
  const [token] = useState(pendingInvite)
  const preview = useInviteRoom(token)
  const join = useJoinRoom()
  const cancelRef = useRef<HTMLButtonElement>(null)

  // No pending token (none stored, expired, or a malformed link) reads like a wrong token.
  const failure = token === null ? new ApiError('invite_invalid') : preview.isError ? preview.error : join.isError ? join.error : null

  const failed = failure !== null
  useEffect(() => {
    if (failed) clearPendingInvite()
  }, [failed])

  useEffect(() => {
    const roomId = preview.data?.roomId
    if (!roomId) return
    clearPendingInvite()
    void navigate(`/rooms/${roomId}`, { replace: true })
  }, [preview.data, navigate])

  useEffect(() => {
    if (preview.data && preview.data.roomId === null) cancelRef.current?.focus()
  }, [preview.data])

  function cancel() {
    clearPendingInvite()
    void navigate('/')
  }

  function confirm() {
    if (token === null) return
    join.mutate(token, {
      onSuccess: (roomId) => {
        clearPendingInvite()
        void navigate(`/rooms/${roomId}`, { replace: true })
      },
    })
  }

  return (
    <Page title={t('invite.title')}>
      <Card>
        <div className={styles.stack}>
          {failure !== null ? (
            <>
              <p role="alert" className={styles.error}>
                <ErrorIcon />
                {errorText(failure)}
              </p>
              <div>
                <Link to="/rooms">{t('invite.toRooms')}</Link>
              </div>
            </>
          ) : preview.data && preview.data.roomId === null ? (
            <>
              <p className={styles.cardTitle}>{t('invite.question', { name: preview.data.name })}</p>
              <div className={`${styles.buttons} ${styles.start}`}>
                <Button disabled={join.isPending} onClick={confirm}>
                  {join.isPending ? t('invite.joining') : t('invite.join')}
                </Button>
                <Button ref={cancelRef} variant="secondary" disabled={join.isPending} onClick={cancel}>
                  {t('invite.cancel')}
                </Button>
              </div>
            </>
          ) : (
            <p role="status">{t('invite.checking')}</p>
          )}
        </div>
      </Card>
    </Page>
  )
}
