import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Field, Button } from '../../ui';
import { api } from '../../lib/api';
import { useI18n } from '../../lib/i18nContext';
import type { Cover } from '../../lib/types';
import styles from './shelf.module.css';

const covers: Cover[] = ['cobalt', 'oxblood', 'forest', 'ochre'];
const coverColors: Record<Cover, string> = {
  cobalt: 'var(--cover-cobalt)',
  oxblood: 'var(--cover-oxblood)',
  forest: 'var(--cover-forest)',
  ochre: 'var(--cover-ochre)',
};

interface CourseFormProps {
  onClose: () => void;
}

export function CourseForm({ onClose }: CourseFormProps) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [term, setTerm] = useState('');
  const [cover, setCover] = useState<Cover>('cobalt');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const coverLabels: Record<Cover, string> = {
    cobalt: t('coverCobalt'),
    oxblood: t('coverOxblood'),
    forest: t('coverForest'),
    ochre: t('coverOchre'),
  };

  const validate = () => {
    const next: Record<string, string> = {};
    if (!title.trim()) next.title = t('courseTitleError');
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!validate()) return;
    setSubmitting(true);
    try {
      const course = await api.courses.create({
        code: code.trim() ? code.trim().toUpperCase() : undefined,
        title: title.trim(),
        term: term.trim() || undefined,
        cover,
      });
      await queryClient.invalidateQueries({ queryKey: ['courses'] });
      onClose();
      navigate(`/c/${course.id}`);
    } catch (err) {
      setErrors({ submit: err instanceof Error ? err.message : t('createCourseError') });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className={styles.form} noValidate>
      <div className={styles.formHead}>
        <h2 className={styles.formTitle} id="course-form-title">
          {t('newBinderTitle')}
        </h2>
        <p className={styles.formHint}>{t('newBinderHint')}</p>
      </div>

      <Field
        label={t('courseTitleLabel')}
        value={title}
        onChange={event => setTitle(event.target.value)}
        error={errors.title}
        placeholder={t('courseTitlePlaceholder')}
        autoFocus
      />

      <div className={styles.formGrid}>
        <Field
          label={t('courseCodeLabel')}
          value={code}
          onChange={event => setCode(event.target.value.toUpperCase())}
          error={errors.code}
          placeholder={t('courseCodePlaceholder')}
          maxLength={14}
        />
        <Field
          label={t('termLabel')}
          value={term}
          onChange={event => setTerm(event.target.value)}
          placeholder={t('termPlaceholder')}
        />
      </div>

      <fieldset className={styles.covers}>
        <legend className={styles.coversLegend}>{t('coverLegend')}</legend>
        {covers.map(option => (
          <label
            key={option}
            className={`${styles.swatch} ${cover === option ? styles.swatchActive : ''}`}
            style={{ background: coverColors[option] }}
          >
            <input
              type="radio"
              name="cover"
              value={option}
              checked={cover === option}
              onChange={() => setCover(option)}
              className="sr-only"
            />
            <span className="sr-only">{coverLabels[option]}</span>
          </label>
        ))}
      </fieldset>

      {errors.submit && (
        <p className={styles.submitError} role="alert">
          {errors.submit}
        </p>
      )}

      <div className={styles.formActions}>
        <Button type="submit" loading={submitting}>
          {t('createBinder')}
        </Button>
        <Button type="button" variant="ghost" onClick={onClose} disabled={submitting}>
          {t('cancel')}
        </Button>
      </div>
    </form>
  );
}
