import type { AgentConfig, AgentLinkStatus, LinkState, SkillSummary } from '../../shared/types';
import { AGENT_COLORS, Badge, Switch } from './ui';

const STATE_LABEL: Record<LinkState, string> = {
  canonical: '正本を直接読む',
  linked: 'リンク済み',
  real: '実体フォルダ',
  foreign: '別の場所へのリンク',
  broken: 'リンク切れ',
  none: '未リンク',
};

export function AgentLinkMatrix({
  skill,
  agents,
  pending,
  onToggle,
  onAdopt,
}: {
  skill: SkillSummary;
  agents: AgentConfig[];
  pending: string | null;
  onToggle: (link: AgentLinkStatus, enabled: boolean) => void;
  onAdopt: (link: AgentLinkStatus) => void;
}) {
  const canonicalExists = skill.status === 'managed' || skill.status === 'conflict';
  return (
    <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
      {skill.links.map((l) => {
        const agent = agents.find((a) => a.id === l.agentId);
        // 正本を直接読むエージェントにはリンクを張らない（残っているリンクを外すことだけできる）
        const readsCanonical = agent?.canonicalIn.includes(skill.scope) ?? false;
        const checked = l.state === 'linked' || l.state === 'canonical' || l.state === 'broken';
        const isLink =
          l.state === 'linked' || l.state === 'broken' || (l.state === 'foreign' && !!l.targetPath);
        const canToggle = isLink || (!readsCanonical && l.state === 'none' && canonicalExists);
        const warn = l.state === 'real' || l.state === 'foreign' || l.state === 'broken';
        return (
          <div
            key={l.agentId}
            className="flex items-center gap-3 rounded-md border border-zinc-200 px-3 py-2 dark:border-zinc-800"
          >
            <Switch
              label={`${agent?.name ?? l.agentId} へのリンク`}
              checked={checked}
              disabled={!canToggle || pending !== null}
              onChange={(v) => onToggle(l, v)}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <Badge className={AGENT_COLORS[l.agentId]}>{agent?.name ?? l.agentId}</Badge>
                <span
                  className={`text-xs ${warn ? 'text-amber-700 dark:text-amber-400' : 'text-zinc-500'}`}
                >
                  {pending === l.agentId
                    ? '切り替え中…'
                    : readsCanonical && l.state === 'none'
                      ? '正本に無いので見えない'
                      : STATE_LABEL[l.state]}
                  {readsCanonical && l.state === 'linked' && '（正本も直接読むので重複）'}
                </span>
              </div>
              {l.targetPath && l.state !== 'linked' && (
                <div className="truncate font-mono text-[11px] text-zinc-500" title={l.targetPath}>
                  → {l.targetPath}
                </div>
              )}
            </div>
            {l.state === 'real' && !canonicalExists && (
              <button
                type="button"
                onClick={() => onAdopt(l)}
                disabled={pending !== null}
                className="shrink-0 rounded border border-amber-400 px-2 py-1 text-xs text-amber-800 hover:bg-amber-50 disabled:opacity-50 dark:text-amber-300 dark:hover:bg-amber-950"
              >
                正本へ移す
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
