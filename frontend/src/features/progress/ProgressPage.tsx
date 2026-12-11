import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import { useI18n } from '../../lib/i18nContext';
import { getLevelInfo, getTopicAnalysis, useProgress } from '../../lib/progressContext';
import { SiteControls } from '../../ui';
import styles from './progress.module.css';

export function ProgressPage() {
  const { t, pick } = useI18n();
  const { progress, getSubjectProgress } = useProgress();
  useDocumentTitle(`${t('progressPageTitle')} — ${t('brandName')}`);

  const { data: courses = [] } = useQuery({
    queryKey: ['courses'],
    queryFn: api.courses.list,
  });

  const overallLevel = getLevelInfo(progress.totalXp);
  const completedChaptersTotal = courses.reduce(
    (sum, course) => sum + course.sections.filter(s => s.state === 'complete').length,
    0
  );
  const totalChapters = courses.reduce((sum, course) => sum + course.sections.length, 0);
  const duelsWon = progress.gameHistory.filter(g => g.won).length;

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
          {t('backToShelf')}
        </Link>
        <SiteControls showProgressLink={false} />
      </header>

      <main id="main" tabIndex={-1} className={styles.main}>
        <h1 className={styles.title}>{t('progressPageTitle')}</h1>
        <p className={styles.subtitle}>{t('progressPageSubtitle')}</p>

        <section className={styles.overallBox} aria-labelledby="overall-level-title">
          <div className={styles.levelHead}>
            <div>
              <span className={styles.kicker}>{t('overallLevelTitle')}</span>
              <h2 className={styles.levelHeadline} id="overall-level-title">
                {t('levelShort', { level: overallLevel.level })}
              </h2>
            </div>
            <span className={styles.xpText}>
              {t('xpToNext', {
                xp: overallLevel.intoLevel,
                needed: overallLevel.needed,
                next: overallLevel.nextLevel,
              })}
            </span>
          </div>

          <div
            className={styles.xpTrack}
            role="progressbar"
            aria-label={t('overallLevelTitle')}
            aria-valuenow={overallLevel.intoLevel}
            aria-valuemin={0}
            aria-valuemax={overallLevel.needed}
          >
            <div className={styles.xpFill} style={{ width: `${overallLevel.pct}%` }} />
          </div>

          <div className={styles.statsGrid}>
            <div className={styles.statCell}>
              <span className={styles.statLabel}>{t('bestStreakStat')}</span>
              <span className={styles.statValue}>{progress.bestStreak}</span>
            </div>
            <div className={styles.statCell}>
              <span className={styles.statLabel}>{t('completedChaptersStat')}</span>
              <span className={styles.statValue}>
                {completedChaptersTotal} / {totalChapters}
              </span>
            </div>
            <div className={styles.statCell}>
              <span className={styles.statLabel}>{t('duelsWonStat')}</span>
              <span className={styles.statValue}>{duelsWon}</span>
            </div>
          </div>

          <p className={styles.masteryRule}>{t('masteryRuleNote')}</p>
        </section>

        <section className={styles.sectionBlock} aria-labelledby="subjects-progress-title">
          <h2 className={styles.sectionTitle} id="subjects-progress-title">
            {t('subjectLevelsTitle')}
          </h2>

          <div className={styles.subjectList}>
            {courses.map(course => {
              const subj = getSubjectProgress(course.id);
              const lvl = getLevelInfo(subj.xp);
              const completedSections = course.sections.filter(s => s.state === 'complete');
              const { strengths, toReview } = getTopicAnalysis(subj);
              const unstartedSections = course.sections.filter(s => s.state === 'not-started');

              return (
                <article key={course.id} className={styles.subjectRow}>
                  <div className={styles.subjectHead}>
                    <div>
                      <span className={styles.subjectCode}>{course.code}</span>
                      <h3 className={styles.subjectTitle}>
                        <Link to={`/c/${course.id}`}>{pick(course.title, course.titleAr)}</Link>
                      </h3>
                    </div>
                    <div className={styles.subjectRight}>
                      <span className={styles.levelBadge}>
                        {t('subjectLevelLabel', { level: lvl.level })}
                      </span>
                      <Link to={`/c/${course.id}/study`} className={styles.studyLink}>
                        {t('openStudyStudio')}
                      </Link>
                    </div>
                  </div>

                  <div className={styles.xpMetaRow}>
                    <span className={styles.xpText}>
                      {t('xpToNext', {
                        xp: lvl.intoLevel,
                        needed: lvl.needed,
                        next: lvl.nextLevel,
                      })}
                    </span>
                    <span className={styles.xpText}>
                      {t('ofComplete', {
                        completed: completedSections.length,
                        total: course.sections.length,
                      })}{' '}
                      · {t('streakMeta', { streak: subj.bestStreak })}
                    </span>
                  </div>
                  <div
                    className={styles.xpTrack}
                    role="progressbar"
                    aria-label={`${course.code} ${t('subjectLevelLabel', { level: lvl.level })}`}
                    aria-valuenow={lvl.intoLevel}
                    aria-valuemin={0}
                    aria-valuemax={lvl.needed}
                  >
                    <div className={styles.xpFill} style={{ width: `${lvl.pct}%` }} />
                  </div>

                  <div className={styles.analysisGrid}>
                    <div>
                      <h4 className={styles.analysisTitle}>{t('strengthsLabel')}</h4>
                      {strengths.length > 0 ? (
                        <ul className={styles.topicList}>
                          {strengths.map(item => (
                            <li key={item.topic} className={styles.topicGood}>
                              <span>{pick(item.topic, item.topicAr)}</span>
                              <span>
                                {Math.round((item.correct / item.attempts) * 100)}%
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className={styles.emptyTopic}>{t('noStrengthsYet')}</p>
                      )}
                    </div>

                    <div>
                      <h4 className={styles.analysisTitle}>{t('reviewTopicsLabel')}</h4>
                      {toReview.length > 0 || unstartedSections.length > 0 ? (
                        <ul className={styles.topicList}>
                          {toReview.map(item => (
                            <li key={item.topic} className={styles.topicWarn}>
                              <span>{pick(item.topic, item.topicAr)}</span>
                              <span>
                                {Math.round((item.correct / item.attempts) * 100)}%
                              </span>
                            </li>
                          ))}
                          {unstartedSections.slice(0, 2).map(sec => (
                            <li key={sec.id} className={styles.topicPending}>
                              <span>{pick(sec.title, sec.titleAr)}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className={styles.emptyTopic}>{t('noReviewTopicsYet')}</p>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <section className={styles.sectionBlock} aria-labelledby="history-title">
          <h2 className={styles.sectionTitle} id="history-title">
            {t('gameHistoryTitle')}
          </h2>

          {progress.gameHistory.length === 0 ? (
            <p className={styles.emptyTopic}>{t('noGamesYet')}</p>
          ) : (
            <ul className={styles.historyList}>
              {progress.gameHistory.map(game => (
                <li key={game.id} className={styles.historyRow}>
                  <div className={styles.historyMain}>
                    <span
                      className={`${styles.outcomeBadge} ${
                        game.won ? styles.outcomeWin : styles.outcomeLoss
                      }`}
                    >
                      {game.won ? t('victoryBadge') : t('defeatBadge')}
                    </span>
                    <div>
                      <p className={styles.historyCourse}>
                        {game.courseCode} — {game.courseTitle}
                      </p>
                      <p className={styles.historyMeta}>
                        {t(
                          game.difficulty === 'easy'
                            ? 'diffEasy'
                            : game.difficulty === 'hard'
                              ? 'diffHard'
                              : 'diffMedium'
                        )}{' '}
                        · {t('accuracyMeta', { correct: game.correctCount, total: game.totalAnswered })}{' '}
                        · {t('streakMeta', { streak: game.bestStreak })}
                      </p>
                    </div>
                  </div>
                  <div className={styles.historyRight}>
                    <span className={styles.historyXp}>{t('xpMeta', { xp: game.xpEarned })}</span>
                    <span className={styles.historyDate}>
                      {new Date(game.playedAt).toLocaleDateString()}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
