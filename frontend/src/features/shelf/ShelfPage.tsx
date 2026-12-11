import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../../lib/api';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import { useI18n } from '../../lib/i18nContext';
import { Button, Field, SiteControls } from '../../ui';
import { BinderCover } from './BinderCover';
import { CourseForm } from './CourseForm';
import styles from './shelf.module.css';

function AddBinder({ onClick }: { onClick: () => void }) {
  const { t } = useI18n();
  return (
    <button type="button" className={styles.addBinder} onClick={onClick} aria-label={t('addCourseAria')}>
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
        <path d="M12 5v14M5 12h14" />
      </svg>
      <span className={styles.addLabel}>{t('addCourseLabel')}</span>
    </button>
  );
}

export function ShelfPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  useDocumentTitle(`${t('brandName')} — ${t('shelfTitle')}`);
  const [showForm, setShowForm] = useState(false);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickError, setQuickError] = useState('');
  const [quickBusy, setQuickBusy] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const { data: courses = [], isLoading } = useQuery({
    queryKey: ['courses'],
    queryFn: api.courses.list,
  });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (showForm && !dialog.open) dialog.showModal();
    if (!showForm && dialog.open) dialog.close();
  }, [showForm]);

  const handleQuickCreate = async (event: FormEvent) => {
    event.preventDefault();
    const title = quickTitle.trim();
    if (!title) {
      setQuickError(t('quickSubjectError'));
      return;
    }
    setQuickError('');
    setQuickBusy(true);
    try {
      const created = await api.courses.create({ title, cover: 'cobalt' });
      await queryClient.invalidateQueries({ queryKey: ['courses'] });
      setQuickTitle('');
      navigate(`/c/${created.id}`);
    } catch (err) {
      setQuickError(err instanceof Error ? err.message : t('createCourseError'));
    } finally {
      setQuickBusy(false);
    }
  };

  const binderCaption =
    courses.length === 0
      ? t('noBindersYet')
      : courses.length === 1
        ? t('binderCountOne', { count: 1 })
        : t('binderCountMany', { count: courses.length });

  return (
    <div className={styles.page}>
      <a href="#main" className="skip-link">
        {t('skipToContent')}
      </a>
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <Link to="/" className={styles.wordmark}>
            {t('brandName')}
          </Link>
          <span className={styles.shelfCaption}>{binderCaption}</span>
        </div>
        <SiteControls />
      </header>

      <main id="main" tabIndex={-1} className={styles.main}>
        <div className={styles.shelfHead}>
          <div>
            <h1 className={styles.shelfTitle}>{t('shelfTitle')}</h1>
            <span className={styles.shelfCaption}>{t('shelfCaption')}</span>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setShowForm(true)}>
            {t('addCourseLabel')}
          </Button>
        </div>

        {isLoading ? (
          <p className={styles.shelfCaption}>{t('loading')}</p>
        ) : courses.length === 0 ? (
          <div className={styles.empty}>
            <p className={styles.emptyText}>{t('shelfEmptyPrompt')}</p>
            <form onSubmit={handleQuickCreate} className={styles.quickForm} noValidate>
              <Field
                label={t('quickSubjectLabel')}
                placeholder={t('quickSubjectPlaceholder')}
                value={quickTitle}
                onChange={e => setQuickTitle(e.target.value)}
                error={quickError}
              />
              <Button type="submit" loading={quickBusy}>
                {t('quickSubjectButton')}
              </Button>
            </form>
            <div style={{ width: 200 }}>
              <AddBinder onClick={() => setShowForm(true)} />
            </div>
          </div>
        ) : (
          <div className={styles.grid}>
            {courses.map(course => (
              <BinderCover key={course.id} course={course} />
            ))}
            <AddBinder onClick={() => setShowForm(true)} />
          </div>
        )}
      </main>

      <dialog
        ref={dialogRef}
        className={styles.dialog}
        onClose={() => setShowForm(false)}
        onClick={event => {
          if (event.target === dialogRef.current) setShowForm(false);
        }}
        aria-labelledby="course-form-title"
      >
        <CourseForm onClose={() => setShowForm(false)} />
      </dialog>
    </div>
  );
}
