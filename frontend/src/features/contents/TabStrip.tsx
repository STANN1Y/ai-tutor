import { Link } from 'react-router-dom';
import type { Section } from '../../lib/types';
import { useI18n } from '../../lib/i18nContext';
import styles from './contents.module.css';

interface TabStripProps {
  courseId: string;
  sections: Section[];
  activeSectionId?: string;
}

export function TabStrip({ courseId, sections, activeSectionId }: TabStripProps) {
  const { t, pick } = useI18n();
  return (
    <nav className={styles.tabStrip} aria-label={t('tabsLabel')}>
      {sections.map((section, index) => {
        const isActive = section.id === activeSectionId;
        const isComplete = section.state === 'complete';
        const title = pick(section.title, section.titleAr);
        return (
          <Link
            key={section.id}
            to={`/c/${courseId}/s/${section.id}`}
            className={[
              styles.tab,
              isActive ? styles.tabActive : '',
              isComplete ? styles.tabComplete : '',
            ]
              .filter(Boolean)
              .join(' ')}
            aria-current={isActive ? 'page' : undefined}
            aria-label={`${t('sectionHeading', { order: index + 1, title })}${
              isComplete ? `, ${t('sectionCompleteStatus')}` : ''
            }`}
            title={`${index + 1}. ${title}`}
          >
            {index + 1}
          </Link>
        );
      })}
    </nav>
  );
}
