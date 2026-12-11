import { Link } from 'react-router-dom';
import { useI18n } from '../lib/i18nContext';
import { useTheme } from '../lib/themeContext';
import { getLevelInfo, useProgress } from '../lib/progressContext';
import styles from './ui.module.css';

interface SiteControlsProps {
  showProgressLink?: boolean;
}

export function SiteControls({ showProgressLink = true }: SiteControlsProps) {
  const { lang, toggleLang, t } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const { progress } = useProgress();
  const levelInfo = getLevelInfo(progress.totalXp);

  return (
    <div className={styles.siteControls}>
      {showProgressLink && (
        <Link to="/progress" className={styles.progressLink}>
          <span>{t('progressNav')}</span>
          <span className={styles.levelPill}>{t('levelShort', { level: levelInfo.level })}</span>
        </Link>
      )}

      <button
        type="button"
        className={styles.controlButton}
        onClick={toggleLang}
        aria-label={`${t('languageLabel')}: ${lang === 'en' ? t('switchToArabic') : t('switchToEnglish')}`}
      >
        <span aria-hidden="true">{lang === 'en' ? 'العربية' : 'English'}</span>
      </button>

      <button
        type="button"
        className={styles.controlButton}
        onClick={toggleTheme}
        aria-pressed={theme === 'dark'}
        aria-label={`${t('themeLabel')}: ${theme === 'light' ? t('darkMode') : t('lightMode')}`}
      >
        {theme === 'light' ? (
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z" />
          </svg>
        ) : (
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
          </svg>
        )}
        <span>{theme === 'light' ? t('darkMode') : t('lightMode')}</span>
      </button>
    </div>
  );
}
