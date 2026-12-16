import type { ContextInfo, Scope } from '../../shared/types';
import { Button, tildify } from './ui';

export function Header({
  ctx,
  scope,
  onScope,
  query,
  onQuery,
  busy,
  updateCount,
  onCheck,
  onUpdateAll,
  onAdd,
}: {
  ctx: ContextInfo;
  scope: Scope;
  onScope: (s: Scope) => void;
  query: string;
  onQuery: (q: string) => void;
  busy: boolean;
  updateCount: number;
  onCheck: () => void;
  onUpdateAll: () => void;
  onAdd: () => void;
}) {
  const scopes: { id: Scope; label: string }[] = [
    { id: 'global', label: 'Global' },
    { id: 'project', label: 'Project' },
  ];
  return (
    <header className="flex items-center gap-4 border-b border-zinc-200 bg-white px-5 py-3 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="text-base font-semibold tracking-tight">skills-ui</div>
      <div
        className="flex rounded-md border border-zinc-300 p-0.5 dark:border-zinc-700"
        role="tablist"
      >
        {scopes.map((s) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={scope === s.id}
            onClick={() => onScope(s.id)}
            title={ctx.canonical[s.id]}
            className={`rounded px-3 py-1 text-sm ${
              scope === s.id
                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>
      <div
        className="hidden truncate font-mono text-xs text-zinc-500 lg:block"
        title={ctx.canonical[scope]}
      >
        {tildify(ctx.canonical[scope], ctx.home)}
      </div>
      <input
        type="search"
        value={query}
        onChange={(e) => onQuery(e.target.value)}
        placeholder="スキルを検索（名前・説明・本文）"
        className="ml-auto w-72 rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-950"
      />
      <Button
        onClick={onCheck}
        disabled={busy}
        title="skills check を実行して、更新があるスキルに印を付けます"
      >
        更新を確認
      </Button>
      {updateCount > 0 && (
        <Button
          onClick={onUpdateAll}
          disabled={busy}
          title={`skills update（${scope}）を実行します`}
        >
          すべて更新（{updateCount}）
        </Button>
      )}
      <Button variant="primary" onClick={onAdd} disabled={busy}>
        ＋ 追加
      </Button>
    </header>
  );
}
