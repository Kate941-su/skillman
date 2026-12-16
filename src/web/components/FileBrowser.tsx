import { File, FileSymlink, FolderOpen } from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatSize } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { FileContent, Scope, SkillFileNode } from '../../shared/types';
import { api, qs } from '../api';
import { CodeView } from './CodeView';
import { Message } from './common';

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
  const { t } = useI18n();
  return (
    <ul>
      {nodes.map((n) => (
        <li key={n.path}>
          {n.type === 'directory' ? (
            <>
              <div
                className="flex items-center gap-1.5 truncate py-1 text-muted-foreground"
                style={{ paddingLeft: depth * 12 + 8 }}
              >
                <FolderOpen className="size-3.5 shrink-0" />
                {n.name}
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
              className={cn(
                'flex w-full items-center gap-1.5 truncate py-1 text-left transition-colors',
                selected === n.path ? 'bg-accent text-accent-foreground' : 'hover:bg-accent/50',
              )}
              style={{ paddingLeft: depth * 12 + 8 }}
              title={n.type === 'symlink' ? t('web.files.symlink') : n.path}
            >
              {n.type === 'symlink' ? (
                <FileSymlink className="size-3.5 shrink-0 text-muted-foreground" />
              ) : (
                <File className="size-3.5 shrink-0 text-muted-foreground" />
              )}
              {n.name}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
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
  const { t } = useI18n();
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
    <div className="flex min-h-80 overflow-hidden rounded-lg border bg-card">
      <div className="w-56 shrink-0 overflow-y-auto border-r py-2 font-mono text-xs">
        <Tree nodes={files} selected={selected} onSelect={setSelected} />
      </div>
      <div className="min-w-0 flex-1 overflow-auto">
        {error && <Message tone="error">{error}</Message>}
        {!error && !file && <Message>{selected ? t('web.loading') : t('web.files.pick')}</Message>}
        {file && (
          <>
            <div className="border-b px-4 py-1.5 font-mono text-xs text-muted-foreground">
              {file.path} · {formatSize(file.size)}
            </div>
            {file.binary && <Message>{t('web.files.binary')}</Message>}
            {file.tooLarge && <Message>{t('web.files.tooLarge')}</Message>}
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
