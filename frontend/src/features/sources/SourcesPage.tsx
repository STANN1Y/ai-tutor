import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { api, type AddRichSourceInput, type UpdateSourceInput } from '../../lib/api';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import { useI18n, type TranslationKey } from '../../lib/i18nContext';
import type { Source, SourceChapter, SourceGroup, SourceKind } from '../../lib/types';
import { Button, Field, Select, SiteControls, Textarea } from '../../ui';
import styles from './sources.module.css';

type AddTab = 'file' | 'link' | 'paste';

const GROUP_ORDER: SourceGroup[] = [
  'needs-review',
  'books',
  'lectures',
  'explanations',
  'exams',
  'other',
];

const GROUP_LABEL_KEYS: Record<SourceGroup, TranslationKey> = {
  books: 'groupBooks',
  lectures: 'groupLectures',
  explanations: 'groupExplanations',
  exams: 'groupExams',
  other: 'groupOther',
  'needs-review': 'groupNeedsReview',
};

const KIND_LABEL_KEYS: Record<SourceKind, TranslationKey> = {
  book: 'kindBook',
  pdf: 'kindPdf',
  slides: 'kindSlides',
  notes: 'kindNotes',
  explanation: 'kindExplanation',
  'past-exam': 'kindPastExam',
  'question-set': 'kindQuestionSet',
  link: 'kindLink',
  'pasted-text': 'kindPastedText',
  other: 'kindOther',
};

