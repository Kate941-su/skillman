import { useCallback, useState } from 'react';
import type { CheckResult } from '../../shared/types';
import { streamCli } from '../api';
import type { Job } from '../components/TerminalLog';

export interface JobOutcome {
  ok: boolean;
  check?: CheckResult;
}

/** SSE で skills CLI を動かし、ログを Job に溜める */
export function useCliJob() {
  const [job, setJob] = useState<Job | null>(null);

  const run = useCallback(
    async (title: string, path: string, body: unknown): Promise<JobOutcome> => {
      setJob({ title, lines: [], running: true });
      let outcome: JobOutcome = { ok: false };
      let message = '';
      try {
        await streamCli(path, body, (ev) => {
          if (ev.type === 'log') {
            setJob((j) => j && { ...j, lines: [...j.lines, { stream: ev.stream, line: ev.line }] });
          } else if (ev.type === 'done') {
            outcome = { ok: ev.ok, check: ev.check };
            message = ev.ok ? '完了しました' : `失敗しました（終了コード ${ev.code}）`;
          } else {
            message = `エラー: ${ev.message}`;
          }
        });
        if (!message) message = '接続が切れました';
      } catch (e) {
        message = `エラー: ${e instanceof Error ? e.message : String(e)}`;
      }
      setJob((j) => j && { ...j, running: false, result: { ok: outcome.ok, message } });
      return outcome;
    },
    [],
  );

  const clear = useCallback(() => setJob(null), []);
  return { job, run, clear, running: job?.running ?? false };
}
