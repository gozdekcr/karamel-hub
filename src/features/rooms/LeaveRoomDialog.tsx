import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { RoomDetails } from '@/data/rooms/roomsSchemas'
import { leaveKind, type ViewerRole } from '@/domain/rooms/roomPermissions'
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog'
import styles from './RoomSettings.module.css'

// Leaving a room (UI_UX.md §2.6; report 047 §2.5; ADR-0041; task 058). Three cases: anyone
// with others in the room just confirms; the creator-role holder with others must choose who
// gets the role, in the same dialog; the last member is told that leaving deletes the room.
// Focus starts on Cancel (ConfirmDialog).

type Props = {
  room: RoomDetails
  viewer: ViewerRole
  /** The other current members, by name. */
  others: readonly { userId: string; displayName: string }[]
  pending: boolean
  error: string | null
  onLeave: (newCreatorId: string | null) => void
  onMissingSuccessor: () => void
  onClose: () => void
}

export function LeaveRoomDialog({ room, viewer, others, pending, error, onLeave, onMissingSuccessor, onClose }: Props) {
  const { t } = useTranslation('rooms')
  const [successor, setSuccessor] = useState('')
  const kind = leaveKind(viewer, room.members.length)

  return (
    <ConfirmDialog
      title={t('settings.leave.title', { name: room.name })}
      confirmLabel={kind === 'last' ? t('settings.leave.confirmLast') : t('settings.leave.confirm')}
      pendingLabel={t('settings.confirm.pending')}
      cancelLabel={t('settings.confirm.cancel')}
      pending={pending}
      error={error}
      onConfirm={() => {
        if (kind !== 'creator') onLeave(null)
        else if (successor === '') onMissingSuccessor()
        else onLeave(successor)
      }}
      onClose={onClose}
    >
      {kind === 'last' && <p className={styles.warning}>{t('settings.leave.last')}</p>}
      {kind !== 'last' && <p>{t('settings.leave.text')}</p>}
      {kind === 'creator' && (
        <div className={styles.selectField}>
          <label htmlFor="leave-successor">{t('settings.leave.successor')}</label>
          <select
            id="leave-successor"
            required
            value={successor}
            onChange={(event) => setSuccessor(event.target.value)}
          >
            <option value="">{t('settings.creator.choose')}</option>
            {others.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.displayName}
              </option>
            ))}
          </select>
        </div>
      )}
    </ConfirmDialog>
  )
}
