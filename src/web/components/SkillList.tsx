import type { AgentConfig, SkillSummary } from '../../shared/types';
import { AGENT_COLORS, Badge } from './ui';

export function SkillList({
  skills,
  agents,
  selectedId,
  onSelect,
  loading,
  error,
  emptyHint,
}: {
  skills: SkillSummary[];
  agents: AgentConfig[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  loading: boolean;
  error: string | null;
  emptyHint: string;
}) {
  if (error) return <div className="p-4 text-sm text-red-600">{error}</div>;
  if (loading && skills.length === 0)
    return <div className="p-4 text-sm text-zinc-500">読み込み中…</div>;
  if (skills.length === 0) return <div className="p-4 text-sm text-zinc-500">{emptyHint}</div>;
  return (
    <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
      {skills.map((s) => {
        const active = s.links.filter(
          (l) => l.state === 'linked' || l.state === 'canonical' || l.state === 'real',
        );
        const broken = s.links.some((l) => l.state === 'broken');
        return (
          <li key={s.id}>
            <button
              type="button"
              onClick={() => onSelect(s.id)}
              className={`block w-full px-4 py-3 text-left ${
                selectedId === s.id
                  ? 'bg-zinc-100 dark:bg-zinc-800'
                  : 'hover:bg-zinc-50 dark:hover:bg-zinc-900'
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="truncate font-medium">{s.name}</span>
                {s.status === 'unmanaged' && (
                  <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                    未管理
                  </Badge>
                )}
                {s.status === 'conflict' && (
                  <Badge className="bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300">
                    競合
                  </Badge>
                )}
                {broken && (
                  <span className="text-amber-600" title="リンク切れがあります">
                    ⚠
                  </span>
                )}
                {s.hasUpdate && (
                  <Badge className="bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300">
                    更新あり
                  </Badge>
                )}
              </div>
              {s.description && (
                <div className="mt-0.5 line-clamp-1 text-xs text-zinc-500 dark:text-zinc-400">
                  {s.description}
                </div>
              )}
              {active.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {active.map((l) => (
                    <Badge key={l.agentId} className={AGENT_COLORS[l.agentId]}>
                      {agents.find((a) => a.id === l.agentId)?.name ?? l.agentId}
                      {l.state === 'real' && '（実体）'}
                    </Badge>
                  ))}
                </div>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
