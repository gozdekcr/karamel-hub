import { useId, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  isAuthErrorCode,
  usernameSchema,
  USERNAME_MAX,
  USERNAME_MIN,
  type AuthErrorCode,
} from '@/data/auth/authSchemas'
import { useUsernameAvailability } from '@/data/auth/useUsernameAvailability'
import { useMySettings } from '@/data/settings/useMySettings'
import { settingsErrorCodeOf } from '@/data/settings/settingsErrors'
import {
  DAILY_GOAL_MAX,
  DISPLAY_NAME_MAX,
  displayNameErrorCode,
  displayNameSchema,
  goalErrorCodes,
  goalsFormSchema,
  WEEKLY_GOAL_MAX,
  type GoalFields,
  type MySettings,
  type SettingsErrorCode,
} from '@/data/settings/settingsSchemas'
import { fromMinutes } from '@/domain/goals/goalTime'
import { SUPPORTED_LANGUAGES } from '@/domain/language/language'
import { browserTimezones, timezoneOptions } from '@/domain/timezone/timezone'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { ErrorIcon } from '@/shared/ui/ErrorIcon'
import { Page } from '@/shared/ui/Page'
import { TextField } from '@/shared/ui/TextField'
import styles from './SettingsPage.module.css'
import { useSettingsWrites } from './useSettings'

// Settings (P1-13, P2-03; UI_UX.md §2.9): username, display name, language, timezone, daily and
// weekly goals. Each card saves on its own; the database checks every value again.
export function SettingsPage() {
  const { t } = useTranslation(['settings', 'common'])
  const settings = useMySettings()

  return (
    <Page title={t('common:menu.settings')}>
      {settings.isError && <ErrorLine>{t('settings:loadFailed')}</ErrorLine>}
      {settings.data && (
        <div className={styles.grid}>
          <ProfileCard saved={settings.data} />
          <LanguageCard saved={settings.data} />
          <TimezoneCard saved={settings.data} />
          <GoalsCard saved={settings.data} />
        </div>
      )}
    </Page>
  )
}

function ErrorLine({ children }: { children: string }) {
  return (
    <p className={styles.error} role="alert">
      <ErrorIcon />
      {children}
    </p>
  )
}

function useSettingsErrorText() {
  const { t } = useTranslation(['settings', 'auth'])
  return (code: SettingsErrorCode | AuthErrorCode | null): string | undefined => {
    if (!code) return undefined
    switch (code) {
      case 'displayNameRequired':
      case 'displayNameTooLong':
      case 'usernameTaken':
      case 'timezoneInvalid':
      case 'goalNotNumber':
      case 'goalMinutesTooLarge':
      case 'goalTooSmall':
      case 'goalTooLarge': // the Goals card passes the hours itself (goalErrorText)
      case 'unknown':
        return t(`settings:errors.${code}`, { max: DISPLAY_NAME_MAX })
      default:
        // Username format errors: the sign-up texts (same rules, ADR-0033).
        return t(`auth:errors.${code}`, { min: USERNAME_MIN, max: USERNAME_MAX })
    }
  }
}

// Profile: username and display name -------------------------------------------------------

/** The sign-up rule a username breaks, as an auth error code (ADR-0033). */
function firstUsernameError(message: string | undefined): AuthErrorCode {
  return message && isAuthErrorCode(message) ? message : 'unknown'
}

