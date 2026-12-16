import { useEffect, useMemo, useState } from 'react';
import type { ContextInfo, Scope } from '../shared/types';
import { api } from './api';
import { AddSkillModal } from './components/AddSkillModal';
import { Header } from './components/Header';
import { SkillDetail } from './components/SkillDetail';
import { SkillList } from './components/SkillList';
import { TerminalLog } from './components/TerminalLog';
import { tildify } from './components/ui';
import { useCliJob } from './hooks/useCliJob';
import { filterSkills, useSkills } from './hooks/useSkills';

const SCOPE_KEY = 'skills-ui-scope';

export default function App() {
  const [ctx, setCtx] = useState<ContextInfo | null>(null);
  const [ctxError, setCtxError] = useState<string | null>(null);
  const [scope, setScope] = useState<Scope>(() =>
    localStorage.getItem(SCOPE_KEY) === 'project' ? 'project' : 'global',
  );
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const { skills, loading, error, reload, version } = useSkills(scope);
  const { job, run, clear, running } = useCliJob();

  useEffect(() => {
    api<ContextInfo>('/api/context')
      .then(setCtx)
      .catch((e: unknown) => setCtxError(e instanceof Error ? e.message : String(e)));
  }, []);

  useEffect(() => {
    localStorage.setItem(SCOPE_KEY, scope);
  }, [scope]);

  const visible = useMemo(() => filterSkills(skills, query), [skills, query]);

  // 選んでいたスキルが一覧に無ければ（消えた・まだ選んでいない）、表示中の先頭を選ぶ
  const currentId =
    selectedId && skills.some((s) => s.id === selectedId) ? selectedId : (visible[0]?.id ?? null);

  if (ctxError) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-center text-sm text-red-600">
        {ctxError}
      </div>
    );
  }
  if (!ctx) return <div className="p-8 text-sm text-zinc-500">読み込み中…</div>;

  const updateCount = skills.filter((s) => s.hasUpdate).length;

  const onCheck = async () => {
    await run('skills check', '/api/skills/update', { scope, checkOnly: true });
    reload();
  };
  const onUpdateAll = async () => {
    await run(`skills update（${scope}）`, '/api/skills/update', { scope });
    // 更新後は古い check 結果を出さないよう、もう一度確認する
    await run('skills check', '/api/skills/update', { scope, checkOnly: true });
    reload();
  };

  const emptyHint = query
    ? '一致するスキルがありません'
    : `${tildify(ctx.canonical[scope], ctx.home)} にも各エージェントのフォルダにもスキルがありません。「＋ 追加」から入れられます`;

  return (
    <div className="flex h-full flex-col">
      <Header
        ctx={ctx}
        scope={scope}
        onScope={(s) => {
          setScope(s);
          setSelectedId(null);
        }}
        query={query}
        onQuery={setQuery}
        busy={running}
        updateCount={updateCount}
        onCheck={() => void onCheck()}
        onUpdateAll={() => void onUpdateAll()}
        onAdd={() => setShowAdd(true)}
      />
      <div className="flex min-h-0 flex-1">
        <aside className="w-80 shrink-0 overflow-y-auto border-r border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <div className="border-b border-zinc-200 px-4 py-2 text-xs text-zinc-500 dark:border-zinc-800">
            {visible.length} 件{query && ` / 全 ${skills.length} 件`}
            {scope === 'project' && (
              <span className="ml-2 font-mono">{tildify(ctx.cwd, ctx.home)}</span>
            )}
          </div>
          <SkillList
            skills={visible}
            agents={ctx.agents}
            selectedId={currentId}
            onSelect={setSelectedId}
            loading={loading}
            error={error}
            emptyHint={emptyHint}
          />
        </aside>
        <main className="min-w-0 flex-1 overflow-y-auto">
          {currentId ? (
            <SkillDetail
              key={`${scope}:${currentId}`}
              ctx={ctx}
              scope={scope}
              id={currentId}
              version={version}
              onChanged={reload}
              onDeleted={() => {
                setSelectedId(null);
                reload();
              }}
            />
          ) : (
            <div className="p-8 text-sm text-zinc-500">左の一覧からスキルを選んでください</div>
          )}
        </main>
      </div>
      {job && (
        <div className="border-t border-zinc-200 p-3 dark:border-zinc-800">
          <TerminalLog job={job} onClose={clear} />
        </div>
      )}
      {showAdd && (
        <AddSkillModal
          ctx={ctx}
          initialScope={scope}
          onClose={() => setShowAdd(false)}
          onDone={(s) => {
            if (s !== scope) setScope(s);
            reload();
          }}
        />
      )}
    </div>
  );
}
