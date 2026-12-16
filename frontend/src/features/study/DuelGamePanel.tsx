import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import { useI18n } from '../../lib/i18nContext';
import { useProgress } from '../../lib/progressContext';
import type {
  Citation,
  Course,
  Difficulty,
  GameBonusType,
  GameStage,
  QuizQuestion,
  Source,
  StudyScope,
} from '../../lib/types';
import { Button, Field } from '../../ui';
import { evaluateAnswer } from './quizUtils';
import styles from './study.module.css';

interface DuelGamePanelProps {
  course: Course;
  sources: Source[];
  scope: StudyScope;
  hasScope: boolean;
  onOpenCitation: (citation: Citation) => void;
}

const OPPONENT_HP_BY_DIFFICULTY: Record<Difficulty, number> = {
  easy: 80,
  medium: 120,
  hard: 160,
};

const PLAYER_DAMAGE_BY_DIFFICULTY: Record<Difficulty, number> = {
  easy: 18,
  medium: 22,
  hard: 28,
};

const STUDENT_MAX_HP = 100;

function buildStagesFromQuestions(
  course: Course,
  questions: QuizQuestion[],
  difficulty: Difficulty,
  mode: 'stages' | 'quick',
  finalTitle: string,
  finalTitleAr: string
): GameStage[] {
  const baseHp = OPPONENT_HP_BY_DIFFICULTY[difficulty];
  if (questions.length === 0) return [];
  const hitDamage = 28;
  const capHp = (questionsCount: number, targetHp: number) =>
    Math.max(hitDamage, Math.min(targetHp, Math.max(1, questionsCount) * hitDamage));

  if (mode === 'quick' || questions.length <= 3) {
    return [
      {
        id: 'stage-quick',
        title: course.title,
        titleAr: course.titleAr,
        kind: 'final-challenge',
        maxHp: capHp(questions.length, baseHp),
        questions,
      },
    ];
  }

  // Group into chapter stages by section/topic, keeping questions for the final pool.
  const bySection = new Map<string, QuizQuestion[]>();
  for (const q of questions) {
    const key = q.sectionId || q.topic;
    const list = bySection.get(key) ?? [];
    list.push(q);
    bySection.set(key, list);
  }

  const entries = Array.from(bySection.entries());
  if (entries.length <= 1) {
    return [
      {
        id: 'stage-final',
        title: finalTitle,
        titleAr: finalTitleAr,
        kind: 'final-challenge',
        maxHp: capHp(questions.length, baseHp),
        questions,
      },
    ];
  }

  const chapterEntries = entries.slice(0, Math.min(2, entries.length - 1));
  const finalPool: QuizQuestion[] = [];
  const stages: GameStage[] = chapterEntries.map(([key, qs], idx) => {
    const stageQuestions = [...qs];
    // Reserve one question from larger groups for a genuinely mixed final stage.
    if (stageQuestions.length > 2) {
      finalPool.push(stageQuestions.pop()!);
    }
    const section = course.sections.find(s => s.id === key);
    return {
      id: `stage-${idx + 1}`,
      title: section ? section.title : stageQuestions[0]?.topic || key,
      titleAr: section ? section.titleAr : stageQuestions[0]?.topicAr,
      kind: 'chapter',
      sectionId: section?.id,
      maxHp: capHp(stageQuestions.length, Math.round(baseHp * 0.55)),
      questions: stageQuestions,
    };
  });

  entries.slice(chapterEntries.length).forEach(([, qs]) => {
    finalPool.push(...qs);
  });

  stages.push({
    id: 'stage-final',
    title: finalTitle,
    titleAr: finalTitleAr,
    kind: 'final-challenge',
    maxHp: capHp(finalPool.length, Math.round(baseHp * 0.75)),
    questions: finalPool,
  });

  return stages;
}

