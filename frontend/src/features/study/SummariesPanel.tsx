import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useI18n } from '../../lib/i18nContext';
import type { Citation, StudyScope, SummaryMode, SummaryResult } from '../../lib/types';
import { Button } from '../../ui';
import styles from './study.module.css';

interface SummariesPanelProps {
  courseId: string;
  scope: StudyScope;
  hasScope: boolean;
  onOpenCitation: (citation: Citation) => void;
}

export function SummariesPanel({
  courseId,
  scope,
  hasScope,
  onOpenCitation,
}: SummariesPanelProps) {
  const { t, pick, lang } = useI18n();
  const [mode, setMode] = useState<SummaryMode>('comprehensive');
  const [result, setResult] = useState<SummaryResult | null>(null);

  const mutation = useMutation({
    mutationFn: (selectedMode: SummaryMode) =>
      api.study.generateSummary(courseId, scope, selectedMode),
    onSuccess: data => {
      setResult(data);
    },
  });

  const handleGenerate = (selectedMode: SummaryMode = mode) => {
    if (!hasScope) return;
    setMode(selectedMode);
    mutation.mutate(selectedMode);
  };

  const blocks = Array.isArray(result?.blocks) ? result!.blocks : [];
  const citations = Array.isArray(result?.citations) ? result!.citations : [];

  return (
    <section className={styles.panel} aria-labelledby="summaries-heading">
      <div className={styles.panelHead}>
        <h2 className={styles.panelTitle} id="summaries-heading">
          {t('modeSummaries')}
        </h2>
        <div className={styles.pillGroup} role="group" aria-label={t('modeSummaries')}>
          {(
            [
              ['comprehensive', t('summaryTypeComprehensive')],
              ['formulas', t('summaryTypeFormulas')],
              ['theory', t('summaryTypeTheory')],
            ] as Array<[SummaryMode, string]>
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              className={`${styles.choiceChip} ${mode === value ? styles.choiceChipActive : ''}`}
              onClick={() => setMode(value)}
              aria-pressed={mode === value}
              disabled={!hasScope || mutation.isPending}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.panelActions}>
        <Button
          onClick={() => handleGenerate(mode)}
          disabled={!hasScope}
          loading={mutation.isPending}
        >
          {t('generateSummaryBtn')}
        </Button>
      </div>

      {!hasScope && <p className={styles.emptyNotice}>{t('scopeEmptyWarning')}</p>}

      {mutation.isPending && (
        <p className={styles.processingText} role="status" aria-live="polite">
          {t('summaryProcessing')}
        </p>
      )}

      {mutation.isError && (
        <p className={styles.errorText} role="alert">
          {t('summaryError')}
        </p>
      )}

      {!result && !mutation.isPending && hasScope && (
        <p className={styles.hintText}>{t('summaryEmptyHint')}</p>
      )}

      {result && !mutation.isPending && (
        <article className={styles.summarySheet}>
          <header className={styles.summaryHeader}>
            <h3 className={styles.summaryTitle}>{pick(result.title, result.titleAr) || t('modeSummaries')}</h3>
            {import.meta.env.VITE_ENABLE_MOCKS === 'true' && (
              <p className={styles.demoTag}>{t('demoNotice')}</p>
            )}
          </header>

          <div className={styles.summaryBlocks}>
            {blocks.map((block, index) => {
              const heading = pick(block.heading, block.headingAr) || '';
              const body = pick(block.body, block.bodyAr) || '';
              const formula = pick(block.formulaOrMethod, block.formulaOrMethodAr) || '';
              const localizedBullets =
                lang === 'ar' && block.bulletsAr ? block.bulletsAr : block.bullets;

              return (
                <section key={index} className={styles.summaryBlock}>
                  <h4 className={styles.blockHeading}>{heading}</h4>
                  {body && <p className={styles.blockBody}>{body}</p>}
                  {formula && <pre className={styles.formulaBox}>{formula}</pre>}
                  {localizedBullets && localizedBullets.length > 0 && (
                    <ul className={styles.blockList}>
                      {localizedBullets.map((item, bIdx) => (
                        <li key={bIdx}>{item}</li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>

          {citations.length > 0 && (
            <div className={styles.citationsFoot}>
              <h4 className={styles.citationsTitle}>{t('summaryCitationsTitle')}</h4>
              <ul className={styles.citationsList}>
                {citations.map((cit, idx) => (
                  <li key={cit.id}>
                    <button
                      type="button"
                      className={styles.citationBtn}
                      onClick={() => onOpenCitation(cit)}
                    >
                      [{idx + 1}] {pick(cit.title, cit.titleAr)}, p. {cit.page}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </article>
      )}
    </section>
  );
}
