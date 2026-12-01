import { useTranslation } from 'react-i18next'
import { SUPPORTED_LANGUAGES } from '@/domain/language/language'
import styles from './AuthPage.module.css'

// TR/EN switch before sign-in (UI_UX.md §2.1). The chosen language is sent at sign-up and
// saved in user_settings; before that it lives only in this tab.
export function LanguageSwitch() {
  const { t, i18n } = useTranslation(['auth', 'common'])
  return (
    <nav aria-label={t('auth:language.label')} className={styles.languages}>
      {SUPPORTED_LANGUAGES.map((language) => (
        <button
          key={language}
          type="button"
          lang={language}
          className={styles.language}
          aria-pressed={i18n.resolvedLanguage === language}
          onClick={() => void i18n.changeLanguage(language)}
        >
          {t(`common:languages.${language}`)}
        </button>
      ))}
    </nav>
  )
}
