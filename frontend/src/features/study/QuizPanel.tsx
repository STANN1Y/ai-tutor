import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useI18n } from '../../lib/i18nContext';
import { useProgress, type AttemptFeedback } from '../../lib/progressContext';
import type { Citation, QuizQuestion, QuizQuestionType, StudyScope } from '../../lib/types';
import { Button, Field, Select } from '../../ui';
import { evaluateAnswer } from './quizUtils';
import styles from './study.module.css';

interface QuizPanelProps {
  courseId: string;
  scope: StudyScope;
  hasScope: boolean;
  onOpenCitation: (citation: Citation) => void;
}

export function QuizPanel({ courseId, scope, hasScope, onOpenCitation }: QuizPanelProps) {
  const { t, pick, lang } = useI18n();
  const { recordAttempt } = useProgress();

  const [count, setCount] = useState<number>(5);
  const [questionType, setQuestionType] = useState<QuizQuestionType>('mixed');
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState('');
  const [submitted, setSubmitted] = useState<{
    correct: boolean;
    feedback: AttemptFeedback;
  } | null>(null);
  const [results, setResults] = useState<Array<{ correct: boolean; xp: number }>>([]);
  const [finished, setFinished] = useState(false);

  const mutation = useMutation({
    mutationFn: () =>
      api.study.generateQuiz(courseId, scope, {
        count,
        type: questionType,
      }),
    onSuccess: data => {
      setQuestions(data);
      setCurrentIndex(0);
      setSelectedAnswer('');
      setSubmitted(null);
      setResults([]);
      setFinished(false);
    },
  });

  const startQuiz = () => {
    if (!hasScope) return;
    mutation.mutate();
  };

  const currentQuestion = questions[currentIndex];

  const handleSubmitAnswer = (event: FormEvent) => {
    event.preventDefault();
    if (!currentQuestion || !selectedAnswer.trim() || submitted) return;
    const isCorrect = evaluateAnswer(currentQuestion, selectedAnswer, lang);
    const feedback = recordAttempt({
      courseId,
      questionId: currentQuestion.id,
      topic: currentQuestion.topic,
      topicAr: currentQuestion.topicAr,
      difficulty: currentQuestion.difficulty,
      correct: isCorrect,
    });
    setSubmitted({ correct: isCorrect, feedback });
    setResults(prev => [...prev, { correct: isCorrect, xp: feedback.xpEarned }]);
  };

  const handleNext = () => {
    if (currentIndex + 1 >= questions.length) {
      setFinished(true);
    } else {
      setCurrentIndex(prev => prev + 1);
      setSelectedAnswer('');
      setSubmitted(null);
    }
  };

  const totalCorrect = results.filter(r => r.correct).length;
  const totalXp = results.reduce((sum, r) => sum + r.xp, 0);

  return (
    <section className={styles.panel} aria-labelledby="quiz-heading">
      <div className={styles.panelHead}>
        <h2 className={styles.panelTitle} id="quiz-heading">
          {t('quizConfigTitle')}
        </h2>
      </div>

      <div className={styles.quizConfigGrid}>
        <Field
          label={t('questionCountLabel')}
          type="number"
          min="1"
          max="50"
          value={String(count)}
          onChange={e => {
            const n = Number(e.target.value);
            if (!isNaN(n) && n >= 1 && n <= 50) setCount(n);
          }}
          disabled={mutation.isPending}
        />

        <Select
          label={t('questionTypeLabel')}
          value={questionType}
          onChange={e => setQuestionType(e.target.value as QuizQuestionType)}
          disabled={mutation.isPending}
        >
          <option value="mixed">{t('typeMixed')}</option>
          <option value="multiple-choice">{t('typeMcq')}</option>
          <option value="short-answer">{t('typeShort')}</option>
          <option value="true-false">{t('typeTf')}</option>
        </Select>
      </div>

      <div className={styles.panelActions}>
        <Button onClick={startQuiz} disabled={!hasScope} loading={mutation.isPending}>
          {t('startQuizBtn')}
        </Button>
      </div>

      {!hasScope && <p className={styles.emptyNotice}>{t('scopeEmptyWarning')}</p>}

      {mutation.isPending && (
        <p className={styles.processingText} role="status" aria-live="polite">
          {t('quizGenerating')}
        </p>
      )}

      {mutation.isError && (
        <p className={styles.errorText} role="alert">
          {t('quizError')}
        </p>
      )}

      {finished && questions.length > 0 && (
        <div className={styles.resultBox}>
          <h3 className={styles.resultTitle}>{t('quizCompleteTitle')}</h3>
          <p className={styles.resultScore}>
            {t('quizScoreText', {
              correct: totalCorrect,
              total: questions.length,
              pct: Math.round((totalCorrect / questions.length) * 100),
            })}
          </p>
          <p className={styles.resultXp}>{t('quizXpEarned', { xp: totalXp })}</p>
          <Button variant="secondary" onClick={startQuiz}>
            {t('retakeQuizBtn')}
          </Button>
        </div>
      )}

      {!finished && currentQuestion && (
        <form onSubmit={handleSubmitAnswer} className={styles.questionCard}>
          <div className={styles.questionMeta}>
            <span>
              {t('questionProgress', {
                current: currentIndex + 1,
                total: questions.length,
              })}
            </span>
            <span>{pick(currentQuestion.topic, currentQuestion.topicAr)}</span>
          </div>

          <h3 className={styles.questionPrompt}>
            {pick(currentQuestion.prompt, currentQuestion.promptAr)}
          </h3>

          {(currentQuestion.type === 'multiple-choice' || currentQuestion.type === 'true-false') && (
            <fieldset className={styles.optionsFieldset}>
              <legend className="sr-only">
                {pick(currentQuestion.prompt, currentQuestion.promptAr)}
              </legend>
              {(lang === 'ar' && currentQuestion.optionsAr
                ? currentQuestion.optionsAr
                : currentQuestion.options ?? []
              ).map((option, idx) => (
                <label
                  key={idx}
                  className={`${styles.optionRow} ${
                    selectedAnswer === option ? styles.optionRowSelected : ''
                  }`}
                >
                  <input
                    type="radio"
                    name={`quiz-${currentQuestion.id}`}
                    value={option}
                    checked={selectedAnswer === option}
                    onChange={() => setSelectedAnswer(option)}
                    disabled={!!submitted}
                  />
                  <span>{option}</span>
                </label>
              ))}
            </fieldset>
          )}

          {currentQuestion.type === 'short-answer' && (
            <Field
              label={t('yourAnswerLabel')}
              placeholder={t('shortAnswerPlaceholder')}
              value={selectedAnswer}
              onChange={e => setSelectedAnswer(e.target.value)}
              disabled={!!submitted}
            />
          )}

          {!submitted ? (
            <div className={styles.panelActions}>
              <Button type="submit" disabled={!selectedAnswer.trim()}>
                {t('submitAnswerBtn')}
              </Button>
            </div>
          ) : (
            <div
              className={`${styles.feedbackBox} ${
                submitted.correct ? styles.feedbackCorrect : styles.feedbackWrong
              }`}
              role="status"
            >
              <p className={styles.feedbackTitle}>
                {submitted.correct ? t('correctFeedback') : t('incorrectFeedback')}
              </p>
              {!submitted.correct && (
                <p className={styles.feedbackExpected}>
                  {t('expectedAnswer', {
                    answer: pick(currentQuestion.correctAnswer, currentQuestion.correctAnswerAr),
                  })}
                </p>
              )}
              <p className={styles.feedbackExplanation}>
                {pick(currentQuestion.explanation, currentQuestion.explanationAr)}
              </p>
              {submitted.correct && submitted.feedback.xpEarned > 0 && (
                <p className={styles.xpNotice}>
                  {t('quizXpEarned', { xp: submitted.feedback.xpEarned })}
                </p>
              )}
              {submitted.correct && submitted.feedback.alreadyMastered && (
                <p className={styles.repeatNotice}>{t('repeatMasteryNote')}</p>
              )}
              <div className={styles.feedbackFooter}>
                <button
                  type="button"
                  className={styles.citationBtn}
                  onClick={() => onOpenCitation(currentQuestion.citation)}
                >
                  {t('revisitSourceBtn')}: {pick(currentQuestion.citation.title, currentQuestion.citation.titleAr)}, p.{' '}
                  {currentQuestion.citation.page}
                </button>
                <Button type="button" onClick={handleNext}>
                  {currentIndex + 1 >= questions.length
                    ? t('finishQuizBtn')
                    : t('nextQuestionBtn')}
                </Button>
              </div>
            </div>
          )}
        </form>
      )}
    </section>
  );
}