function ProfileCard({ saved }: { saved: MySettings }) {
  const { t } = useTranslation('settings')
  const errorText = useSettingsErrorText()
  const { profile } = useSettingsWrites()
  const [username, setUsername] = useState(saved.username)
  const [displayName, setDisplayName] = useState(saved.displayName)
  const [usernameError, setUsernameError] = useState<AuthErrorCode | SettingsErrorCode | null>(null)
  const [displayNameError, setDisplayNameError] = useState<SettingsErrorCode | null>(null)
  const [formError, setFormError] = useState<SettingsErrorCode | null>(null)
  const [done, setDone] = useState(false)
  const check = useUsernameAvailability(username, saved.username)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setDone(false)
    setFormError(null)
    const parsedUsername = usernameSchema.safeParse(username)
    const parsedDisplayName = displayNameSchema.safeParse(displayName)
    const nextUsernameError = !parsedUsername.success
      ? firstUsernameError(parsedUsername.error.issues[0]?.message)
      : check === 'taken'
        ? 'usernameTaken'
        : null
    const nextDisplayNameError = parsedDisplayName.success
      ? null
      : displayNameErrorCode(parsedDisplayName.error)
    setUsernameError(nextUsernameError)
    setDisplayNameError(nextDisplayNameError)
    if (nextUsernameError || nextDisplayNameError || !parsedUsername.success || !parsedDisplayName.success) {
      return
    }

    const nextUsername = parsedUsername.data
    const nextDisplayName = parsedDisplayName.data
    const changes = {
      ...(nextUsername !== saved.username && { username: nextUsername }),
      ...(nextDisplayName !== saved.displayName && { displayName: nextDisplayName }),
    }
    profile.mutate([changes], {
      onSuccess: () => {
        // The fields show what was stored: trimmed, the username lower-cased.
        setUsername(nextUsername)
        setDisplayName(nextDisplayName)
        setDone(true)
      },
      onError: (error) => {
        const code = settingsErrorCodeOf(error)
        if (code === 'usernameTaken') setUsernameError(code)
        else setFormError(code)
      },
    })
  }

  const usernameStatus =
    check === 'idle' || usernameError ? undefined : t(`profile.usernameStatus.${check}`)

  return (
    <Card title={t('profile.title')}>
      <form noValidate className={styles.form} onSubmit={submit}>
        <TextField
          id="settings-username"
          label={t('profile.username')}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          hint={t('profile.usernameHint', { min: USERNAME_MIN, max: USERNAME_MAX })}
          value={username}
          onChange={(event) => {
            setUsername(event.target.value)
            setUsernameError(null)
            setDone(false)
          }}
          status={usernameStatus}
          error={errorText(usernameError)}
        />
        <TextField
          id="settings-display-name"
          label={t('profile.displayName')}
          autoComplete="nickname"
          // Counted like the database: after trimming (UI_UX.md §5).
          hint={t('profile.displayNameHint', {
            count: displayName.trim().length,
            max: DISPLAY_NAME_MAX,
          })}
          value={displayName}
          onChange={(event) => {
            setDisplayName(event.target.value)
            setDisplayNameError(null)
            setDone(false)
          }}
          error={errorText(displayNameError)}
        />
        {formError && <ErrorLine>{errorText(formError) ?? ''}</ErrorLine>}
        <div className={styles.buttons}>
          <Button type="submit" disabled={profile.isPending}>
            {t('profile.save')}
          </Button>
          <p role="status" className={styles.saved}>
            {done ? t('profile.saved') : ''}
          </p>
        </div>
      </form>
    </Card>
  )
}

// Language ----------------------------------------------------------------------------------

function LanguageCard({ saved }: { saved: MySettings }) {
  const { t } = useTranslation(['settings', 'common'])
  const errorText = useSettingsErrorText()
  const { language } = useSettingsWrites()

  return (
    <Card title={t('settings:language.title')}>
      {/* Saved at once on click; the whole app switches when the database has it. */}
      <div role="group" aria-label={t('settings:language.label')} className={styles.choices}>
        {SUPPORTED_LANGUAGES.map((option) => (
          <Button
            key={option}
            variant={saved.language === option ? 'primary' : 'secondary'}
            lang={option}
            aria-pressed={saved.language === option}
            disabled={language.isPending}
            onClick={() => {
              if (option !== saved.language) language.mutate(option)
            }}
          >
            {t(`common:languages.${option}`)}
          </Button>
        ))}
      </div>
      {language.isError && (
        <ErrorLine>{errorText(settingsErrorCodeOf(language.error)) ?? ''}</ErrorLine>
      )}
      <p role="status" className={styles.saved}>
        {language.isSuccess ? t('settings:language.saved') : ''}
      </p>
    </Card>
  )
}

// Timezone ----------------------------------------------------------------------------------

function TimezoneCard({ saved }: { saved: MySettings }) {
  const { t } = useTranslation('settings')
  const errorText = useSettingsErrorText()
  const { timezone } = useSettingsWrites()
  const [value, setValue] = useState(saved.timezone)
  const [done, setDone] = useState(false)
  const selectId = useId()
  const noteId = useId()
  const options = timezoneOptions(browserTimezones(), saved.timezone)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setDone(false)
    if (value === saved.timezone) {
      setDone(true)
      return
    }
    timezone.mutate([value], { onSuccess: () => setDone(true) })
  }

  return (
    <Card title={t('timezone.title')}>
      <form noValidate className={styles.form} onSubmit={submit}>
        <div className={styles.selectField}>
          <label htmlFor={selectId}>{t('timezone.label')}</label>
          <select
            id={selectId}
            value={value}
            aria-describedby={noteId}
            onChange={(event) => {
              setValue(event.target.value)
              setDone(false)
              timezone.reset()
            }}
          >
            {options.map((name) => (
              <option key={name} value={name}>
                {name.replaceAll('_', ' ')}
              </option>
            ))}
          </select>
          {/* UI_UX.md §2.9: past days are re-evaluated with the new timezone (#56). */}
          <small id={noteId} className={styles.note}>
            {t('timezone.note')}
          </small>
        </div>
        {timezone.isError && (
          <ErrorLine>{errorText(settingsErrorCodeOf(timezone.error)) ?? ''}</ErrorLine>
        )}
        <div className={styles.buttons}>
          <Button type="submit" disabled={timezone.isPending}>
            {t('timezone.save')}
          </Button>
          <p role="status" className={styles.saved}>
            {done ? t('timezone.saved') : ''}
          </p>
        </div>
      </form>
    </Card>
  )
}

