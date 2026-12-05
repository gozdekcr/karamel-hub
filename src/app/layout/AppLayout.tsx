import { useTranslation } from 'react-i18next'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { signOut } from '@/data/auth/auth'
import { useRoomChannels } from '@/data/realtime/roomChannels'
import { useUserChannel } from '@/data/realtime/useUserChannel'
import { SavedLanguage } from '@/features/settings/SavedLanguage'
import { PomodoroAutoBreak } from '@/features/timer/PomodoroAutoBreak'
import { TimerStrip } from '@/features/timer/TimerStrip'
import { Button } from '@/shared/ui/Button'
import { useSessionUserId } from '@/app/sessionContext'
import styles from './AppLayout.module.css'
import { MenuIcon } from './MenuIcon'
import { MENU_ITEMS } from './menu'

// The signed-in layout (UI_UX.md §1): a fixed left menu with Karamel above it, and the
// page content with the timer strip on top. Karamel is a static image until dressing
// comes in Phase 4. PomodoroAutoBreak stores the Pomodoro break on every page (P1-12);
// SavedLanguage switches to the language saved in Settings (P1-13). The user's own Realtime
// channel stays open on every signed-in page (task 055; ADR-0040), and so does one channel per
// room with Presence, chat and memberships (task 057, Q1 (a)).
export function AppLayout() {
  const { t } = useTranslation('common')
  const userId = useSessionUserId()
  useUserChannel(userId)
  useRoomChannels(userId)
  const { pathname } = useLocation()

  return (
    <div className={styles.outer}>
      <div className={styles.app}>
        <nav className={styles.menu} aria-label={t('menu.label')}>
          <Link to="/" className={styles.brand}>
            {t('brand.first')}
            <span className={styles.brandAccent}>{t('brand.second')}</span>
          </Link>

          <Link to="/karamel" className={styles.karamel}>
            <img src="/art/cats/karamel.png" alt={t('karamel.imageAlt')} width={128} height={128} />
            <span className={styles.karamelName}>{t('karamel.name')}</span>
            <span className={styles.karamelAction}>{t('karamel.dressUp')}</span>
          </Link>

          <ul className={styles.items}>
            {MENU_ITEMS.map((item) => (
              <li key={item.key}>
                <NavLink to={item.path} end className={styles.item}>
                  <MenuIcon name={item.key} />
                  {t(`menu.${item.key}`)}
                </NavLink>
              </li>
            ))}
          </ul>

          <Button variant="ghost" className={styles.signOut} onClick={() => void signOut()}>
            <MenuIcon name="signOut" />
            {t('signOut')}
          </Button>
        </nav>

        <PomodoroAutoBreak />
        <SavedLanguage />
        <div className={styles.content}>
          {/* Not on Home: the timer card there shows the same thing (UI_UX.md §1, #74). */}
          {pathname !== '/' && <TimerStrip />}
          <Outlet />
        </div>
      </div>
    </div>
  )
}
