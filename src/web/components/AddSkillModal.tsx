import { useState } from 'react';
import type { AgentConfig, AgentId, ContextInfo, Scope } from '../../shared/types';
import { useCliJob } from '../hooks/useCliJob';
import { TerminalLog } from './TerminalLog';
import { Button, Modal, tildify } from './ui';

export function AddSkillModal({
  ctx,
  initialScope,
  onClose,
  onDone,
}: {
  ctx: ContextInfo;
  initialScope: Scope;
  onClose: () => void;
  onDone: (scope: Scope) => void;
}) {
  const [repo, setRepo] = useState('');
  const [scope, setScope] = useState<Scope>(initialScope);
  const [agents, setAgents] = useState<Set<AgentId>>(new Set(['claude']));
  const [skillNames, setSkillNames] = useState('');
  const { job, run, running } = useCliJob();

  const toggle = (id: AgentId) =>
    setAgents((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const submit = async () => {
    const names = skillNames
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const outcome = await run(`skills add ${repo.trim()}`, '/api/skills/add', {
      repo: repo.trim(),
      scope,
      // 正本を直接読むエージェントはサーバー側で必ず足す
      agents: [...agents].filter((id) => linkable.some((a) => a.id === id)),
      skillNames: names.length > 0 ? names : undefined,
    });
    if (outcome.ok) onDone(scope);
  };

  const dirOf = (a: AgentConfig) => (scope === 'global' ? a.globalDir : a.projectDir);
  const linkable = ctx.agents.filter((a) => !a.canonicalIn.includes(scope));
  const direct = ctx.agents.filter((a) => a.canonicalIn.includes(scope));
  const canSubmit = repo.trim() !== '' && !running;

  return (
    <Modal
      title="スキルを追加"
      onClose={() => !running && onClose()}
      wide
      footer={
        <>
          <Button onClick={onClose} disabled={running}>
            {job && !job.running ? '閉じる' : 'キャンセル'}
          </Button>
          <Button variant="primary" onClick={submit} disabled={!canSubmit}>
            {running ? '追加中…' : '追加する'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <label className="block">
          <div className="mb-1 font-medium">リポジトリ</div>
          <input
            autoFocus
            value={repo}
            onChange={(e) => setRepo(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && canSubmit) void submit();
            }}
            placeholder="owner/repo または https://github.com/owner/repo"
            className="w-full rounded-md border border-zinc-300 bg-white px-3 py-1.5 font-mono outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-950"
          />
        </label>

        <div>
          <div className="mb-1 font-medium">入れる場所</div>
          <div className="flex gap-4">
            {(['global', 'project'] as const).map((s) => (
              <label key={s} className="flex items-center gap-1.5">
                <input type="radio" checked={scope === s} onChange={() => setScope(s)} />
                {s === 'global' ? 'Global' : 'Project'}
                <span className="font-mono text-xs text-zinc-500">
                  {tildify(ctx.canonical[s], ctx.home)}
                </span>
              </label>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-1 font-medium">リンクするエージェント</div>
          <div className="grid grid-cols-2 gap-2">
            {linkable.map((a) => (
              <label key={a.id} className="flex items-start gap-2">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={agents.has(a.id)}
                  onChange={() => toggle(a.id)}
                />
                <span>
                  {a.name}
                  <br />
                  <span className="font-mono text-xs text-zinc-500">
                    {tildify(dirOf(a), ctx.home)}
                  </span>
                </span>
              </label>
            ))}
          </div>
          <p className="mt-1 text-xs text-zinc-500">
            スキルの本体は正本（{tildify(ctx.canonical[scope], ctx.home)}）に置かれます。
            {direct.map((a) => a.name).join('・')} は正本を直接読むので、リンクしなくても使えます。
          </p>
        </div>

        <label className="block">
          <div className="mb-1 font-medium">
            スキル名{' '}
            <span className="font-normal text-zinc-500">
              （空ならリポジトリ内のすべて。カンマ区切り、* も使える）
            </span>
          </div>
          <input
            value={skillNames}
            onChange={(e) => setSkillNames(e.target.value)}
            placeholder="例: frontend-design, core-*"
            className="w-full rounded-md border border-zinc-300 bg-white px-3 py-1.5 font-mono outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-950"
          />
        </label>

        {job && <TerminalLog job={job} compact />}
      </div>
    </Modal>
  );
}