export function DuelGamePanel({
  course,
  scope,
  hasScope,
  onOpenCitation,
}: DuelGamePanelProps) {
  const { t, pick, lang } = useI18n();
  const { recordAttempt, recordGameResult, updateStreak } = useProgress();

  // Setup state
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [mode, setMode] = useState<'stages' | 'quick'>('stages');
  const [adaptive, setAdaptive] = useState(true);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Active game state
  const [phase, setPhase] = useState<'setup' | 'playing' | 'stage-clear' | 'ended'>('setup');
  const [stages, setStages] = useState<GameStage[]>([]);
  const [stageIndex, setStageIndex] = useState(0);
  const [qCursor, setQCursor] = useState(0);

  const [studentHp, setStudentHp] = useState(STUDENT_MAX_HP);
  const [stageHp, setStageHp] = useState(120);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [shieldActive, setShieldActive] = useState(false);
  const [powerStrikeActive, setPowerStrikeActive] = useState(false);
  const [bonusPending, setBonusPending] = useState(false);
  const [adaptiveShift, setAdaptiveShift] = useState<-1 | 0 | 1 | 2>(0);

  const [selectedAnswer, setSelectedAnswer] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [turnOutcome, setTurnOutcome] = useState<{
    correct: boolean;
    message: string;
    xpEarned: number;
    alreadyMastered: boolean;
    explanation: string;
    citation: Citation;
  } | null>(null);

  const [correctCount, setCorrectCount] = useState(0);
  const [totalAnswered, setTotalAnswered] = useState(0);
  const [xpEarnedTotal, setXpEarnedTotal] = useState(0);
  const [newlyMasteredCount, setNewlyMasteredCount] = useState(0);
  const [won, setWon] = useState(false);

  const activeStage = stages[stageIndex];
  const activeQuestion = activeStage
    ? activeStage.questions[qCursor % activeStage.questions.length]
    : undefined;

  const effectiveTier: Difficulty = (() => {
    if (!adaptive) return difficulty;
    const order: Difficulty[] = ['easy', 'medium', 'hard'];
    const baseIdx = order.indexOf(difficulty);
    const shifted = Math.min(2, Math.max(0, baseIdx + (adaptiveShift > 0 ? 1 : adaptiveShift < 0 ? -1 : 0)));
    return order[shifted];
  })();

  const adaptiveLabel =
    adaptiveShift >= 2
      ? t('tierPeak')
      : adaptiveShift === 1
        ? t('tierElevated')
        : adaptiveShift === -1
          ? t('tierEased')
          : t('tierSteady');

  const startDuel = async () => {
    if (!hasScope) return;
    setLoading(true);
    setLoadError(null);
    try {
      const pool = await api.study.generateQuiz(course.id, scope, {
        count: 10,
        type: 'mixed',
        difficulty,
      });
      if (pool.length === 0) {
        setLoadError(t('noSourcesForStudy'));
        setLoading(false);
        return;
      }
      const builtStages = buildStagesFromQuestions(
        course,
        pool,
        difficulty,
        mode,
        t('finalChallengeTitle'),
        t('finalChallengeTitle')
      );
      setStages(builtStages);
      setStageIndex(0);
      setQCursor(0);
      setStudentHp(STUDENT_MAX_HP);
      setStageHp(builtStages[0].maxHp);
      setStreak(0);
      setBestStreak(0);
      setShieldActive(false);
      setPowerStrikeActive(false);
      setBonusPending(false);
      setAdaptiveShift(0);
      setSelectedAnswer('');
      setShowHint(false);
      setTurnOutcome(null);
      setCorrectCount(0);
      setTotalAnswered(0);
      setXpEarnedTotal(0);
      setNewlyMasteredCount(0);
      setWon(false);
      setPhase('playing');
    } catch {
      setLoadError(t('duelStartError'));
    } finally {
      setLoading(false);
    }
  };

  const finishDuel = (didWin: boolean, clearedCount: number, finalBestStreak: number, finalCorrect: number, finalTotal: number, finalXp: number, finalMastered: number) => {
    setWon(didWin);
    setPhase('ended');
    recordGameResult({
      courseId: course.id,
      courseCode: course.code,
      courseTitle: pick(course.title, course.titleAr),
      difficulty,
      mode,
      won: didWin,
      correctCount: finalCorrect,
      totalAnswered: finalTotal,
      bestStreak: finalBestStreak,
      stagesCleared: clearedCount,
      totalStages: stages.length,
      xpEarned: finalXp,
      newlyMasteredCount: finalMastered,
    });
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!activeQuestion || !activeStage || !selectedAnswer.trim() || turnOutcome) return;

    const isCorrect = evaluateAnswer(activeQuestion, selectedAnswer, lang);
    const nextTotal = totalAnswered + 1;
    setTotalAnswered(nextTotal);

    if (isCorrect) {
      const nextStreak = streak + 1;
      const nextBest = Math.max(bestStreak, nextStreak);
      setStreak(nextStreak);
      setBestStreak(nextBest);
      updateStreak(course.id, nextBest);

      const attempt = recordAttempt({
        courseId: course.id,
        questionId: activeQuestion.id,
        topic: activeQuestion.topic,
        topicAr: activeQuestion.topicAr,
        difficulty: effectiveTier,
        correct: true,
        streak: nextStreak,
      });

      const nextCorrect = correctCount + 1;
      const nextXp = xpEarnedTotal + attempt.xpEarned;
      const nextMastered = newlyMasteredCount + (attempt.newlyMastered ? 1 : 0);
      setCorrectCount(nextCorrect);
      setXpEarnedTotal(nextXp);
      setNewlyMasteredCount(nextMastered);

      const usedPower = powerStrikeActive;
      const baseDamage = 28;
      const damage = usedPower ? baseDamage * 2 : baseDamage;
      if (usedPower) setPowerStrikeActive(false);

      const nextStageHp = Math.max(0, stageHp - damage);
      setStageHp(nextStageHp);

      if (adaptive && nextStreak >= 2) {
        setAdaptiveShift(prev => (prev < 2 ? ((prev + 1) as -1 | 0 | 1 | 2) : prev));
      }

      if (nextStreak > 0 && nextStreak % 5 === 0) {
        setBonusPending(true);
      }

      setTurnOutcome({
        correct: true,
        message: usedPower
          ? t('powerStrikeHitMsg', { dmg: damage })
          : t('correctFeedback'),
        xpEarned: attempt.xpEarned,
        alreadyMastered: attempt.alreadyMastered,
        explanation: pick(activeQuestion.explanation, activeQuestion.explanationAr),
        citation: activeQuestion.citation,
      });

      if (nextStageHp === 0) {
        if (stageIndex + 1 >= stages.length) {
          finishDuel(true, stages.length, nextBest, nextCorrect, nextTotal, nextXp, nextMastered);
        } else {
          setPhase('stage-clear');
        }
      }
    } else {
      setStreak(0);
      recordAttempt({
        courseId: course.id,
        questionId: activeQuestion.id,
        topic: activeQuestion.topic,
        topicAr: activeQuestion.topicAr,
        difficulty: effectiveTier,
        correct: false,
        streak: 0,
      });

      if (adaptive) {
        setAdaptiveShift(prev => (prev > -1 ? ((prev - 1) as -1 | 0 | 1 | 2) : prev));
      }

      let nextStudentHp = studentHp;
      let msg = t('incorrectFeedback');
      if (shieldActive) {
        setShieldActive(false);
        msg = t('shieldAbsorbedMsg');
      } else {
        const dmg = PLAYER_DAMAGE_BY_DIFFICULTY[effectiveTier];
        nextStudentHp = Math.max(0, studentHp - dmg);
        setStudentHp(nextStudentHp);
      }

      setTurnOutcome({
        correct: false,
        message: msg,
        xpEarned: 0,
        alreadyMastered: false,
        explanation: pick(activeQuestion.explanation, activeQuestion.explanationAr),
        citation: activeQuestion.citation,
      });

      if (nextStudentHp === 0) {
        finishDuel(false, stageIndex, bestStreak, correctCount, nextTotal, xpEarnedTotal, newlyMasteredCount);
      }
    }
  };

  const quitDuel = () => {
    setTurnOutcome(null);
    setSelectedAnswer('');
    setShowHint(false);
    setBonusPending(false);
    finishDuel(
      false,
      stageIndex,
      bestStreak,
      correctCount,
      totalAnswered,
      xpEarnedTotal,
      newlyMasteredCount
    );
  };

  const applyBonus = (bonus: GameBonusType) => {
    if (bonus === 'shield') setShieldActive(true);
    if (bonus === 'power-strike') setPowerStrikeActive(true);
    if (bonus === 'heal') setStudentHp(prev => Math.min(STUDENT_MAX_HP, prev + 25));
    setBonusPending(false);
  };

  const advanceQuestion = () => {
    setTurnOutcome(null);
    setSelectedAnswer('');
    setShowHint(false);
    setQCursor(prev => prev + 1);
  };

  const advanceStage = () => {
    const nextIdx = stageIndex + 1;
    setStageIndex(nextIdx);
    setStageHp(stages[nextIdx].maxHp);
    setQCursor(0);
    setTurnOutcome(null);
    setSelectedAnswer('');
    setShowHint(false);
    setPhase('playing');
  };

  if (phase === 'setup') {
    return (
      <section className={styles.panel} aria-labelledby="duel-setup-heading">
        <h2 className={styles.panelTitle} id="duel-setup-heading">
          {t('gameSetupTitle')}
        </h2>
        <p className={styles.hintText}>{t('gameSetupDesc')}</p>

        <div className={styles.setupSection}>
          <span className={styles.setupLabel}>{t('difficultyLabel')}</span>
          <div className={styles.diffGrid}>
            {(
              [
                ['easy', t('diffEasy'), t('diffEasyDesc')],
                ['medium', t('diffMedium'), t('diffMediumDesc')],
                ['hard', t('diffHard'), t('diffHardDesc')],
              ] as Array<[Difficulty, string, string]>
            ).map(([val, label, desc]) => (
              <button
                key={val}
                type="button"
                className={`${styles.diffCard} ${difficulty === val ? styles.diffCardActive : ''}`}
                onClick={() => setDifficulty(val)}
                aria-pressed={difficulty === val}
              >
                <span className={styles.diffName}>{label}</span>
                <span className={styles.diffDesc}>{desc}</span>
              </button>
            ))}
          </div>
        </div>

        <div className={styles.setupSection}>
          <span className={styles.setupLabel}>{t('gameModeLabel')}</span>
          <div className={styles.pillGroup}>
            <button
              type="button"
              className={`${styles.choiceChip} ${mode === 'stages' ? styles.choiceChipActive : ''}`}
              onClick={() => setMode('stages')}
            >
              {t('modeStages')}
            </button>
            <button
              type="button"
              className={`${styles.choiceChip} ${mode === 'quick' ? styles.choiceChipActive : ''}`}
              onClick={() => setMode('quick')}
            >
              {t('modeQuick')}
            </button>
          </div>
        </div>

        <label className={styles.checkboxRow}>
          <input
            type="checkbox"
            checked={adaptive}
            onChange={e => setAdaptive(e.target.checked)}
          />
          <span>{t('adaptiveToggleLabel')}</span>
        </label>

        {!hasScope && <p className={styles.emptyNotice}>{t('scopeEmptyWarning')}</p>}
        {loadError && (
          <p className={styles.errorText} role="alert">
            {loadError}
          </p>
        )}

        <div className={styles.panelActions}>
          <Button onClick={startDuel} disabled={!hasScope} loading={loading}>
            {t('startDuelBtn')}
          </Button>
        </div>
      </section>
    );
  }

  return (
    <section className={styles.panel} aria-labelledby="duel-hud-heading">
      <h2 className="sr-only" id="duel-hud-heading">
        {t('modeGame')}
      </h2>

      {/* HUD */}
      <div className={styles.duelHud}>
        <div className={styles.healthCol}>
          <div className={styles.healthHeader}>
            <span className={styles.healthName}>{t('studentHpLabel')}</span>
            <span className={styles.healthValue}>
              {studentHp} / {STUDENT_MAX_HP}
            </span>
          </div>
          <div
            className={styles.hpTrack}
            role="progressbar"
            aria-label={t('studentHpLabel')}
            aria-valuenow={studentHp}
            aria-valuemin={0}
            aria-valuemax={STUDENT_MAX_HP}
          >
            <div
              className={`${styles.hpFill} ${styles.hpStudent}`}
              style={{ width: `${(studentHp / STUDENT_MAX_HP) * 100}%` }}
            />
          </div>
          <div className={styles.badgesRow}>
            {shieldActive && <span className={styles.shieldBadge}>{t('shieldActiveBadge')}</span>}
            {powerStrikeActive && (
              <span className={styles.powerBadge}>{t('powerStrikeBadge')}</span>
            )}
          </div>
        </div>

        <div className={styles.healthCol}>
          <div className={styles.healthHeader}>
            <span className={styles.healthName}>
              {t('opponentHpLabel')} ({course.code})
            </span>
            <span className={styles.healthValue}>
              {stageHp} / {activeStage?.maxHp ?? 100}
            </span>
          </div>
          <div
            className={styles.hpTrack}
            role="progressbar"
            aria-label={t('opponentHpLabel')}
            aria-valuenow={stageHp}
            aria-valuemin={0}
            aria-valuemax={activeStage?.maxHp ?? 100}
          >
            <div
              className={`${styles.hpFill} ${styles.hpOpponent}`}
              style={{
                width: `${activeStage ? (stageHp / activeStage.maxHp) * 100 : 0}%`,
              }}
            />
          </div>
          {activeStage && (
            <p className={styles.stageMeta}>
              {t('stageLabel', {
                current: stageIndex + 1,
                total: stages.length,
                title: pick(activeStage.title, activeStage.titleAr),
              })}
            </p>
          )}
        </div>
      </div>

      {/* Streak & Adaptive Bar */}
      <div className={styles.streakBar}>
        <div className={styles.streakPips}>
          <span className={styles.streakText}>{t('streakLabel', { count: streak % 5 === 0 && streak > 0 ? 5 : streak % 5 })}</span>
          <div className={styles.pipList} aria-hidden="true">
            {[1, 2, 3, 4, 5].map(pip => {
              const filled = streak > 0 && (streak % 5 === 0 ? true : streak % 5 >= pip);
              return (
                <span
                  key={pip}
                  className={`${styles.pip} ${filled ? styles.pipFilled : ''}`}
                />
              );
            })}
          </div>
        </div>
        {adaptive && (
          <span className={styles.adaptiveBadge}>
            {t('adaptiveTierLabel', { tier: adaptiveLabel })}
          </span>
        )}
        {(phase === 'playing' || phase === 'stage-clear') && (
          <Button size="sm" variant="ghost" onClick={quitDuel}>
            {t('quitDuelBtn')}
          </Button>
        )}
      </div>

      {/* 5-Answer Streak Bonus Selector */}
      {bonusPending && (
        <div className={styles.bonusBox} role="region" aria-label={t('streakBonusTitle')}>
          <h3 className={styles.bonusTitle}>{t('streakBonusTitle')}</h3>
          <p className={styles.bonusPrompt}>{t('streakBonusPrompt')}</p>
          <div className={styles.bonusButtons}>
            <Button size="sm" onClick={() => applyBonus('shield')}>
              {t('bonusShield')}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => applyBonus('power-strike')}>
              {t('bonusPowerStrike')}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => applyBonus('heal')}>
              {t('bonusHeal')}
            </Button>
          </div>
        </div>
      )}

      {phase === 'stage-clear' && stages[stageIndex + 1] && (
        <div className={styles.stageClearBox}>
          <h3 className={styles.resultTitle}>{t('stageClearedTitle')}</h3>
          <p className={styles.hintText}>
            {t('stageClearedDesc', {
              nextStage: pick(stages[stageIndex + 1].title, stages[stageIndex + 1].titleAr),
            })}
          </p>
          <Button onClick={advanceStage}>{t('continueDuelBtn')}</Button>
        </div>
      )}

      {phase === 'ended' && (
        <div className={styles.resultBox}>
          <h3 className={styles.resultTitle}>
            {won ? t('duelVictoryTitle') : t('duelDefeatTitle')}
          </h3>
          <p className={styles.resultScore}>
            {t('duelResultStats', {
              correct: correctCount,
              total: totalAnswered,
              streak: bestStreak,
              stages: won ? stages.length : stageIndex,
              totalStages: stages.length,
            })}
          </p>
          <p className={styles.resultXp}>{t('quizXpEarned', { xp: xpEarnedTotal })}</p>
          <div className={styles.panelActions}>
            <Button onClick={() => setPhase('setup')}>{t('playAgainBtn')}</Button>
            <Link to="/progress" className={styles.progressNavBtn}>
              {t('viewProgressBtn')}
            </Link>
          </div>
        </div>
      )}

      {phase === 'playing' && activeQuestion && (
        <form onSubmit={handleSubmit} className={styles.questionCard}>
          <div className={styles.questionMeta}>
            <span>{pick(activeQuestion.topic, activeQuestion.topicAr)}</span>
            <div className={styles.questionHelpers}>
              <button
                type="button"
                className={styles.helperBtn}
                onClick={() => setShowHint(prev => !prev)}
              >
                {showHint ? t('hideHintBtn') : t('showHintBtn')}
              </button>
              <button
                type="button"
                className={styles.helperBtn}
                onClick={() => onOpenCitation(activeQuestion.citation)}
              >
                {t('revisitSourceBtn')}
              </button>
            </div>
          </div>

          <h3 className={styles.questionPrompt}>
            {pick(activeQuestion.prompt, activeQuestion.promptAr)}
          </h3>

          {showHint && (
            <p className={styles.hintBox}>
              <strong>{t('hintPrefix')}</strong> {pick(activeQuestion.hint, activeQuestion.hintAr)}
            </p>
          )}

          {(activeQuestion.type === 'multiple-choice' || activeQuestion.type === 'true-false') && (
            <fieldset className={styles.optionsFieldset}>
              <legend className="sr-only">
                {pick(activeQuestion.prompt, activeQuestion.promptAr)}
              </legend>
              {(lang === 'ar' && activeQuestion.optionsAr
                ? activeQuestion.optionsAr
                : activeQuestion.options ?? []
              ).map((option, idx) => (
                <label
                  key={idx}
                  className={`${styles.optionRow} ${
                    selectedAnswer === option ? styles.optionRowSelected : ''
                  }`}
                >
                  <input
                    type="radio"
                    name={`duel-${activeQuestion.id}-${qCursor}`}
                    value={option}
                    checked={selectedAnswer === option}
                    onChange={() => setSelectedAnswer(option)}
                    disabled={!!turnOutcome}
                  />
                  <span>{option}</span>
                </label>
              ))}
            </fieldset>
          )}

          {activeQuestion.type === 'short-answer' && (
            <Field
              label={t('yourAnswerLabel')}
              placeholder={t('shortAnswerPlaceholder')}
              value={selectedAnswer}
              onChange={e => setSelectedAnswer(e.target.value)}
              disabled={!!turnOutcome}
            />
          )}

          {!turnOutcome ? (
            <div className={styles.panelActions}>
              <Button type="submit" disabled={!selectedAnswer.trim()}>
                {t('submitAnswerBtn')}
              </Button>
            </div>
          ) : (
            <div
              className={`${styles.feedbackBox} ${
                turnOutcome.correct ? styles.feedbackCorrect : styles.feedbackWrong
              }`}
              role="status"
            >
              <p className={styles.feedbackTitle}>{turnOutcome.message}</p>
              {!turnOutcome.correct && (
                <>
                  <p className={styles.feedbackExpected}>
                    {t('expectedAnswer', {
                      answer: pick(activeQuestion.correctAnswer, activeQuestion.correctAnswerAr),
                    })}
                  </p>
                  <p className={styles.reviewHeading}>{t('wrongAnswerReview')}</p>
                </>
              )}
              <p className={styles.feedbackExplanation}>{turnOutcome.explanation}</p>
              {turnOutcome.correct && turnOutcome.xpEarned > 0 && (
                <p className={styles.xpNotice}>
                  {t('quizXpEarned', { xp: turnOutcome.xpEarned })}
                </p>
              )}
              {turnOutcome.correct && turnOutcome.alreadyMastered && (
                <p className={styles.repeatNotice}>{t('repeatMasteryNote')}</p>
              )}
              <div className={styles.feedbackFooter}>
                <button
                  type="button"
                  className={styles.citationBtn}
                  onClick={() => onOpenCitation(turnOutcome.citation)}
                >
                  {t('revisitSourceBtn')}:{' '}
                  {pick(turnOutcome.citation.title, turnOutcome.citation.titleAr)}, p.{' '}
                  {turnOutcome.citation.page}
                </button>
                <Button type="button" onClick={advanceQuestion} disabled={bonusPending}>
                  {t('continueDuelBtn')}
                </Button>
              </div>
            </div>
          )}
        </form>
      )}
    </section>
  );
}
