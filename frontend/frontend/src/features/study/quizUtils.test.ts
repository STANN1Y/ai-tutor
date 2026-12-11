import { describe, it, expect } from 'vitest';
import { evaluateAnswer } from './quizUtils';
import type { QuizQuestion } from '../../lib/types';

const baseCitation = {
  id: 'c1',
  sourceId: 's1',
  title: 'Test Source',
  page: 1,
  quote: 'Sample quote',
};

describe('evaluateAnswer', () => {
  it('checks multiple choice in English and Arabic', () => {
    const q: QuizQuestion = {
      id: 'q1',
      courseId: 'c1',
      sourceId: 's1',
      topic: 'Memory',
      type: 'multiple-choice',
      difficulty: 'medium',
      prompt: 'Prompt',
      options: ['Episodic', 'Semantic'],
      optionsAr: ['عرضية', 'دلالية'],
      correctAnswer: 'Episodic',
      correctAnswerAr: 'عرضية',
      hint: 'Hint',
      explanation: 'Exp',
      citation: baseCitation,
    };

    expect(evaluateAnswer(q, 'Episodic', 'en')).toBe(true);
    expect(evaluateAnswer(q, 'عرضية', 'ar')).toBe(true);
    expect(evaluateAnswer(q, 'Semantic', 'en')).toBe(false);
  });

  it('matches short-answer acceptable keywords', () => {
    const q: QuizQuestion = {
      id: 'q2',
      courseId: 'c1',
      sourceId: 's1',
      topic: 'Learning',
      type: 'short-answer',
      difficulty: 'hard',
      prompt: 'Prompt',
      correctAnswer: 'Hits and false alarms both increase.',
      acceptableKeywords: ['false alarm', 'hit'],
      hint: 'Hint',
      explanation: 'Exp',
      citation: baseCitation,
    };

    expect(evaluateAnswer(q, 'You get more false alarms and hits', 'en')).toBe(true);
    expect(evaluateAnswer(q, 'Nothing changes', 'en')).toBe(false);
  });
});
