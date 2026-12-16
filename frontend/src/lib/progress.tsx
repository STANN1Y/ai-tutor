import { useState, type ReactNode } from 'react';
import { readStorage, writeStorage } from './storage';
import {
  emptyProgress,
  emptySubject,
  ProgressContext,
  seedProgress,
  type ProgressContextValue,
} from './progressContext';
import type { Difficulty, StudentProgress } from './types';

const PROGRESS_STORAGE_KEY = 'margin.progress.v1';

const DIFFICULTY_XP: Record<Difficulty, number> = {
  easy: 15,
  medium: 25,
  hard: 40,
};

const TIER_RANK: Record<Difficulty, number> = {
  easy: 1,
  medium: 2,
  hard: 3,
};

function defaultProgress(): StudentProgress {
  const mocksEnabled =
    import.meta.env.VITE_ENABLE_MOCKS !== 'false' &&
    (import.meta.env.DEV || import.meta.env.VITE_ENABLE_MOCKS === 'true');
  return mocksEnabled ? seedProgress : emptyProgress;
}

export function ProgressProvider({ children }: { children: ReactNode }) {
  const [progress, setProgress] = useState<StudentProgress>(() =>
    readStorage<StudentProgress>(PROGRESS_STORAGE_KEY, defaultProgress())
  );

  const commit = (updater: (prev: StudentProgress) => StudentProgress) => {
    setProgress(prev => {
      const next = updater(prev);
      writeStorage(PROGRESS_STORAGE_KEY, next);
      return next;
    });
  };

  const getSubjectProgress = (courseId: string) =>
    progress.subjects[courseId] ?? emptySubject(courseId);

  const recordAttempt: ProgressContextValue['recordAttempt'] = ({
    courseId,
    questionId,
    topic,
    topicAr,
    difficulty,
    correct,
    streak = 0,
  }) => {
    const existingSubject = progress.subjects[courseId] ?? emptySubject(courseId);
    const prevTier = existingSubject.masteredQuestionTiers[questionId];
    let xpEarned = 0;
    let newlyMastered = false;
    let alreadyMastered = false;

    if (correct) {
      if (!prevTier) {
        xpEarned = DIFFICULTY_XP[difficulty];
        newlyMastered = true;
      } else if (TIER_RANK[difficulty] > TIER_RANK[prevTier]) {
        xpEarned = DIFFICULTY_XP[difficulty] - DIFFICULTY_XP[prevTier];
        newlyMastered = true;
      } else {
        alreadyMastered = true;
      }
    }

    commit(prev => {
      const subj = prev.subjects[courseId] ?? emptySubject(courseId);
      const prevStat = subj.topicStats[topic] ?? { topic, topicAr, correct: 0, attempts: 0 };
      const nextMasteredIds =
        correct && !subj.masteredQuestionIds.includes(questionId)
          ? [...subj.masteredQuestionIds, questionId]
          : subj.masteredQuestionIds;
      const nextTiers =
        correct && (!prevTier || TIER_RANK[difficulty] > TIER_RANK[prevTier])
          ? { ...subj.masteredQuestionTiers, [questionId]: difficulty }
          : subj.masteredQuestionTiers;

      const nextBestStreak = Math.max(subj.bestStreak, streak);

      return {
        ...prev,
        totalXp: prev.totalXp + xpEarned,
        bestStreak: Math.max(prev.bestStreak, nextBestStreak),
        subjects: {
          ...prev.subjects,
          [courseId]: {
            ...subj,
            xp: subj.xp + xpEarned,
            bestStreak: nextBestStreak,
            masteredQuestionIds: nextMasteredIds,
            masteredQuestionTiers: nextTiers,
            topicStats: {
              ...subj.topicStats,
              [topic]: {
                topic,
                topicAr: topicAr ?? prevStat.topicAr,
                correct: prevStat.correct + (correct ? 1 : 0),
                attempts: prevStat.attempts + 1,
              },
            },
          },
        },
      };
    });

    return { xpEarned, alreadyMastered, newlyMastered };
  };

  const recordGameResult: ProgressContextValue['recordGameResult'] = result => {
    const fullResult = {
      ...result,
      id: `game-${Date.now()}`,
      playedAt: new Date().toISOString(),
    };

    commit(prev => {
      const subj = prev.subjects[result.courseId] ?? emptySubject(result.courseId);
      const nextSubjBest = Math.max(subj.bestStreak, result.bestStreak);
      return {
        ...prev,
        bestStreak: Math.max(prev.bestStreak, nextSubjBest),
        subjects: {
          ...prev.subjects,
          [result.courseId]: {
            ...subj,
            bestStreak: nextSubjBest,
          },
        },
        gameHistory: [fullResult, ...prev.gameHistory].slice(0, 30),
      };
    });

    return fullResult;
  };

  const recordSectionCompletion: ProgressContextValue['recordSectionCompletion'] = (
    courseId,
    sectionId,
    topic,
    topicAr
  ) => {
    const markerId = `section-complete:${sectionId}`;
    const subj = progress.subjects[courseId] ?? emptySubject(courseId);
    if (subj.masteredQuestionIds.includes(markerId)) return 0;

    const xp = 35;
    commit(prev => {
      const current = prev.subjects[courseId] ?? emptySubject(courseId);
      if (current.masteredQuestionIds.includes(markerId)) return prev;
      const prevStat = current.topicStats[topic] ?? { topic, topicAr, correct: 0, attempts: 0 };
      return {
        ...prev,
        totalXp: prev.totalXp + xp,
        subjects: {
          ...prev.subjects,
          [courseId]: {
            ...current,
            xp: current.xp + xp,
            masteredQuestionIds: [...current.masteredQuestionIds, markerId],
            topicStats: {
              ...current.topicStats,
              [topic]: {
                topic,
                topicAr: topicAr ?? prevStat.topicAr,
                correct: prevStat.correct + 1,
                attempts: prevStat.attempts + 1,
              },
            },
          },
        },
      };
    });
    return xp;
  };

  const updateStreak = (courseId: string, streak: number) => {
    commit(prev => {
      const subj = prev.subjects[courseId] ?? emptySubject(courseId);
      if (streak <= subj.bestStreak && streak <= prev.bestStreak) return prev;
      return {
        ...prev,
        bestStreak: Math.max(prev.bestStreak, streak),
        subjects: {
          ...prev.subjects,
          [courseId]: {
            ...subj,
            bestStreak: Math.max(subj.bestStreak, streak),
          },
        },
      };
    });
  };

  return (
    <ProgressContext.Provider
      value={{
        progress,
        getSubjectProgress,
        recordAttempt,
        recordGameResult,
        recordSectionCompletion,
        updateStreak,
      }}
    >
      {children}
    </ProgressContext.Provider>
  );
}
