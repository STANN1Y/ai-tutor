import { Link } from 'react-router-dom';
import type { Cover, Course } from '../../lib/types';
import { useI18n } from '../../lib/i18nContext';
import { getLevelInfo, useProgress } from '../../lib/progressContext';
import styles from './shelf.module.css';

const coverColors: Record<Cover, string> = {
  cobalt: 'var(--cover-cobalt)',
  oxblood: 'var(--cover-oxblood)',
  forest: 'var(--cover-forest)',
  ochre: 'var(--cover-ochre)',
};

const coverText: Record<Cover, string> = {
  cobalt: 'var(--cover-ink-light)',
  oxblood: 'var(--cover-ink-light)',
  forest: 'var(--cover-ink-light)',
  ochre: 'var(--cover-ink-dark)',
};

interface BinderCoverProps {
  course: Course;
}

export function BinderCover({ course }: BinderCoverProps) {
  const { t, pick } = useI18n();
  const { getSubjectProgress } = useProgress();
  const completed = course.sections.filter(s => s.state === 'complete').length;
  const total = course.sections.length;
  const marks = course.sections.slice(0, 6);

  const title = pick(course.title, course.titleAr);
  const term = pick(course.term, course.termAr);
  const subj = getSubjectProgress(course.id);
  const level = getLevelInfo(subj.xp).level;

  return (
    <Link
      to={`/c/${course.id}`}
      className={styles.cover}
      style={
        {
          '--cover': coverColors[course.cover],
          '--coverText': coverText[course.cover],
        } as React.CSSProperties
      }
      aria-label={t('binderAria', {
        code: course.code,
        title,
        completed,
        total,
      })}
    >
      <span className={styles.spine} aria-hidden="true" />
      <span className={styles.foreEdge} aria-hidden="true" />
      <div className={styles.labelWindow}>
        <div className={styles.labelTop}>
          <span className={styles.code}>{course.code}</span>
          <span className={styles.subjectLevel}>{t('levelShort', { level })}</span>
        </div>
        <span className={styles.title}>{title}</span>
        {term && <span className={styles.term}>{term}</span>}
      </div>
      <div className={styles.coverFoot}>
        <span className={styles.progressText}>
          {t('ofComplete', { completed, total })}
        </span>
        <div className={styles.marks} aria-hidden="true">
          {marks.map(section => (
            <span
              key={section.id}
              className={`${styles.mark} ${section.state === 'complete' ? styles.markComplete : ''}`}
            />
          ))}
        </div>
      </div>
      <div className={styles.coverBottom} aria-hidden="true" />
    </Link>
  );
}
