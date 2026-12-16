import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export interface LogLine {
  stream: 'stdout' | 'stderr' | 'info';
  line: string;
}

export interface Job {
  title: string;
  lines: LogLine[];
  running: boolean;
  /** 終わったときの結果 */
  result?: { ok: boolean; message: string };
}

export function TerminalLog({
  job,
  onClose,
  compact,
}: {
  job: Job;
  onClose?: () => void;
  compact?: boolean;
}) {
  const { t } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [job.lines.length]);
  return (
    <div className="flex flex-col overflow-hidden rounded-lg border bg-muted/40">
      <div className="flex h-9 items-center gap-2 border-b px-3 text-xs">
        <span className="font-medium">{job.title}</span>
        {job.running && <span className="text-muted-foreground">{t('web.job.running')}</span>}
        {job.result && (
          <span className={job.result.ok ? 'text-success' : 'text-destructive'}>
            {job.result.message}
          </span>
        )}
        {onClose && !job.running && (
          <Button variant="ghost" size="xs" onClick={onClose} className="ml-auto">
            {t('web.close')}
          </Button>
        )}
      </div>
      <div
        ref={ref}
        className={cn(
          'overflow-y-auto px-3 py-2 font-mono text-xs leading-5 whitespace-pre-wrap',
          compact ? 'h-48' : 'h-56',
        )}
      >
        {job.lines.map((l, i) => (
          <div
            key={i}
            className={cn(
              l.stream === 'stderr' && 'text-warning',
              l.stream === 'info' && 'text-muted-foreground',
            )}
          >
            {l.line}
          </div>
        ))}
      </div>
    </div>
  );
}
