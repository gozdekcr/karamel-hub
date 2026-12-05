import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { memberLimitSchema, roomNameSchema, type RoomDetails } from '@/data/rooms/roomsSchemas'
import { useRoomSettings } from '@/data/rooms/useRoomSettings'
import { limitBounds, memberActions, roomActions, viewerRoleOf } from '@/domain/rooms/roomPermissions'
import { ROOM_NAME_MAX, sortByName, trimRoomName } from '@/domain/rooms/roomList'
import { Button } from '@/shared/ui/Button'
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog'
import { Dialog } from '@/shared/ui/Dialog'
import { ErrorIcon } from '@/shared/ui/ErrorIcon'
import { TextField } from '@/shared/ui/TextField'
import { LeaveRoomDialog } from './LeaveRoomDialog'
import styles from './RoomSettings.module.css'
import { useNameCompare } from './useCollator'
import { useRoomErrorText } from './useErrorText'

// Room settings (UI_UX.md §2.6; P3-08, task 058; report 047 §2.5; ADR-0041; U2 a dialog). What
// shows depends on the viewer's role (domain/rooms/roomPermissions); the database checks every
// action again. Sections: name, member limit (read-only for members), invite link, members,
// creator role, delete room, and Leave room at the bottom. Removing, stepping down, handing
// over, deleting and leaving ask first (U5, Q5 (a), ADR-0041); role changes on others do not.
// The room data refetches on events, so the controls follow a role change live; when the
// focused control disappears, focus goes back to the title (Q7 (a)). Leaving and deleting
// open the Rooms page with one message (Q8 (a)).

type Confirm =
  | { kind: 'remove'; userId: string; name: string }
  | { kind: 'stepDown' }
  | { kind: 'handOver'; userId: string; name: string }
  | { kind: 'delete' }
  | { kind: 'leave' }

type Props = { room: RoomDetails; viewerId: string; onClose: () => void }

export type RoomsNotice = { kind: 'left' | 'deleted'; name: string }

