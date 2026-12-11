import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import { useI18n } from '../../lib/i18nContext';
import { getLevelInfo, useProgress } from '../../lib/progressContext';
import { TabStrip } from './TabStrip';
import { SectionRow } from './SectionRow';
import { DailyCardBlock } from './DailyCard';
import { Button, SiteControls } from '../../ui';
import styles from './contents.module.css';

export function ContentsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t, pick } = useI18n();
  const { getSubjectProgress } = useProgress();

  const { data: course, isLoading } = useQuery({
    queryKey: ['course', id],
    queryFn: () => api.courses.get(id!),
    enabled: !!id,
  });

  useDocumentTitle(course ? `${course.code} — ${t('brandName')}` : t('brandName'));

  const { data: dailyCard = null } = useQuery({
    queryKey: ['dailyCard', id],
    queryFn: () => api.dailyCard.getToday(id!),
    enabled: !!id,
  });

  if (isLoading) {
    return <p className={styles.loading}>{t('loading')}</p>;
  }

  if (!course) {
    return <p className={styles.missing}>{t('courseNotFound')}</p>;
  }

  const courseTitle = pick(course.title, course.titleAr);
  const sections = [...course.sections].sort((a, b) => a.order - b.order);
  const completed = sections.filter(section => section.state === 'complete').length;
  const nextUp =
    sections.find(section => section.state === 'in-progress') ??
    sections.find(section => section.state === 'not-started');
  const target = nextUp ?? sections[0];
  const allComplete = completed === sections.length && sections.length > 0;

  const subjProgress = getSubjectProgress(course.id);
  const levelInfo = getLevelInfo(subjProgress.xp);

  return (
    <div className={styles.page}>
      <a href="#main" className="skip-link">
        {t('skipToContent')}
      </a>
      <header className={styles.header}>
        <Link to="/" className={styles.back}>
          <svg
            className="flip-rtl"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
          {course.code}
        </Link>
        <div className={styles.headerRight}>
          <Link to={`/c/${course.id}/study`} className={styles.studyLink}>
            {t('studyNav')}
          </Link>
          <Link to={`/c/${course.id}/sources`} className={styles.sourcesLink}>
            {t('sourcesNav')}
          </Link>
          <span className={styles.headerMeta}>
            {sections.length > 0 ? t('ofComplete', { completed, total: sections.length }) : t('noSectionsTitle')}
          </span>
          <SiteControls />
        </div>
      </header>

      <div className={styles.layout}>
        <main id="main" tabIndex={-1} className={styles.content}>
          <div className={styles.titleRow}>
            <div>
              <h1 className={styles.title}>{courseTitle}</h1>
              <p className={styles.intro}>{t('contentsIntro')}</p>
            </div>
            <div className={styles.studyLauncher}>
              <Button variant="secondary" size="sm" onClick={() => navigate(`/c/${course.id}/study`)}>
                {t('openStudyStudio')}
              </Button>
            </div>
          </div>

          {sections.length > 0 ? (
            <>
              <nav className={styles.toc} aria-label={t('tocLabel')}>
                {sections.map((section, index) => (
                  <SectionRow
                    key={section.id}
                    courseId={course.id}
                    section={section}
                    index={index}
                    isNextUp={!allComplete && section.id === nextUp?.id}
                  />
                ))}
              </nav>

              <section className={styles.progressBlock} aria-labelledby="progress-title">
                <div className={styles.progressHead}>
                  <h2 className={styles.progressTitle} id="progress-title">
                    {t('progressTitle')}
                  </h2>
                  <span className={styles.progressMeta}>
                    {t('ofComplete', { completed, total: sections.length })}
                  </span>
                </div>

                <div className={styles.levelPanel}>
                  <div className={styles.levelRow}>
                    <span className={styles.levelBadge}>
                      {t('subjectLevelLabel', { level: levelInfo.level })}
                    </span>
                    <span className={styles.levelXpText}>
                      {t('xpToNext', {
                        xp: levelInfo.intoLevel,
                        needed: levelInfo.needed,
                        next: levelInfo.nextLevel,
                      })}
                    </span>
                  </div>
                  <div
                    className={styles.xpTrack}
                    role="progressbar"
                    aria-valuenow={levelInfo.intoLevel}
                    aria-valuemin={0}
                    aria-valuemax={levelInfo.needed}
                    aria-label={t('subjectLevelLabel', { level: levelInfo.level })}
                  >
                    <div className={styles.xpFill} style={{ width: `${levelInfo.pct}%` }} />
                  </div>
                </div>

                <div className={styles.progressActions}>
                  <Button
                    className={styles.progressButton}
                    onClick={() => target && navigate(`/c/${course.id}/s/${target.id}`)}
                    disabled={!target}
                  >
                    {allComplete
                      ? t('reviewFromStart')
                      : nextUp
                        ? t('continueAt', { title: pick(nextUp.title, nextUp.titleAr) })
                        : t('openCourse')}
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => navigate(`/c/${course.id}/study`)}
                  >
                    {t('openStudyStudio')}
                  </Button>
                </div>
              </section>

              <DailyCardBlock courseId={course.id} card={dailyCard} />
            </>
          ) : (
            <section className={styles.emptyToc} aria-labelledby="empty-toc-title">
              <h2 className={styles.emptyTocTitle} id="empty-toc-title">
                {t('noSectionsTitle')}
              </h2>
              <p className={styles.emptyTocText}>{t('noSectionsText')}</p>
              <div className={styles.emptyActions}>
                <Button onClick={() => navigate(`/c/${course.id}/sources`)}>
                  {t('addReadingsBtn')}
                </Button>
                <Button variant="secondary" onClick={() => navigate(`/c/${course.id}/study`)}>
                  {t('openStudyStudio')}
                </Button>
              </div>
            </section>
          )}
        </main>

        {sections.length > 0 && (
          <TabStrip courseId={course.id} sections={sections} activeSectionId={target?.id} />
        )}
      </div>
    </div>
  );
}