// Goals (P2-03) -------------------------------------------------------------------------------

/** A stored goal in the form's fields; no goal = both empty. */
function goalFields(minutes: number | null): GoalFields {
  if (minutes === null) return { hours: '', minutes: '' }
  const split = fromMinutes(minutes)
  return { hours: String(split.hours), minutes: String(split.minutes) }
}

function GoalsCard({ saved }: { saved: MySettings }) {
  const { t } = useTranslation('settings')
  const errorText = useSettingsErrorText()
  const { goals } = useSettingsWrites()
  const [daily, setDaily] = useState(() => goalFields(saved.dailyGoalMinutes))
  const [weekly, setWeekly] = useState(() => goalFields(saved.weeklyGoalMinutes))
  const [errors, setErrors] = useState<{ daily: SettingsErrorCode | null; weekly: SettingsErrorCode | null }>({
    daily: null,
    weekly: null,
  })
  const [done, setDone] = useState(false)
  const noteId = useId()

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setDone(false)
    goals.reset()
    const parsed = goalsFormSchema.safeParse({ daily, weekly })
    if (!parsed.success) {
      setErrors(goalErrorCodes(parsed.error))
      return
    }
    setErrors({ daily: null, weekly: null })
    goals.mutate([parsed.data], {
      onSuccess: () => {
        // The fields show what was stored (e.g. "2" and "" → 2 h 0 min; empty = no goal).
        setDaily(goalFields(parsed.data.daily))
        setWeekly(goalFields(parsed.data.weekly))
        setDone(true)
      },
    })
  }

  return (
    <Card title={t('goals.title')}>
      <form noValidate className={styles.form} onSubmit={submit} aria-describedby={noteId}>
        <GoalFieldset
          id="settings-daily-goal"
          legend={t('goals.daily')}
          maxMinutes={DAILY_GOAL_MAX}
          value={daily}
          error={errors.daily}
          onChange={(next) => {
            setDaily(next)
            setErrors((current) => ({ ...current, daily: null }))
            setDone(false)
          }}
        />
        <GoalFieldset
          id="settings-weekly-goal"
          legend={t('goals.weekly')}
          maxMinutes={WEEKLY_GOAL_MAX}
          value={weekly}
          error={errors.weekly}
          onChange={(next) => {
            setWeekly(next)
            setErrors((current) => ({ ...current, weekly: null }))
            setDone(false)
          }}
        />
        {/* UI_UX.md §2.9: changing a goal changes how past days look (ADR-0025). */}
        <small id={noteId} className={styles.note}>
          {t('goals.note')}
        </small>
        {goals.isError && <ErrorLine>{errorText(settingsErrorCodeOf(goals.error)) ?? ''}</ErrorLine>}
        <div className={styles.buttons}>
          <Button type="submit" disabled={goals.isPending}>
            {t('goals.save')}
          </Button>
          <p role="status" className={styles.saved}>
            {done ? t('goals.saved') : ''}
          </p>
        </div>
      </form>
    </Card>
  )
}

/** One goal: a group with an hours and a minutes field, its limit and its error. */
function GoalFieldset({
  id,
  legend,
  maxMinutes,
  value,
  error,
  onChange,
}: {
  id: string
  legend: string
  maxMinutes: number
  value: GoalFields
  error: SettingsErrorCode | null
  onChange: (next: GoalFields) => void
}) {
  const { t } = useTranslation('settings')
  const hours = maxMinutes / 60
  const limitId = `${id}-limit`
  const errorId = `${id}-error`
  // The limit and the error describe both fields of the group.
  const describedBy = error ? `${limitId} ${errorId}` : limitId
  const invalid = error ? true : undefined

  return (
    <fieldset className={styles.goal}>
      <legend className={styles.goalLegend}>{legend}</legend>
      <div className={styles.goalFields}>
        <TextField
          id={`${id}-hours`}
          label={t('goals.hours')}
          inputMode="numeric"
          autoComplete="off"
          value={value.hours}
          aria-invalid={invalid}
          aria-describedby={describedBy}
          onChange={(event) => onChange({ ...value, hours: event.target.value })}
        />
        <TextField
          id={`${id}-minutes`}
          label={t('goals.minutes')}
          inputMode="numeric"
          autoComplete="off"
          value={value.minutes}
          aria-invalid={invalid}
          aria-describedby={describedBy}
          onChange={(event) => onChange({ ...value, minutes: event.target.value })}
        />
      </div>
      <small id={limitId} className={styles.note}>
        {t('goals.limit', { hours })}
      </small>
      {error && (
        <p id={errorId} className={styles.error} role="alert">
          <ErrorIcon />
          {t(`errors.${error}`, { hours, max: DISPLAY_NAME_MAX })}
        </p>
      )}
    </fieldset>
  )
}
