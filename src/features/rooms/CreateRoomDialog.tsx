import { useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { ApiError } from '@/data/apiErrors'
import { createRoomSchema } from '@/data/rooms/roomsSchemas'
import { useCreateRoom } from '@/data/rooms/useRooms'
import { MEMBER_LIMIT_DEFAULT, MEMBER_LIMIT_MAX, MEMBER_LIMIT_MIN, ROOM_NAME_MAX } from '@/domain/rooms/roomList'
import { Button } from '@/shared/ui/Button'
import { Dialog } from '@/shared/ui/Dialog'
import { ErrorIcon } from '@/shared/ui/ErrorIcon'
import { TextField } from '@/shared/ui/TextField'
import styles from './RoomsPage.module.css'
import { useRoomErrorText } from './useErrorText'

// Create room (UI_UX.md §2.5; task 055): name 1–50 characters, member limit 1–20 with 10
// pre-filled (ADR-0012, ADR-0038). Afterwards the new room page opens with the invite link
// highlighted. A field mistake is shown under its field; the 10-room limit above the buttons.
export function CreateRoomDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('rooms')
  const { t: tCommon } = useTranslation('common')
  const errorText = useRoomErrorText()
  const navigate = useNavigate()
  const create = useCreateRoom()
  const nameRef = useRef<HTMLInputElement>(null)
  const [name, setName] = useState('')
  const [limit, setLimit] = useState(String(MEMBER_LIMIT_DEFAULT))
  const [fieldError, setFieldError] = useState<{ name?: string; limit?: string }>({})
  const [failure, setFailure] = useState<string | null>(null)

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFailure(null)
    const parsed = createRoomSchema.safeParse({ name, memberLimit: limit.trim() === '' ? Number.NaN : Number(limit) })
    if (!parsed.success) {
      const codes = new Set(parsed.error.issues.map((issue) => issue.message))
      setFieldError({
        ...(codes.has('invalid_room_name') ? { name: tCommon('apiErrors.invalid_room_name') } : {}),
        ...(codes.has('invalid_member_limit') ? { limit: tCommon('apiErrors.invalid_member_limit') } : {}),
      })
      return
    }
    setFieldError({})
    create.mutate(parsed.data, {
      onSuccess: (roomId) => void navigate(`/rooms/${roomId}`, { state: { created: true } }),
      onError: (error) => {
        const code = error instanceof ApiError ? error.code : null
        if (code === 'invalid_room_name') setFieldError({ name: errorText(error) })
        else if (code === 'invalid_member_limit') setFieldError({ limit: errorText(error) })
        else setFailure(errorText(error))
      },
    })
  }

  return (
    <Dialog open title={t('create.title')} onClose={onClose} initialFocus={nameRef}>
      <form noValidate className={styles.form} onSubmit={onSubmit}>
        <TextField
          ref={nameRef}
          id="room-name"
          label={t('create.name')}
          hint={t('create.nameHint')}
          maxLength={ROOM_NAME_MAX * 2}
          autoComplete="off"
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={fieldError.name}
        />
        <TextField
          id="room-limit"
          label={t('create.limit')}
          hint={t('create.limitHint')}
          type="number"
          inputMode="numeric"
          min={MEMBER_LIMIT_MIN}
          max={MEMBER_LIMIT_MAX}
          step={1}
          value={limit}
          onChange={(event) => setLimit(event.target.value)}
          error={fieldError.limit}
        />
        {failure && (
          <p className={styles.error} role="alert">
            <ErrorIcon />
            {failure}
          </p>
        )}
        <div className={styles.buttons}>
          <Button variant="secondary" onClick={onClose}>
            {t('create.cancel')}
          </Button>
          <Button type="submit" disabled={create.isPending}>
            {create.isPending ? t('create.creating') : t('create.submit')}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
