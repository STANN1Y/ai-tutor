import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import { useI18n } from '../../lib/i18nContext';
import type { Citation, StudyScope } from '../../lib/types';
import { Button, SiteControls } from '../../ui';
import { SourceDrawer } from '../worksheet/WorksheetPage';
import { SummariesPanel } from './SummariesPanel';
import { QuizPanel } from './QuizPanel';
import { DuelGamePanel } from './DuelGamePanel';
import styles from './study.module.css';

type StudyModeTab = 'summaries' | 'quiz' | 'game';

export function StudyPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t, pick } = useI18n();

  const [activeTab, setActiveTab] = useState<StudyModeTab>('summaries');
  const [scopeOverride, setScopeOverride] = useState<StudyScope | null>(null);
  const [activeCitation, setActiveCitation] = useState<Citation | null>(null);

  const { data: course, isLoading: courseLoading } = useQuery({
    queryKey: ['course', id],
    queryFn: () => api.courses.get(id!),
    enabled: !!id,
  });

  const { data: sources = [], isLoading: sourcesLoading } = useQuery({
    queryKey: ['sources', id],
    queryFn: () => api.courses.listSources(id!),
    enabled: !!id,
  });

  useDocumentTitle(
    course
      ? `${t('studyTitle')} — ${course.code} — ${t('brandName')}`
      : `${t('studyTitle')} — ${t('brandName')}`
  );

  const defaultScope = useMemo<StudyScope>(
    () => ({
      sectionIds: course?.sections.map(s => s.id) ?? [],
      sourceIds: sources.map(s => s.id),
      chapterIds: sources.flatMap(s => s.chapters?.map(c => c.id) ?? []),
    }),
    [course, sources]
  );

  const scope = scopeOverride ?? defaultScope;

  const toggleItem = (key: keyof StudyScope, itemId: string) => {
    setScopeOverride(prev => {
      const base = prev ?? defaultScope;
      const exists = base[key].includes(itemId);
      return {
        ...base,
        [key]: exists ? base[key].filter(x => x !== itemId) : [...base[key], itemId],
      };
    });
  };

  const selectAll = () => {
    setScopeOverride(defaultScope);
  };

  const clearAll = () => {
    setScopeOverride({ sectionIds: [], sourceIds: [], chapterIds: [] });
  };

  if (courseLoading || sourcesLoading) {
    return <p className={styles.loading}>{t('loading')}</p>;
  }

  if (!course) {
    return <p className={styles.missing}>{t('courseNotFound')}</p>;
  }

  const hasMaterial = course.sections.length > 0 || sources.length > 0;
  const hasScope =
    scope.sectionIds.length > 0 || scope.sourceIds.length > 0 || scope.chapterIds.length > 0;

  return (
    <div className={styles.page}>
      <a href="#main" className="skip-link">
        {t('skipToContent')}
      </a>
      <header className={styles.header}>
        <Link to={`/c/${course.id}`} className={styles.back}>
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
          <Link to={`/c/${course.id}/sources`} className={styles.sourcesLink}>
            {t('sourcesNav')}
          </Link>
          <SiteControls />
        </div>
      </header>

      <main id="main" tabIndex={-1} className={styles.main}>
        <div className={styles.hero}>
          <h1 className={styles.title}>{t('studyTitle')}</h1>
          <p className={styles.subtitle}>{t('studySubtitle')}</p>
        </div>

        {!hasMaterial ? (
          <section className={styles.emptyStudy}>
            <p className={styles.emptyNotice}>{t('noSourcesForStudy')}</p>
            <Button onClick={() => navigate(`/c/${course.id}/sources`)}>
              {t('addReadingsBtn')}
            </Button>
          </section>
        ) : (
          <div className={styles.workspace}>
            {/* Scope Selector */}
            <aside className={styles.scopeSidebar} aria-labelledby="scope-heading">
              <div className={styles.scopeHead}>
                <h2 className={styles.scopeTitle} id="scope-heading">
                  {t('scopeHeading')}
                </h2>
                <div className={styles.scopeTools}>
                  <button type="button" className={styles.scopeToolBtn} onClick={selectAll}>
                    {t('scopeSelectAll')}
                  </button>
                  <button type="button" className={styles.scopeToolBtn} onClick={clearAll}>
                    {t('scopeClear')}
                  </button>
                </div>
              </div>

              <p className={styles.scopeSummary}>
                {t('scopeSummary', {
                  sections: scope.sectionIds.length,
                  sources: scope.sourceIds.length + scope.chapterIds.length,
                })}
              </p>

              {course.sections.length > 0 && (
                <div className={styles.scopeGroup}>
                  <h3 className={styles.scopeGroupTitle}>{t('scopeSectionsLabel')}</h3>
                  <ul className={styles.scopeList}>
                    {course.sections.map(sec => (
                      <li key={sec.id}>
                        <label className={styles.scopeCheck}>
                          <input
                            type="checkbox"
                            checked={scope.sectionIds.includes(sec.id)}
                            onChange={() => toggleItem('sectionIds', sec.id)}
                          />
                          <span>
                            {sec.order}. {pick(sec.title, sec.titleAr)}
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {sources.length > 0 && (
                <div className={styles.scopeGroup}>
                  <h3 className={styles.scopeGroupTitle}>{t('scopeSourcesLabel')}</h3>
                  <ul className={styles.scopeList}>
                    {sources.map(src => (
                      <li key={src.id} className={styles.scopeSourceItem}>
                        <label className={styles.scopeCheck}>
                          <input
                            type="checkbox"
                            checked={scope.sourceIds.includes(src.id)}
                            onChange={() => toggleItem('sourceIds', src.id)}
                          />
                          <span>{pick(src.title, src.titleAr)}</span>
                        </label>

                        {src.chapters && src.chapters.length > 0 && (
                          <ul className={styles.scopeSubList}>
                            {src.chapters.map(ch => (
                              <li key={ch.id}>
                                <label className={styles.scopeCheck}>
                                  <input
                                    type="checkbox"
                                    checked={scope.chapterIds.includes(ch.id)}
                                    onChange={() => toggleItem('chapterIds', ch.id)}
                                  />
                                  <span>{pick(ch.title, ch.titleAr)}</span>
                                </label>
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </aside>

            {/* Activity Pane */}
            <div className={styles.activityArea}>
              <div className={styles.modeTabs} role="tablist" aria-label={t('studyTitle')}>
                {(
                  [
                    ['summaries', t('modeSummaries')],
                    ['quiz', t('modeQuiz')],
                    ['game', t('modeGame')],
                  ] as Array<[StudyModeTab, string]>
                ).map(([tabKey, label]) => (
                  <button
                    key={tabKey}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tabKey}
                    className={`${styles.modeTab} ${
                      activeTab === tabKey ? styles.modeTabActive : ''
                    }`}
                    onClick={() => setActiveTab(tabKey)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div role="tabpanel" hidden={activeTab !== 'summaries'}>
                <SummariesPanel
                  courseId={course.id}
                  scope={scope}
                  hasScope={hasScope}
                  onOpenCitation={setActiveCitation}
                />
              </div>

              <div role="tabpanel" hidden={activeTab !== 'quiz'}>
                <QuizPanel
                  courseId={course.id}
                  scope={scope}
                  hasScope={hasScope}
                  onOpenCitation={setActiveCitation}
                />
              </div>

              <div role="tabpanel" hidden={activeTab !== 'game'}>
                <DuelGamePanel
                  course={course}
                  sources={sources}
                  scope={scope}
                  hasScope={hasScope}
                  onOpenCitation={setActiveCitation}
                />
              </div>
            </div>
          </div>
        )}
      </main>

      <SourceDrawer
        citation={activeCitation}
        onClose={() => setActiveCitation(null)}
        courseId={course.id}
      />
    </div>
  );
}
