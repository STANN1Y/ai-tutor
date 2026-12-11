import type { QuizQuestion } from '../../lib/types';

export function evaluateAnswer(question: QuizQuestion, userAnswer: string, lang: 'en' | 'ar'): boolean {
  const cleanUser = userAnswer.trim().toLowerCase();
  if (!cleanUser) return false;
  const expectedEn = question.correctAnswer.trim().toLowerCase();
  const expectedAr = question.correctAnswerAr?.trim().toLowerCase();

  if (question.type === 'multiple-choice' || question.type === 'true-false') {
    return cleanUser === expectedEn || (expectedAr ? cleanUser === expectedAr : false);
  }

  if (cleanUser === expectedEn || (expectedAr && cleanUser === expectedAr)) return true;
  const keywords = question.acceptableKeywords ?? [];
  if (keywords.length > 0) {
    return keywords.some(kw => cleanUser.includes(kw.toLowerCase()));
  }
  const target = lang === 'ar' && expectedAr ? expectedAr : expectedEn;
  const words = target.split(/\s+/).filter(w => w.length > 3);
  return words.some(w => cleanUser.includes(w));
}
