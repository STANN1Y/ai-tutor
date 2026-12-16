import { createContext, useContext } from 'react';
import type { Difficulty, GameResult, StudentProgress, SubjectProgress } from './types';

export const XP_PER_LEVEL = 100;

export function getLevelInfo(xp: number) {
  const safeXp = Math.max(0, Math.floor(xp));
  const level = Math.floor(safeXp / XP_PER_LEVEL) + 1;
  const intoLevel = safeXp % XP_PER_LEVEL;
  const needed = XP_PER_LEVEL;
  const pct = Math.round((intoLevel / needed) * 100);
  return { level, intoLevel, needed, pct, nextLevel: level + 1 };
}

export function emptySubject(courseId: string): SubjectProgress {
  return {
    courseId,
    xp: 0,
    bestStreak: 0,
    masteredQuestionIds: [],
    masteredQuestionTiers: {},
    topicStats: {},
  };
}

export const emptyProgress: StudentProgress = {
  totalXp: 0,
  bestStreak: 0,
  subjects: {},
  gameHistory: [],
};

export const seedProgress: StudentProgress = {
  totalXp: 135,
  bestStreak: 4,
  subjects: {
    psy101: {
      courseId: 'psy101',
      xp: 110,
      bestStreak: 4,
      masteredQuestionIds: ['psy-q1', 'psy-q2', 'psy-q5'],
      masteredQuestionTiers: {
        'psy-q1': 'easy',
        'psy-q2': 'medium',
        'psy-q5': 'medium',
      },
      topicStats: {
        'Foundations of Psychology': {
          topic: 'Foundations of Psychology',
          topicAr: 'أسس علم النفس',
          correct: 3,
          attempts: 3,
        },
        Learning: {
          topic: 'Learning',
          topicAr: 'التعلّم',
          correct: 2,
          attempts: 3,
        },
        Memory: {
          topic: 'Memory',
          topicAr: 'الذاكرة',
          correct: 1,
          attempts: 3,
        },
      },
    },
    hist110: {
      courseId: 'hist110',
      xp: 25,
      bestStreak: 2,
      masteredQuestionIds: ['hist-q1'],
      masteredQuestionTiers: {
        'hist-q1': 'easy',
      },
      topicStats: {
        'The Ancient World': {
          topic: 'The Ancient World',
          topicAr: 'العالم القديم',
          correct: 1,
          attempts: 2,
        },
      },
    },
  },
  gameHistory: [
    {
      id: 'seed-game-1',
      courseId: 'psy101',
      courseCode: 'PSY 101',
      courseTitle: 'Introduction to Psychology',
      difficulty: 'medium',
      mode: 'stages',
      won: true,
      correctCount: 5,
      totalAnswered: 6,
      bestStreak: 4,
      stagesCleared: 2,
      totalStages: 2,
      xpEarned: 65,
      newlyMasteredCount: 3,
      playedAt: new Date(Date.now() - 86_400_000).toISOString(),
    },
  ],
};

export interface AttemptFeedback {
  xpEarned: number;
  alreadyMastered: boolean;
  newlyMastered: boolean;
}

export interface ProgressContextValue {
  progress: StudentProgress;
  getSubjectProgress: (courseId: string) => SubjectProgress;
  recordAttempt: (params: {
    courseId: string;
    questionId: string;
    topic: string;
    topicAr?: string;
    difficulty: Difficulty;
    correct: boolean;
    streak?: number;
  }) => AttemptFeedback;
  recordGameResult: (result: Omit<GameResult, 'id' | 'playedAt'>) => GameResult;
  recordSectionCompletion: (courseId: string, sectionId: string, topic: string, topicAr?: string) => number;
  updateStreak: (courseId: string, streak: number) => void;
}

export const defaultProgressValue: ProgressContextValue = {
  progress: seedProgress,
  getSubjectProgress: courseId => seedProgress.subjects[courseId] ?? emptySubject(courseId),
  recordAttempt: () => ({ xpEarned: 0, alreadyMastered: false, newlyMastered: false }),
  recordGameResult: result => ({
    ...result,
    id: 'noop',
    playedAt: new Date().toISOString(),
  }),
  recordSectionCompletion: () => 0,
  updateStreak: () => {},
};

export const ProgressContext = createContext<ProgressContextValue>(defaultProgressValue);

export function useProgress() {
  return useContext(ProgressContext);
}

export function getTopicAnalysis(subj: SubjectProgress) {
  const stats = Object.values(subj.topicStats);
  const strengths = stats
    .filter(item => item.attempts >= 1 && item.correct / item.attempts >= 0.7)
    .sort((a, b) => b.correct / b.attempts - a.correct / a.attempts);

  const toReview = stats
    .filter(item => item.attempts >= 1 && item.correct / item.attempts < 0.7)
    .sort((a, b) => a.correct / a.attempts - b.correct / b.attempts);

  return { strengths, toReview };
}
