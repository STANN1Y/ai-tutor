import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useI18n } from '../../lib/i18nContext';
import { Textarea, Button } from '../../ui';
import type { DailyCard } from '../../lib/types';
import styles from './contents.module.css';

interface DailyCardBlockProps {
  courseId: string;
  card: DailyCard | null;
}

export function DailyCardBlock({ courseId, card }: DailyCardBlockProps) {
  const { t, pick } = useI18n();
  const [answer, setAnswer] = useState('');
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: (value: string) => api.dailyCard.answer(courseId, value),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dailyCard', courseId] });
      queryClient.invalidateQueries({ queryKey: ['course', courseId] });
    },
  });

  if (!card) return null;

  const answered = card.answered || mutation.isSuccess;
  const promptText = pick(card.prompt, card.promptAr);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!answer.trim() || mutation.isPending) return;
    mutation.mutate(answer.trim());
  };

  return (
    <section className={styles.card} aria-labelledby="daily-card-title">
      <div className={styles.cardHead}>
        <span className={styles.cardBadge} id="daily-card-title">
          {t('todaysCard')}
        </span>
      </div>
      <p className={styles.cardPrompt}>{promptText}</p>
      <p className={styles.cardHint}>{t('dailyCardHint')}</p>

      {answered ? (
        <>
          <p className={styles.cardAnswered}>{t('dailyCardAnswered')}</p>
          {(card.answer || answer) && (
            <p className={styles.cardAnswer}>
              {t('dailyCardYouWrote', { answer: card.answer || answer })}
            </p>
          )}
        </>
      ) : (
        <form onSubmit={handleSubmit} className={styles.cardForm}>
          <Textarea
            aria-label={t('dailyCardAria')}
            placeholder={t('dailyCardPlaceholder')}
            value={answer}
            onChange={event => setAnswer(event.target.value)}
            rows={2}
          />
          <div className={styles.cardActions}>
            <Button type="submit" size="sm" loading={mutation.isPending}>
              {t('dailyCardSubmit')}
            </Button>
          </div>
          {mutation.isError && (
            <p className={styles.cardHint} style={{ color: 'var(--red-pencil)' }} role="alert">
              {t('dailyCardError')}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
