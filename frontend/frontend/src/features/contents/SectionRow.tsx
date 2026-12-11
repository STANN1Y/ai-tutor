import { Link } from 'react-router-dom';
import type { Section } from '../../lib/types';
import { useI18n } from '../../lib/i18nContext';
import styles from './contents.module.css';

interface SectionRowProps {
  courseId: string;
  section: Section;
  index: number;
  isNextUp: boolean;
}

export function SectionRow({ courseId, section, index, isNextUp }: SectionRowProps) {
  const { t, pick } = useI18n();
  const isComplete = section.state === 'complete';
  const title = pick(section.title, section.titleAr);

  return (
    <Link
      to={`/c/${courseId}/s/${section.id}`}
      className={[
        styles.row,
        isComplete ? styles.rowComplete : '',
        isNextUp ? styles.rowNext : '',
      ]
        .filter(Boolean)
        .join(' ')}
      aria-label={`${t('sectionHeading', { order: index + 1, title })}${
        isComplete ? `, ${t('sectionCompleteStatus')}` : isNextUp ? `, ${t('sectionNextStatus')}` : ''
      }`}
    >
      <span className={styles.number}>{index + 1}</span>
      <span className={styles.rowMain}>
        <span className={styles.rowTitle}>{title}</span>
        {isComplete && <span className={styles.completeLabel}>{t('completeLabel')}</span>}
        {!isComplete && isNextUp && <span className={styles.nextLabel}>{t('nextUpLabel')}</span>}
      </span>
      {isComplete ? (
        <svg className={styles.check} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
          <polyline points="20 6 9 17 4 12" />
        </svg>
      ) : (
        <span aria-hidden="true" />
      )}
    </Link>
  );
}
