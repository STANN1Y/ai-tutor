import { cn } from '../lib/utils';
import { useI18n } from '../lib/i18nContext';
import styles from './ui.module.css';

export interface StatusProps {
  phase?: 'reading' | 'marking' | 'idle';
  className?: string;
}

export function Status({ phase = 'idle', className }: StatusProps) {
  const { t } = useI18n();
  if (phase === 'idle') return null;

  const message = phase === 'reading' ? t('statusReading') : t('statusMarking');

  return (
    <div className={cn(styles.status, className)} aria-live="polite" aria-atomic="true">
      {message}
    </div>
  );
}
