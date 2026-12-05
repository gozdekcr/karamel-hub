import { useId, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useRoomChat } from '@/data/rooms/useRoomChat'
import {
  arrivedFromOthers,
  chatAuthor,
  isSendable,
  MESSAGE_MAX,
  messageLength,
  withDaySeparators,
  type ChatMessage,
} from '@/domain/rooms/chatLog'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { ErrorIcon } from '@/shared/ui/ErrorIcon'
import styles from './RoomPage.module.css'

// Room chat (UI_UX.md §2.6; report 047 §3.3; task 057). The latest 50 messages, "Load older"
// for more (U12). The log is a focusable scroll region with role="log" and its own live
// announcements switched off (Q6 (a)): a separate polite region speaks only new messages from
// others (U11), never the user's own nor the older ones loaded on request. When the user has
// scrolled up, new messages do not move the view; "↓ New messages" appears. Messages are
// plain text (X1). Times and day separators use Intl in the saved timezone (U8, display only).

const BOTTOM_SLACK_PX = 24

type Props = {
  roomId: string
  viewerId: string
  /** Display names of the room's current members (Q3 (a): anyone else is "Former member"). */
  names: ReadonlyMap<string, string>
  timeZone: string
  /** Today in the saved timezone (get_today), for the "Today" separator. */
  today: string
}

