import { useEffect, useState } from 'react';
import type { FileContent, Scope, SkillFileNode } from '../../shared/types';
import { api, qs } from '../api';
import { CodeView } from './CodeView';

function Tree({
  nodes,
  selected,
  onSelect,
  depth = 0,
}: {
  nodes: SkillFileNode[];
  selected: string | null;
  onSelect: (p: string) => void;
  depth?: number;
}) {
  return (
    <ul>
      {nodes.map((n) => (
        <li key={n.path}>
          {n.type === 'directory' ? (
            <>
              <div
                className="truncate py-0.5 text-zinc-500"
                style={{ paddingLeft: depth * 12 + 8 }}
              >
                ▾ {n.name}/
              </div>
              {n.children && (
                <Tree
                  nodes={n.children}
                  selected={selected}
                  onSelect={onSelect}
                  depth={depth + 1}
                />
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={() => onSelect(n.path)}
              className={`block w-full truncate py-0.5 text-left ${
                selected === n.path
                  ? 'bg-zinc-200 dark:bg-zinc-800'
                  : 'hover:bg-zinc-100 dark:hover:bg-zinc-900'
              }`}
              style={{ paddingLeft: depth * 12 + 8 }}
              title={n.type === 'symlink' ? 'シンボリックリンク' : n.path}
            >
              {n.name}
              {n.type === 'symlink' && ' ↪'}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

function formatSize(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function FileBrowser({
  scope,
  skillId,
  files,
}: {
  scope: Scope;
  skillId: string;
  files: SkillFileNode[];
}) {
  // SkillDetail はスキルごとに作り直されるので、選択はここで持つだけでよい
  const [selected, setSelected] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<{ path: string; file?: FileContent; error?: string } | null>(
    null,
  );

  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    api<FileContent>(
      `/api/skills/${encodeURIComponent(skillId)}/file?${qs({ scope, path: selected })}`,
    )
      .then((f) => {
        if (!cancelled) setLoaded({ path: selected, file: f });
      })
      .catch((e: unknown) => {
        if (!cancelled)
          setLoaded({ path: selected, error: e instanceof Error ? e.message : String(e) });
      });
    return () => {
      cancelled = true;
    };
  }, [selected, skillId, scope]);

  const current = loaded && loaded.path === selected ? loaded : null;
  const file = current?.file ?? null;
  const error = current?.error ?? null;

  return (
    <div className="flex min-h-80 overflow-hidden rounded-md border border-zinc-200 dark:border-zinc-800">
      <div className="w-56 shrink-0 overflow-y-auto border-r border-zinc-200 py-2 font-mono text-xs dark:border-zinc-800">
        <Tree nodes={files} selected={selected} onSelect={setSelected} />
      </div>
      <div className="min-w-0 flex-1 overflow-auto">
        {error && <div className="p-4 text-sm text-red-600">{error}</div>}
        {!error && !file && (
          <div className="p-4 text-sm text-zinc-500">
            {selected ? '読み込み中…' : '左のファイルを選ぶと中身を表示します'}
          </div>
        )}
        {file && (
          <>
            <div className="border-b border-zinc-200 px-4 py-1.5 font-mono text-xs text-zinc-500 dark:border-zinc-800">
              {file.path} · {formatSize(file.size)}
            </div>
            {file.binary && (
              <div className="p-4 text-sm text-zinc-500">バイナリファイルなので表示しません</div>
            )}
            {file.tooLarge && (
              <div className="p-4 text-sm text-zinc-500">1 MB を超えるので表示しません</div>
            )}
            {file.content !== null && <CodeView code={file.content} language={file.language} />}
          </>
        )}
      </div>
    </div>
  );
}

export function countFiles(nodes: SkillFileNode[]): number {
  return nodes.reduce((n, f) => n + (f.type === 'directory' ? countFiles(f.children ?? []) : 1), 0);
}