export function SourcesPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { t, pick } = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);

  const [addTab, setAddTab] = useState<AddTab>('file');
  const [dropping, setDropping] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [fileKind, setFileKind] = useState<SourceKind | ''>('');
  const [groupOverride, setGroupOverride] = useState<SourceGroup | ''>('');
  const [examYear, setExamYear] = useState('');
  const [examType, setExamType] = useState('');

  // Web link form
  const [linkUrl, setLinkUrl] = useState('');
  const [linkTitle, setLinkTitle] = useState('');
  const [linkGroup, setLinkGroup] = useState<SourceGroup | ''>('');

  // Pasted text form
  const [pasteTitle, setPasteTitle] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [pasteKind, setPasteKind] = useState<SourceKind>('pasted-text');
  const [pasteGroup, setPasteGroup] = useState<SourceGroup | ''>('');

  const [formError, setFormError] = useState<string | null>(null);
  const [filterGroup, setFilterGroup] = useState<SourceGroup | 'all'>('all');
  const [expandedBooks, setExpandedBooks] = useState<Record<string, boolean>>({});
  const [editingSource, setEditingSource] = useState<Source | null>(null);
  const [inspectingSource, setInspectingSource] = useState<Source | null>(null);

  const { data: course } = useQuery({
    queryKey: ['course', id],
    queryFn: () => api.courses.get(id!),
    enabled: !!id,
  });

  useDocumentTitle(
    course
      ? `${t('sourcesNav')} — ${course.code} — ${t('brandName')}`
      : `${t('sourcesNav')} — ${t('brandName')}`
  );

  const { data: sources = [], isLoading } = useQuery({
    queryKey: ['sources', id],
    queryFn: () => api.courses.listSources(id!),
    enabled: !!id,
  });

  const addFileMutation = useMutation({
    mutationFn: (selected: File[]) =>
      api.courses.addSource(id!, selected, {
        kind: fileKind || undefined,
        group: groupOverride || undefined,
        examYear: examYear.trim() || undefined,
        examType: examType.trim() || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sources', id] });
      setFiles([]);
      setFileKind('');
      setGroupOverride('');
      setExamYear('');
      setExamType('');
      setFormError(null);
    },
  });

  const addRichMutation = useMutation({
    mutationFn: (payload: AddRichSourceInput) => api.courses.addRichSource(id!, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sources', id] });
      setLinkUrl('');
      setLinkTitle('');
      setLinkGroup('');
      setPasteTitle('');
      setPasteText('');
      setPasteGroup('');
      setFormError(null);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ sourceId, patch }: { sourceId: string; patch: UpdateSourceInput }) =>
      api.courses.updateSource(id!, sourceId, patch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sources', id] });
      setEditingSource(null);
    },
  });

  const handleDragOver = (event: React.DragEvent) => {
    event.preventDefault();
    setDropping(true);
  };

  const handleDragLeave = (event: React.DragEvent) => {
    event.preventDefault();
    setDropping(false);
  };

  const acceptFile = (candidate: File | undefined) => {
    if (!candidate) return;
    if (candidate.size > 50 * 1024 * 1024) {
      setFormError(t('errorFileTooLarge'));
      return;
    }
    setFormError(null);
    setFiles(prev => [...prev, candidate]);
  };

  const handleDrop = (event: React.DragEvent) => {
    event.preventDefault();
    setDropping(false);
    for (const file of event.dataTransfer.files) {
      acceptFile(file);
    }
  };

  const handleSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    for (const file of event.target.files ?? []) {
      acceptFile(file);
    }
    event.target.value = '';
  };

  const handleLinkSubmit = (event: FormEvent) => {
    event.preventDefault();
    const rawUrl = linkUrl.trim();
    if (!/^https?:\/\/\S+/i.test(rawUrl)) {
      setFormError(t('errorInvalidUrl'));
      return;
    }
    setFormError(null);
    const derivedTitle = linkTitle.trim() || rawUrl.replace(/^https?:\/\//i, '').slice(0, 60);
    addRichMutation.mutate({
      title: derivedTitle,
      kind: 'link',
      group: linkGroup || undefined,
      url: rawUrl,
    });
  };

  const handlePasteSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!pasteTitle.trim() || !pasteText.trim()) {
      setFormError(t('errorEmptyPaste'));
      return;
    }
    setFormError(null);
    addRichMutation.mutate({
      title: pasteTitle.trim(),
      kind: pasteKind,
      group: pasteGroup || undefined,
      pastedText: pasteText.trim(),
    });
  };

  const grouped = useMemo(() => {
    const map: Record<SourceGroup, Source[]> = {
      'needs-review': [],
      books: [],
      lectures: [],
      explanations: [],
      exams: [],
      other: [],
    };
    for (const src of sources) {
      const grp = src.group || 'other';
      if (!map[grp]) map.other.push(src);
      else map[grp].push(src);
    }
    return map;
  }, [sources]);

  const isProcessing = addFileMutation.isPending || addRichMutation.isPending;
  const showExamMeta =
    fileKind === 'past-exam' || fileKind === 'question-set' || groupOverride === 'exams';

  if (isLoading) {
    return <p className={styles.loading}>{t('loading')}</p>;
  }

  const visibleGroups =
    filterGroup === 'all'
      ? GROUP_ORDER.filter(grp => grouped[grp].length > 0)
      : [filterGroup].filter(grp => grouped[grp].length > 0);

  return (
    <div className={styles.page}>
      <a href="#main" className="skip-link">
        {t('skipToContent')}
      </a>
      <header className={styles.header}>
        <Link to={`/c/${id}`} className={styles.back}>
          <svg
            className="flip-rtl"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
          {t('sourcesNav')}
        </Link>
        <div className={styles.headerRight}>
          <Link to={`/c/${id}/study`} className={styles.studyLink}>
            {t('studyNav')}
          </Link>
          <span className={styles.headerCode}>{course?.code}</span>
          <SiteControls />
        </div>
      </header>

      <main id="main" tabIndex={-1} className={styles.main}>
        <h1 className={styles.title}>{t('sourcesTitle')}</h1>
        <p className={styles.intro}>{t('sourcesIntro')}</p>
        {import.meta.env.VITE_ENABLE_MOCKS === 'true' && (
          <p className={styles.demoNote}>{t('demoNotice')}</p>
        )}

        <div className={styles.addTabs} role="tablist" aria-label={t('sourcesTitle')}>
          <button
            type="button"
            role="tab"
            aria-selected={addTab === 'file'}
            className={`${styles.addTab} ${addTab === 'file' ? styles.addTabActive : ''}`}
            onClick={() => {
              setAddTab('file');
              setFormError(null);
            }}
          >
            {t('tabUploadFile')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={addTab === 'link'}
            className={`${styles.addTab} ${addTab === 'link' ? styles.addTabActive : ''}`}
            onClick={() => {
              setAddTab('link');
              setFormError(null);
            }}
          >
            {t('tabWebLink')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={addTab === 'paste'}
            className={`${styles.addTab} ${addTab === 'paste' ? styles.addTabActive : ''}`}
            onClick={() => {
              setAddTab('paste');
              setFormError(null);
            }}
          >
            {t('tabPasteText')}
          </button>
        </div>

        {addTab === 'file' && (
          <div role="tabpanel" className={styles.addPanel}>
            <input
              ref={inputRef}
              type="file"
              id="file-upload"
              accept=".pdf,.ppt,.pptx,.txt,.md,.doc,.docx,.csv"
              multiple
              onChange={handleSelect}
              className="sr-only"
              aria-label={t('dropTitle')}
            />

            <button
              type="button"
              className={`${styles.dropzone} ${dropping ? styles.dropping : ''}`}
              onClick={() => inputRef.current?.click()}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />
              </svg>
              <span className={styles.dropTitle}>{files.length > 0 ? t('filesSelected', { count: files.length }) : t('dropTitle')}</span>
              <span className={styles.dropHint}>{t('dropHint')}</span>
            </button>

            {files.length > 0 && (
              <div className={styles.stagedBox}>
                <ul className={styles.fileList}>
                  {files.map((file, idx) => (
                    <li key={idx} className={styles.fileRow}>
                      <div className={styles.fileInfo}>
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                          <polyline points="14 2 14 8 20 8" />
                        </svg>
                        <div>
                          <p className={styles.fileName}>{file.name}</p>
                          <p className={styles.fileSize}>{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        className={styles.remove}
                        onClick={() => setFiles(prev => prev.filter((_, i) => i !== idx))}
                        aria-label={t('removeFile')}
                      >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                          <line x1="18" y1="6" x2="6" y2="18" />
                          <line x1="6" y1="6" x2="18" y2="18" />
                        </svg>
                      </button>
                    </li>
                  ))}
                </ul>

                <div className={styles.metaGrid}>
                  <Select
                    label={t('sourceKindLabel')}
                    value={fileKind}
                    onChange={e => setFileKind(e.target.value as SourceKind | '')}
                  >
                    <option value="">{t('autoDetectOption')}</option>
                    <option value="book">{t('kindBook')}</option>
                    <option value="pdf">{t('kindPdf')}</option>
                    <option value="slides">{t('kindSlides')}</option>
                    <option value="notes">{t('kindNotes')}</option>
                    <option value="explanation">{t('kindExplanation')}</option>
                    <option value="past-exam">{t('kindPastExam')}</option>
                    <option value="question-set">{t('kindQuestionSet')}</option>
                    <option value="other">{t('kindOther')}</option>
                  </Select>

                  <Select
                    label={t('sourceGroupOverrideLabel')}
                    value={groupOverride}
                    onChange={e => setGroupOverride(e.target.value as SourceGroup | '')}
                  >
                    <option value="">{t('autoDetectOption')}</option>
                    <option value="books">{t('groupBooks')}</option>
                    <option value="lectures">{t('groupLectures')}</option>
                    <option value="explanations">{t('groupExplanations')}</option>
                    <option value="exams">{t('groupExams')}</option>
                    <option value="other">{t('groupOther')}</option>
                    <option value="needs-review">{t('groupNeedsReview')}</option>
                  </Select>
                </div>

                {showExamMeta && (
                  <div className={styles.metaGrid}>
                    <Field
                      label={t('examYearLabel')}
                      placeholder={t('examYearPlaceholder')}
                      value={examYear}
                      onChange={e => setExamYear(e.target.value)}
                    />
                    <Field
                      label={t('examTypeLabel')}
                      placeholder={t('examTypePlaceholder')}
                      value={examType}
                      onChange={e => setExamType(e.target.value)}
                    />
                  </div>
                )}

                <div className={styles.actions}>
                  <Button onClick={() => addFileMutation.mutate([...files])} loading={addFileMutation.isPending}>
                    {t('addToCourse')}
                  </Button>
                  <Button variant="ghost" onClick={() => setFiles([])} disabled={addFileMutation.isPending}>
                    {t('cancel')}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {addTab === 'link' && (
          <form role="tabpanel" onSubmit={handleLinkSubmit} className={styles.richForm} noValidate>
            <Field
              label={t('webLinkUrlLabel')}
              type="url"
              placeholder={t('webLinkUrlPlaceholder')}
              value={linkUrl}
              onChange={e => setLinkUrl(e.target.value)}
            />
            <div className={styles.metaGrid}>
              <Field
                label={t('webLinkTitleLabel')}
                placeholder={t('webLinkTitlePlaceholder')}
                value={linkTitle}
                onChange={e => setLinkTitle(e.target.value)}
              />
              <Select
                label={t('sourceGroupOverrideLabel')}
                value={linkGroup}
                onChange={e => setLinkGroup(e.target.value as SourceGroup | '')}
              >
                <option value="">{t('autoDetectOption')}</option>
                <option value="books">{t('groupBooks')}</option>
                <option value="lectures">{t('groupLectures')}</option>
                <option value="explanations">{t('groupExplanations')}</option>
                <option value="exams">{t('groupExams')}</option>
                <option value="other">{t('groupOther')}</option>
              </Select>
            </div>
            <div className={styles.actions}>
              <Button type="submit" loading={addRichMutation.isPending}>
                {t('addLinkBtn')}
              </Button>
            </div>
          </form>
        )}

        {addTab === 'paste' && (
          <form role="tabpanel" onSubmit={handlePasteSubmit} className={styles.richForm} noValidate>
            <div className={styles.metaGrid}>
              <Field
                label={t('pasteTitleLabel')}
                placeholder={t('pasteTitlePlaceholder')}
                value={pasteTitle}
                onChange={e => setPasteTitle(e.target.value)}
              />
              <Select
                label={t('sourceKindLabel')}
                value={pasteKind}
                onChange={e => setPasteKind(e.target.value as SourceKind)}
              >
                <option value="pasted-text">{t('kindPastedText')}</option>
                <option value="notes">{t('kindNotes')}</option>
                <option value="explanation">{t('kindExplanation')}</option>
                <option value="question-set">{t('kindQuestionSet')}</option>
                <option value="other">{t('kindOther')}</option>
              </Select>
            </div>
            <Textarea
              label={t('pasteTextLabel')}
              placeholder={t('pasteTextPlaceholder')}
              value={pasteText}
              onChange={e => setPasteText(e.target.value)}
              rows={4}
            />
            <Select
              label={t('sourceGroupOverrideLabel')}
              value={pasteGroup}
              onChange={e => setPasteGroup(e.target.value as SourceGroup | '')}
            >
              <option value="">{t('autoDetectOption')}</option>
              <option value="explanations">{t('groupExplanations')}</option>
              <option value="lectures">{t('groupLectures')}</option>
              <option value="exams">{t('groupExams')}</option>
              <option value="books">{t('groupBooks')}</option>
              <option value="other">{t('groupOther')}</option>
            </Select>
            <div className={styles.actions}>
              <Button type="submit" loading={addRichMutation.isPending}>
                {t('addPastedBtn')}
              </Button>
            </div>
          </form>
        )}

        {isProcessing && (
          <p className={styles.processingBanner} role="status" aria-live="polite">
            {t('processingBanner')}
          </p>
        )}

        {(formError || addFileMutation.isError || addRichMutation.isError) && (
          <p className={styles.error} role="alert">
            {formError || t('errorSimulateUpload')}
          </p>
        )}

        <section className={styles.sources} aria-labelledby="sources-title">
          <div className={styles.sourcesHead}>
            <h2 className={styles.sourcesTitle} id="sources-title">
              {t('indexedSourcesTitle')}
            </h2>
            <span className={styles.sourcesCount}>
              {t('totalCount', { count: sources.length })}
            </span>
          </div>

          {sources.length > 0 && (
            <div className={styles.filterRow} role="group" aria-label={t('indexedSourcesTitle')}>
              <button
                type="button"
                className={`${styles.filterChip} ${filterGroup === 'all' ? styles.filterChipActive : ''}`}
                onClick={() => setFilterGroup('all')}
              >
                {t('filterAll')} ({sources.length})
              </button>
              {GROUP_ORDER.map(grp => {
                const count = grouped[grp].length;
                if (count === 0) return null;
                return (
                  <button
                    key={grp}
                    type="button"
                    className={`${styles.filterChip} ${
                      filterGroup === grp ? styles.filterChipActive : ''
                    } ${grp === 'needs-review' ? styles.filterReview : ''}`}
                    onClick={() => setFilterGroup(grp)}
                  >
                    {t(GROUP_LABEL_KEYS[grp])} ({count})
                  </button>
                );
              })}
            </div>
          )}

          {sources.length === 0 ? (
            <p className={styles.emptySources}>{t('emptySources')}</p>
          ) : (
            <div className={styles.groupsStack}>
              {visibleGroups.map(grp => (
                <div
                  key={grp}
                  className={`${styles.groupSection} ${
                    grp === 'needs-review' ? styles.groupNeedsReview : ''
                  }`}
                >
                  <div className={styles.groupHeader}>
                    <h3 className={styles.groupTitle}>{t(GROUP_LABEL_KEYS[grp])}</h3>
                    <span className={styles.groupCount}>{grouped[grp].length}</span>
                  </div>
                  <ul className={styles.sourceList}>
                    {grouped[grp].map(source => {
                      const title = pick(source.title, source.titleAr);
                      const isExpanded = !!expandedBooks[source.id];
                      const hasChapters = (source.chapters?.length ?? 0) > 0;
                      const reviewReason = pick(source.reviewReason, source.reviewReasonAr);
                      const examTypeText = pick(source.examType, source.examTypeAr);
                      const groupChanged = source.autoGroup && source.autoGroup !== source.group;

                      return (
                        <li key={source.id} className={styles.sourceRow}>
                          <div className={styles.sourceMain}>
                            <div className={styles.sourceTopLine}>
                              <p className={styles.sourceTitle}>{title}</p>
                              {source.group === 'needs-review' && (
                                <span className={styles.reviewBadge}>{t('needsReviewBadge')}</span>
                              )}
                              {(source.originalFileName || source.url || source.pastedText) && (
                                <span className={styles.preservedBadge}>{t('originalPreserved')}</span>
                              )}
                            </div>

                            <p className={styles.sourceMeta}>
                              {t(KIND_LABEL_KEYS[source.kind] ?? 'kindOther')}
                              {source.pages ? ` · ${t('pagesCount', { count: source.pages })}` : ''}
                              {hasChapters ? ` · ${t('chaptersCount', { count: source.chapters!.length })}` : ''}
                              {(source.examYear || examTypeText) &&
                                ` · ${[source.examYear, examTypeText].filter(Boolean).join(' · ')}`}
                            </p>

                            {reviewReason && source.group === 'needs-review' && (
                              <p className={styles.reviewReason}>{reviewReason}</p>
                            )}

                            {groupChanged && (
                              <p className={styles.reassignedNote}>
                                {t('autoClassifiedAs', { group: t(GROUP_LABEL_KEYS[source.autoGroup]) })}
                              </p>
                            )}

                            {hasChapters && isExpanded && (
                              <ul className={styles.chapterList}>
                                {source.chapters!.map(ch => (
                                  <li key={ch.id} className={styles.chapterItem}>
                                    <span>{pick(ch.title, ch.titleAr)}</span>
                                    {ch.pageRange && (
                                      <span className={styles.chapterPages}>{ch.pageRange}</span>
                                    )}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>

                          <div className={styles.sourceActions}>
                            <span className={styles.sourceDate}>
                              {t('addedOn', {
                                date: new Date(source.addedAt).toLocaleDateString(),
                              })}
                            </span>
                            <div className={styles.rowButtons}>
                              {hasChapters && (
                                <button
                                  type="button"
                                  className={styles.inlineBtn}
                                  onClick={() =>
                                    setExpandedBooks(prev => ({
                                      ...prev,
                                      [source.id]: !prev[source.id],
                                    }))
                                  }
                                >
                                  {isExpanded ? t('hideChapters') : t('showChapters')}
                                </button>
                              )}
                              {source.group === 'needs-review' && (
                                <button
                                  type="button"
                                  className={styles.inlineBtnAccent}
                                  onClick={() =>
                                    updateMutation.mutate({
                                      sourceId: source.id,
                                      patch: { group: 'lectures', needsReview: false },
                                    })
                                  }
                                >
                                  {t('confirmCategory')}
                                </button>
                              )}
                              {(source.originalFileName || source.url || source.pastedText) && (
                                <button
                                  type="button"
                                  className={styles.inlineBtn}
                                  onClick={() => setInspectingSource(source)}
                                >
                                  {t('viewOriginalBtn')}
                                </button>
                              )}
                              <button
                                type="button"
                                className={styles.inlineBtn}
                                onClick={() => setEditingSource(source)}
                              >
                                {t('organizeBtn')}
                              </button>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      <ReorganizeDialog
        source={editingSource}
        onClose={() => setEditingSource(null)}
        onSave={(sourceId, patch) => updateMutation.mutate({ sourceId, patch })}
        saving={updateMutation.isPending}
      />

      <OriginalDialog source={inspectingSource} onClose={() => setInspectingSource(null)} />
    </div>
  );
}

function ReorganizeDialog({
  source,
  onClose,
  onSave,
  saving,
}: {
  source: Source | null;
  onClose: () => void;
  onSave: (sourceId: string, patch: UpdateSourceInput) => void;
  saving: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (source && !dialog.open) dialog.showModal();
    if (!source && dialog.open) dialog.close();
  }, [source]);

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      onClose={onClose}
      onClick={event => {
        if (event.target === ref.current) onClose();
      }}
      aria-labelledby="reorganize-title"
    >
      {source && (
        <ReorganizeForm
          key={source.id}
          source={source}
          onClose={onClose}
          onSave={onSave}
          saving={saving}
        />
      )}
    </dialog>
  );
}

function ReorganizeForm({
  source,
  onClose,
  onSave,
  saving,
}: {
  source: Source;
  onClose: () => void;
  onSave: (sourceId: string, patch: UpdateSourceInput) => void;
  saving: boolean;
}) {
  const { t } = useI18n();
  const [title, setTitle] = useState(source.title);
  const [group, setGroup] = useState<SourceGroup>(source.group);
  const [kind, setKind] = useState<SourceKind>(source.kind);
  const [examYear, setExamYear] = useState(source.examYear ?? '');
  const [examType, setExamType] = useState(source.examType ?? '');
  const [chapters, setChapters] = useState<SourceChapter[]>(source.chapters ?? []);
  const [newChapter, setNewChapter] = useState('');

  const handleAddChapter = () => {
    const label = newChapter.trim();
    if (!label) return;
    setChapters(prev => [
      ...prev,
      {
        id: `ch-user-${Date.now()}`,
        number: prev.length + 1,
        title: label,
      },
    ]);
    setNewChapter('');
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSave(source.id, {
      title: title.trim() || source.title,
      group,
      kind,
      needsReview: group === 'needs-review',
      examYear: examYear.trim(),
      examType: examType.trim(),
      chapters,
    });
  };

  return (
    <form onSubmit={handleSubmit} className={styles.dialogForm}>
      <h2 className={styles.dialogTitle} id="reorganize-title">
        {t('reorganizeTitle')}
      </h2>
      <p className={styles.dialogHint}>{t('reorganizeHint')}</p>

      <Field
        label={t('pasteTitleLabel')}
        value={title}
        onChange={e => setTitle(e.target.value)}
      />

      <div className={styles.metaGrid}>
        <Select
          label={t('sourceGroupOverrideLabel')}
          value={group}
          onChange={e => setGroup(e.target.value as SourceGroup)}
        >
          <option value="books">{t('groupBooks')}</option>
          <option value="lectures">{t('groupLectures')}</option>
          <option value="explanations">{t('groupExplanations')}</option>
          <option value="exams">{t('groupExams')}</option>
          <option value="other">{t('groupOther')}</option>
          <option value="needs-review">{t('groupNeedsReview')}</option>
        </Select>

        <Select
          label={t('sourceKindLabel')}
          value={kind}
          onChange={e => setKind(e.target.value as SourceKind)}
        >
          <option value="book">{t('kindBook')}</option>
          <option value="pdf">{t('kindPdf')}</option>
          <option value="slides">{t('kindSlides')}</option>
          <option value="notes">{t('kindNotes')}</option>
          <option value="explanation">{t('kindExplanation')}</option>
          <option value="past-exam">{t('kindPastExam')}</option>
          <option value="question-set">{t('kindQuestionSet')}</option>
          <option value="link">{t('kindLink')}</option>
          <option value="pasted-text">{t('kindPastedText')}</option>
          <option value="other">{t('kindOther')}</option>
        </Select>
      </div>

      {(group === 'exams' || kind === 'past-exam' || kind === 'question-set') && (
        <div className={styles.metaGrid}>
          <Field
            label={t('examYearLabel')}
            value={examYear}
            onChange={e => setExamYear(e.target.value)}
            placeholder={t('examYearPlaceholder')}
          />
          <Field
            label={t('examTypeLabel')}
            value={examType}
            onChange={e => setExamType(e.target.value)}
            placeholder={t('examTypePlaceholder')}
          />
        </div>
      )}

      {(group === 'books' || kind === 'book' || chapters.length > 0) && (
        <div className={styles.chapterEditor}>
          <div className={styles.chapterAddRow}>
            <Field
              label={t('addChapterLabel')}
              value={newChapter}
              onChange={e => setNewChapter(e.target.value)}
              placeholder={t('addChapterPlaceholder')}
            />
            <Button type="button" variant="secondary" size="sm" onClick={handleAddChapter}>
              {t('addChapterBtn')}
            </Button>
          </div>
          {chapters.length > 0 && (
            <ul className={styles.chapterList}>
              {chapters.map(ch => (
                <li key={ch.id} className={styles.chapterItem}>
                  <span>{ch.title}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className={styles.actions}>
        <Button type="submit" loading={saving}>
          {t('save')}
        </Button>
        <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>
          {t('cancel')}
        </Button>
      </div>
    </form>
  );
}

function OriginalDialog({ source, onClose }: { source: Source | null; onClose: () => void }) {
  const { t, pick } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (source && !dialog.open) dialog.showModal();
    if (!source && dialog.open) dialog.close();
  }, [source]);

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      onClose={onClose}
      onClick={event => {
        if (event.target === ref.current) onClose();
      }}
      aria-labelledby="original-source-title"
    >
      {source && (
        <div className={styles.dialogForm}>
          <h2 className={styles.dialogTitle} id="original-source-title">
            {t('originalModalTitle')}
          </h2>
          <p className={styles.dialogHint}>{pick(source.title, source.titleAr)}</p>

          {source.originalFileName && (
            <div className={styles.originalField}>
              <span className={styles.originalLabel}>{t('originalFileLabel')}</span>
              <code className={styles.originalValue}>{source.originalFileName}</code>
            </div>
          )}
          {source.originalSize && (
            <div className={styles.originalField}>
              <span className={styles.originalLabel}>{t('originalSizeLabel')}</span>
              <span className={styles.originalValue}>
                {(source.originalSize / 1024).toFixed(1)} KB
              </span>
            </div>
          )}
          {source.url && (
            <div className={styles.originalField}>
              <span className={styles.originalLabel}>{t('originalUrlLabel')}</span>
              <a href={source.url} target="_blank" rel="noreferrer" className={styles.originalLink}>
                {source.url}
              </a>
            </div>
          )}
          {source.pastedText && (
            <div className={styles.originalField}>
              <span className={styles.originalLabel}>{t('originalTextLabel')}</span>
              <pre className={styles.originalPre}>{source.pastedText}</pre>
            </div>
          )}

          <div className={styles.actions}>
            <Button type="button" onClick={onClose}>
              {t('close')}
            </Button>
          </div>
        </div>
      )}
    </dialog>
  );
}
