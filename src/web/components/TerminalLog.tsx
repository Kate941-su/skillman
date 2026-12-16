import { useEffect, useRef } from 'react';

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
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [job.lines.length]);
  return (
    <div className="flex flex-col overflow-hidden rounded-md border border-zinc-800 bg-zinc-950 text-zinc-100">
      <div className="flex items-center gap-2 border-b border-zinc-800 px-3 py-1.5 text-xs">
        <span className="font-medium">{job.title}</span>
        {job.running && <span className="text-zinc-400">実行中…</span>}
        {job.result && (
          <span className={job.result.ok ? 'text-emerald-400' : 'text-red-400'}>
            {job.result.message}
          </span>
        )}
        {onClose && !job.running && (
          <button
            type="button"
            onClick={onClose}
            className="ml-auto text-zinc-400 hover:text-zinc-100"
          >
            閉じる
          </button>
        )}
      </div>
      <div
        ref={ref}
        className={`overflow-y-auto px-3 py-2 font-mono text-xs leading-5 whitespace-pre-wrap ${
          compact ? 'h-48' : 'h-56'
        }`}
      >
        {job.lines.map((l, i) => (
          <div
            key={i}
            className={
              l.stream === 'stderr' ? 'text-amber-300' : l.stream === 'info' ? 'text-zinc-400' : ''
            }
          >
            {l.line}
          </div>
        ))}
      </div>
    </div>
  );
}