export function RoomSettingsDialog({ room, viewerId, onClose }: Props) {
  const { t } = useTranslation('rooms')
  const errorText = useRoomErrorText()
  const compare = useNameCompare()
  const navigate = useNavigate()
  const settings = useRoomSettings(room.roomId)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const [notice, setNotice] = useState('')
  const [failure, setFailure] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<Confirm | null>(null)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const [successor, setSuccessor] = useState('')

  const me = room.members.find((m) => m.userId === viewerId)
  const viewer = viewerRoleOf(me?.role ?? 'member', room.creatorId === viewerId)
  const can = roomActions(viewer)
  const members = sortByName(
    room.members.map((m) => ({ ...m, name: m.displayName, id: m.userId })),
    compare,
  )
  const others = members.filter((m) => m.userId !== viewerId)

  // A control that had the focus is gone (a role changed, a member left): back to the title.
  useEffect(() => {
    if (confirm === null && (document.activeElement === document.body || document.activeElement === null)) {
      titleRef.current?.focus()
    }
  })

  const done = (text: string) => {
    setFailure(null)
    setNotice(text)
  }
  const failed = (error: unknown) => {
    setNotice('')
    setFailure(errorText(error))
  }
  const openConfirm = (next: Confirm) => {
    setConfirmError(null)
    setConfirm(next)
  }
  const closeConfirm = () => setConfirm(null)
  const leaveTo = (kind: RoomsNotice['kind']) =>
    void navigate('/rooms', { state: { notice: { kind, name: room.name } satisfies RoomsNotice } })

  function onConfirm() {
    if (!confirm) return
    setConfirmError(null)
    const onError = (error: unknown) => setConfirmError(errorText(error))
    switch (confirm.kind) {
      case 'remove':
        settings.remove.mutate(confirm.userId, {
          onSuccess: () => {
            closeConfirm()
            done(t('settings.members.removed', { name: confirm.name }))
          },
          onError,
        })
        break
      case 'stepDown':
        settings.stepDown.mutate(undefined, {
          onSuccess: () => {
            closeConfirm()
            done(t('settings.members.steppedDown'))
          },
          onError,
        })
        break
      case 'handOver':
        settings.handOver.mutate(confirm.userId, {
          onSuccess: () => {
            closeConfirm()
            setSuccessor('')
            done(t('settings.creator.handedOver', { name: confirm.name }))
          },
          onError,
        })
        break
      case 'delete':
        settings.deleteRoom.mutate(undefined, { onSuccess: () => leaveTo('deleted'), onError })
        break
      case 'leave':
        break
    }
  }

  const rolePending = settings.setOwner.isPending

  return (
    <>
      <Dialog open title={t('settings.title', { name: room.name })} onClose={onClose} initialFocus={titleRef} titleRef={titleRef}>
        <div className={styles.dialogBody}>
          <p role="status" className={styles.notice}>
            {notice}
          </p>
          {failure && (
            <p className={styles.error} role="alert">
              <ErrorIcon />
              {failure}
            </p>
          )}

          {can.rename && <NameSection room={room} settings={settings} onDone={done} />}

          <LimitSection room={room} editable={can.setLimit} settings={settings} onDone={done} />

          {can.newLink && (
            <section className={styles.section} aria-labelledby="settings-link">
              <h3 id="settings-link">{t('settings.link.title')}</h3>
              <p className={styles.hint}>{t('settings.link.text')}</p>
              <div>
                <Button
                  variant="secondary"
                  disabled={settings.newLink.isPending}
                  onClick={() =>
                    settings.newLink.mutate(undefined, { onSuccess: () => done(t('settings.link.done')), onError: failed })
                  }
                >
                  {settings.newLink.isPending ? t('settings.link.making') : t('settings.link.make')}
                </Button>
              </div>
            </section>
          )}

          {can.manageMembers && (
            <section className={styles.section} aria-labelledby="settings-members">
              <h3 id="settings-members">{t('settings.members.title')}</h3>
              <ul className={styles.memberList}>
                {members.map((member) => {
                  const isYou = member.userId === viewerId
                  const isCreator = member.userId === room.creatorId
                  const actions = memberActions(viewer, { role: member.role, isCreator, isYou })
                  const roleText = isCreator
                    ? `${t('room.owner')} · ${t('room.creator')}`
                    : member.role === 'owner'
                      ? t('room.owner')
                      : t('settings.members.member')
                  return (
                    <li key={member.userId} className={styles.memberRow}>
                      <span className={styles.memberName}>
                        {member.displayName}
                        {isYou && ` ${t('room.you')}`}
                        <span className={styles.roleText}>{roleText}</span>
                      </span>
                      <span className={styles.memberButtons}>
                        {actions.makeOwner && (
                          <Button
                            variant="secondary"
                            disabled={rolePending}
                            aria-label={t('settings.members.makeOwnerOf', { name: member.displayName })}
                            onClick={() =>
                              settings.setOwner.mutate(
                                { userId: member.userId, isOwner: true },
                                {
                                  onSuccess: () => done(t('settings.members.madeOwner', { name: member.displayName })),
                                  onError: failed,
                                },
                              )
                            }
                          >
                            {t('settings.members.makeOwner')}
                          </Button>
                        )}
                        {actions.removeOwnerRole && (
                          <Button
                            variant="secondary"
                            disabled={rolePending}
                            aria-label={t('settings.members.removeOwnerOf', { name: member.displayName })}
                            onClick={() =>
                              settings.setOwner.mutate(
                                { userId: member.userId, isOwner: false },
                                {
                                  onSuccess: () => done(t('settings.members.ownerRemoved', { name: member.displayName })),
                                  onError: failed,
                                },
                              )
                            }
                          >
                            {t('settings.members.removeOwner')}
                          </Button>
                        )}
                        {actions.remove && (
                          <Button
                            variant="secondary"
                            aria-label={t('settings.members.removeOf', { name: member.displayName })}
                            onClick={() => openConfirm({ kind: 'remove', userId: member.userId, name: member.displayName })}
                          >
                            {t('settings.members.remove')}
                          </Button>
                        )}
                        {isYou && can.stepDown && (
                          <Button variant="secondary" onClick={() => openConfirm({ kind: 'stepDown' })}>
                            {t('settings.members.stepDown')}
                          </Button>
                        )}
                      </span>
                      {isYou && viewer === 'creator' && (
                        <small className={styles.hint}>{t('settings.members.creatorCannotStepDown')}</small>
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          )}

          {can.handOver && (
            <section className={styles.section} aria-labelledby="settings-creator">
              <h3 id="settings-creator">{t('settings.creator.title')}</h3>
              {others.length === 0 ? (
                <p className={styles.hint}>{t('settings.creator.nobody')}</p>
              ) : (
                <div className={styles.inline}>
                  <div className={styles.selectField}>
                    <label htmlFor="settings-successor">{t('settings.creator.to')}</label>
                    <select id="settings-successor" value={successor} onChange={(event) => setSuccessor(event.target.value)}>
                      <option value="">{t('settings.creator.choose')}</option>
                      {others.map((m) => (
                        <option key={m.userId} value={m.userId}>
                          {m.displayName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Button
                    variant="secondary"
                    disabled={successor === ''}
                    onClick={() => {
                      const chosen = others.find((m) => m.userId === successor)
                      if (chosen) openConfirm({ kind: 'handOver', userId: chosen.userId, name: chosen.displayName })
                    }}
                  >
                    {t('settings.creator.handOver')}
                  </Button>
                </div>
              )}
            </section>
          )}

          {can.deleteRoom && (
            <section className={styles.section} aria-labelledby="settings-delete">
              <h3 id="settings-delete">{t('settings.delete.title')}</h3>
              <p className={styles.hint}>{t('settings.delete.text')}</p>
              <div>
                <Button variant="secondary" onClick={() => openConfirm({ kind: 'delete' })}>
                  {t('settings.delete.button')}
                </Button>
              </div>
            </section>
          )}

          <div className={styles.leave}>
            <Button variant="secondary" onClick={() => openConfirm({ kind: 'leave' })}>
              {t('settings.leave.button')}
            </Button>
            <Button variant="ghost" onClick={onClose}>
              {t('settings.close')}
            </Button>
          </div>
        </div>
      </Dialog>

      {confirm?.kind === 'leave' && (
        <LeaveRoomDialog
          room={room}
          viewer={viewer}
          others={others}
          pending={settings.leave.isPending}
          error={confirmError}
          onLeave={(newCreatorId) => {
            setConfirmError(null)
            settings.leave.mutate(newCreatorId, {
              onSuccess: (result) => leaveTo(result === 'room_deleted' ? 'deleted' : 'left'),
              onError: (error) => setConfirmError(errorText(error)),
            })
          }}
          onMissingSuccessor={() => setConfirmError(t('settings.leave.chooseFirst'))}
          onClose={closeConfirm}
        />
      )}
      {confirm && confirm.kind !== 'leave' && (
        <ConfirmDialog
          title={t(`settings.confirm.${confirm.kind}.title`, {
            name: 'name' in confirm ? confirm.name : room.name,
            room: room.name,
          })}
          confirmLabel={t(`settings.confirm.${confirm.kind}.confirm`)}
          pendingLabel={t('settings.confirm.pending')}
          cancelLabel={t('settings.confirm.cancel')}
          pending={
            settings.remove.isPending || settings.stepDown.isPending || settings.handOver.isPending || settings.deleteRoom.isPending
          }
          error={confirmError}
          onConfirm={onConfirm}
          onClose={closeConfirm}
        >
          <p>{t(`settings.confirm.${confirm.kind}.text`, { name: 'name' in confirm ? confirm.name : room.name })}</p>
        </ConfirmDialog>
      )}
    </>
  )
}

type Settings = ReturnType<typeof useRoomSettings>

function NameSection({ room, settings, onDone }: { room: RoomDetails; settings: Settings; onDone: (text: string) => void }) {
  const { t } = useTranslation('rooms')
  const { t: tCommon } = useTranslation('common')
  const errorText = useRoomErrorText()
  const [name, setName] = useState(room.name)
  const [error, setError] = useState<string | undefined>()
  const unchanged = trimRoomName(name) === room.name

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsed = roomNameSchema.safeParse(name)
    if (!parsed.success) {
      setError(tCommon('apiErrors.invalid_room_name'))
      return
    }
    setError(undefined)
    settings.rename.mutate(parsed.data, {
      onSuccess: (stored) => {
        setName(stored)
        onDone(t('settings.name.saved'))
      },
      onError: (failure) => setError(errorText(failure)),
    })
  }

  return (
    <form noValidate className={styles.section} onSubmit={onSubmit}>
      <TextField
        id="settings-name"
        label={t('settings.name.label')}
        hint={t('create.nameHint')}
        maxLength={ROOM_NAME_MAX * 2}
        autoComplete="off"
        value={name}
        onChange={(event) => setName(event.target.value)}
        error={error}
      />
      <div>
        <Button
          type="submit"
          variant="secondary"
          aria-label={t('settings.name.saveLabel')}
          disabled={unchanged || settings.rename.isPending}
        >
          {settings.rename.isPending ? t('settings.saving') : t('settings.save')}
        </Button>
      </div>
    </form>
  )
}

function LimitSection({
  room,
  editable,
  settings,
  onDone,
}: {
  room: RoomDetails
  editable: boolean
  settings: Settings
  onDone: (text: string) => void
}) {
  const { t } = useTranslation('rooms')
  const { t: tCommon } = useTranslation('common')
  const errorText = useRoomErrorText()
  const [limit, setLimit] = useState(String(room.memberLimit))
  const [error, setError] = useState<string | undefined>()
  const count = room.members.length
  const bounds = limitBounds(count)

  if (!editable) {
    return (
      <section className={styles.section} aria-labelledby="settings-limit">
        <h3 id="settings-limit">{t('settings.limit.label')}</h3>
        <p>{t('settings.limit.readOnly', { limit: room.memberLimit, count })}</p>
      </section>
    )
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsed = memberLimitSchema(count).safeParse(limit.trim() === '' ? Number.NaN : Number(limit))
    if (!parsed.success) {
      const code = parsed.error.issues[0]?.message ?? 'invalid_member_limit'
      setError(tCommon(`apiErrors.${code === 'member_limit_below_count' ? code : 'invalid_member_limit'}`))
      return
    }
    setError(undefined)
    settings.setLimit.mutate(parsed.data, {
      onSuccess: (stored) => onDone(t('settings.limit.saved', { limit: stored })),
      onError: (failure) => setError(errorText(failure)),
    })
  }

  return (
    <form noValidate className={styles.section} onSubmit={onSubmit}>
      <TextField
        id="settings-limit"
        label={t('settings.limit.label')}
        hint={t('settings.limit.hint', { min: bounds.min, max: bounds.max, count })}
        type="number"
        inputMode="numeric"
        min={bounds.min}
        max={bounds.max}
        step={1}
        value={limit}
        onChange={(event) => setLimit(event.target.value)}
        error={error}
      />
      <div>
        <Button
          type="submit"
          variant="secondary"
          aria-label={t('settings.limit.saveLabel')}
          disabled={limit.trim() === String(room.memberLimit) || settings.setLimit.isPending}
        >
          {settings.setLimit.isPending ? t('settings.saving') : t('settings.save')}
        </Button>
      </div>
    </form>
  )
}