export function RoomChat({ roomId, viewerId, names, timeZone, today }: Props) {
  const { t, i18n } = useTranslation('rooms')
  const { query, messages, send } = useRoomChat(roomId)
  const [text, setText] = useState('')
  const [sendFailed, setSendFailed] = useState(false)
  const [showNew, setShowNew] = useState(false)
  const [spoken, setSpoken] = useState<{ n: number; text: string }>({ n: 0, text: '' })
  const logRef = useRef<HTMLDivElement>(null)
  const atBottom = useRef(true)
  const stickNext = useRef(false)
  const heightBeforeOlder = useRef<number | null>(null)
  const seen = useRef<{ ids: Set<string>; newest: number | null } | null>(null)
  const fieldId = useId()

  const authorOf = (message: ChatMessage) => {
    const kind = chatAuthor(message.userId, viewerId, new Set(names.keys()))
    if (kind === 'you') return t('chat.you')
    if (kind === 'former') return t('chat.former')
    return names.get(message.userId) ?? t('chat.former')
  }

  // The labels of the latest render, for the effect below (it runs on new messages only).
  const labelOf = useRef(authorOf)
  useLayoutEffect(() => {
    labelOf.current = authorOf
  })

  // After the messages change: keep the reading position, follow new ones when at the bottom,
  // announce others' new ones.
  useLayoutEffect(() => {
    const log = logRef.current
    if (!messages || !log) return
    const before = seen.current
    if (heightBeforeOlder.current !== null) {
      log.scrollTop += log.scrollHeight - heightBeforeOlder.current
      heightBeforeOlder.current = null
    } else if (before === null || atBottom.current || stickNext.current) {
      log.scrollTop = log.scrollHeight
    }
    stickNext.current = false
    if (before !== null) {
      const arrived = arrivedFromOthers(messages, before.ids, before.newest, viewerId)
      if (arrived.length > 0) {
        if (!atBottom.current) setShowNew(true)
        const text = arrived.map((m) => `${labelOf.current(m)}: ${m.body}`).join('\n')
        setSpoken((s) => ({ n: s.n + 1, text }))
      }
    }
    seen.current = {
      ids: new Set(messages.map((m) => m.id)),
      newest: messages.length ? Math.max(...messages.map((m) => m.createdAt)) : (before?.newest ?? 0),
    }
  }, [messages, viewerId])

  const onScroll = () => {
    const log = logRef.current
    if (!log) return
    atBottom.current = log.scrollHeight - log.scrollTop - log.clientHeight < BOTTOM_SLACK_PX
    if (atBottom.current) setShowNew(false)
  }

  const toBottom = () => {
    const log = logRef.current
    if (log) log.scrollTop = log.scrollHeight
    atBottom.current = true
    setShowNew(false)
  }

  const loadOlder = () => {
    heightBeforeOlder.current = logRef.current?.scrollHeight ?? null
    void query.fetchNextPage()
  }

  const length = messageLength(text)
  const tooLong = length > MESSAGE_MAX
  const sendable = isSendable(text)

  const submit = (event?: FormEvent) => {
    event?.preventDefault()
    if (!sendable || send.isPending) return
    setSendFailed(false)
    stickNext.current = true
    send.mutate(text, {
      onSuccess: () => setText(''),
      onError: () => {
        stickNext.current = false
        setSendFailed(true)
      },
    })
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      submit()
    }
  }

  const locale = i18n.language
  const timeOf = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', timeZone })
  const dayOf = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone })

  let log
  if (query.isError && !messages) {
    log = (
      <>
        <p role="alert">{t('chat.loadFailed')}</p>
        <div>
          <Button variant="secondary" onClick={() => void query.refetch()}>
            {t('retry')}
          </Button>
        </div>
      </>
    )
  } else if (!messages) {
    log = <p role="status">{t('loading')}</p>
  } else if (messages.length === 0) {
    log = <p className={styles.chatEmpty}>{t('chat.empty')}</p>
  } else {
    log = (
      <>
        {query.hasNextPage && (
          <div className={styles.loadOlder}>
            <Button variant="ghost" onClick={loadOlder} disabled={query.isFetchingNextPage}>
              {query.isFetchingNextPage ? t('chat.loadingOlder') : t('chat.loadOlder')}
            </Button>
          </div>
        )}
        <ol className={styles.messages}>
          {withDaySeparators(messages, timeZone).map((item) =>
            item.kind === 'day' ? (
              <li key={`day-${item.day}`} className={styles.daySeparator}>
                <span>{item.day === today ? t('chat.today') : dayOf.format(item.at)}</span>
              </li>
            ) : (
              <li key={item.message.id} className={styles.message}>
                <span className={styles.messageHead}>
                  <span className={styles.author}>{authorOf(item.message)}</span>
                  <time dateTime={new Date(item.message.createdAt).toISOString()}>
                    {timeOf.format(item.message.createdAt)}
                  </time>
                </span>
                <span className={styles.body}>{item.message.body}</span>
              </li>
            ),
          )}
        </ol>
      </>
    )
  }

  return (
    <Card title={t('chat.title')}>
      <div className={styles.chat}>
        <div
          ref={logRef}
          className={styles.log}
          role="log"
          aria-label={t('chat.log')}
          aria-live="off"
          tabIndex={0}
          onScroll={onScroll}
        >
          {log}
        </div>
        {showNew && (
          <div className={styles.newMessages}>
            <Button variant="secondary" onClick={toBottom}>
              {t('chat.newMessages')}
            </Button>
          </div>
        )}
        <span role="status" className={styles.srOnly} data-testid="chat-announcer">
          {spoken.text && <span key={spoken.n}>{spoken.text}</span>}
        </span>
        <form className={styles.chatForm} onSubmit={submit}>
          <label htmlFor={fieldId} className={styles.fieldLabel}>
            {t('chat.message')}
          </label>
          <textarea
            id={fieldId}
            className={styles.textarea}
            rows={2}
            value={text}
            aria-invalid={tooLong || undefined}
            aria-describedby={`${fieldId}-count ${fieldId}-hint${tooLong ? ` ${fieldId}-error` : ''}`}
            onChange={(event) => {
              setText(event.target.value)
              setSendFailed(false)
            }}
            onKeyDown={onKeyDown}
          />
          <div className={styles.chatFooter}>
            <small id={`${fieldId}-count`} className={styles.hint}>
              {t('chat.counter', { count: length, max: MESSAGE_MAX })}
            </small>
            <small id={`${fieldId}-hint`} className={styles.hint}>
              {t('chat.keys')}
            </small>
            <Button type="submit" disabled={!sendable || send.isPending}>
              {send.isPending ? t('chat.sending') : t('chat.send')}
            </Button>
          </div>
          {tooLong && (
            <small id={`${fieldId}-error`} className={styles.error} role="alert">
              <ErrorIcon />
              {t('chat.tooLong', { max: MESSAGE_MAX })}
            </small>
          )}
          {sendFailed && (
            <p className={styles.error} role="alert">
              <ErrorIcon />
              {t('chat.sendFailed')}
            </p>
          )}
        </form>
      </div>
    </Card>
  )
}
