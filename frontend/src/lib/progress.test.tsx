import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ProgressProvider } from './progress';
import { getLevelInfo, getTopicAnalysis, useProgress } from './progressContext';

function ProgressHarness() {
  const { progress, getSubjectProgress, recordAttempt } = useProgress();
  const subj = getSubjectProgress('course-test');

  return (
    <div>
      <span data-testid="total-xp">{progress.totalXp}</span>
      <span data-testid="subj-xp">{subj.xp}</span>
      <button
        type="button"
        onClick={() =>
          recordAttempt({
            courseId: 'course-test',
            questionId: 'q-1',
            topic: 'Topic A',
            difficulty: 'easy',
            correct: true,
            streak: 1,
          })
        }
      >
        Master Easy
      </button>
      <button
        type="button"
        onClick={() =>
          recordAttempt({
            courseId: 'course-test',
            questionId: 'q-1',
            topic: 'Topic A',
            difficulty: 'hard',
            correct: true,
            streak: 2,
          })
        }
      >
        Upgrade Hard
      </button>
    </div>
  );
}

describe('progress mastery engine', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('starts empty in real mode (no demo progress leak)', () => {
    vi.stubEnv('VITE_ENABLE_MOCKS', 'false');
    render(
      <ProgressProvider>
        <ProgressHarness />
      </ProgressProvider>
    );
    expect(screen.getByTestId('total-xp')).toHaveTextContent('0');
    expect(screen.getByTestId('subj-xp')).toHaveTextContent('0');
  });

  it('computes levels and XP remainder cleanly', () => {
    expect(getLevelInfo(0)).toEqual({ level: 1, intoLevel: 0, needed: 100, pct: 0, nextLevel: 2 });
    expect(getLevelInfo(135)).toEqual({ level: 2, intoLevel: 35, needed: 100, pct: 35, nextLevel: 3 });
  });

  it('prevents repeat XP farming on already-mastered easy questions and awards delta on harder tiers', () => {
    render(
      <ProgressProvider>
        <ProgressHarness />
      </ProgressProvider>
    );

    expect(screen.getByTestId('subj-xp')).toHaveTextContent('0');

    // First easy mastery awards +15 XP
    fireEvent.click(screen.getByText('Master Easy'));
    expect(screen.getByTestId('subj-xp')).toHaveTextContent('15');

    // Repeating same easy question awards 0 XP
    fireEvent.click(screen.getByText('Master Easy'));
    expect(screen.getByTestId('subj-xp')).toHaveTextContent('15');

    // Mastering the same item at hard tier (40 XP) awards only the delta (+25 XP)
    fireEvent.click(screen.getByText('Upgrade Hard'));
    expect(screen.getByTestId('subj-xp')).toHaveTextContent('40');
  });

  it('separates strengths and topics to review by accuracy threshold', () => {
    const analysis = getTopicAnalysis({
      courseId: 'x',
      xp: 40,
      bestStreak: 2,
      masteredQuestionIds: [],
      masteredQuestionTiers: {},
      topicStats: {
        Strong: { topic: 'Strong', correct: 4, attempts: 5 },
        Weak: { topic: 'Weak', correct: 1, attempts: 4 },
      },
    });

    expect(analysis.strengths.map(s => s.topic)).toEqual(['Strong']);
    expect(analysis.toReview.map(s => s.topic)).toEqual(['Weak']);
  });
});
