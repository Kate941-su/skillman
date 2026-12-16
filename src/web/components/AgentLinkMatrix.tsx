import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { MessageKey } from '../../shared/i18n';
import type { AgentConfig, AgentLinkStatus, LinkState, SkillSummary } from '../../shared/types';
import { AgentBadge } from './common';

const STATE_LABEL = {
  canonical: 'web.link.canonical',
  linked: 'web.link.linked',
  real: 'web.link.real',
  foreign: 'web.link.foreign',
  broken: 'web.link.broken',
  none: 'web.link.none',
} as const satisfies Record<LinkState, MessageKey>;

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
  const { t } = useI18n();
  const canonicalExists = skill.status === 'managed' || skill.status === 'conflict';
  return (
    <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
      {skill.links.map((l) => {
        const agent = agents.find((a) => a.id === l.agentId);
        const name = agent?.name ?? l.agentId;
        // 正本を直接読むエージェントにはリンクを張らない（残っているリンクを外すことだけできる）
        const readsCanonical = agent?.canonicalIn.includes(skill.scope) ?? false;
        const checked = l.state === 'linked' || l.state === 'canonical' || l.state === 'broken';
        const isLink =
          l.state === 'linked' || l.state === 'broken' || (l.state === 'foreign' && !!l.targetPath);
        const canToggle = isLink || (!readsCanonical && l.state === 'none' && canonicalExists);
        const warn = l.state === 'real' || l.state === 'foreign' || l.state === 'broken';
        const label =
          pending === l.agentId
            ? t('web.switching')
            : readsCanonical && l.state === 'none'
              ? t('web.link.invisible')
              : t(STATE_LABEL[l.state]) +
                (readsCanonical && l.state === 'linked' ? t('web.link.duplicate') : '');
        return (
          <div
            key={l.agentId}
            className="flex items-center gap-3 rounded-lg border bg-card px-3 py-2"
          >
            <Switch
              aria-label={t('web.link.aria', { agent: name })}
              checked={checked}
              disabled={!canToggle || pending !== null}
              onCheckedChange={(v) => onToggle(l, v)}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <AgentBadge agentId={l.agentId}>{name}</AgentBadge>
                <span className={cn('text-xs', warn ? 'text-warning' : 'text-muted-foreground')}>
                  {label}
                </span>
              </div>
              {l.targetPath && l.state !== 'linked' && (
                <div
                  className="truncate font-mono text-[11px] text-muted-foreground"
                  title={l.targetPath}
                >
                  → {l.targetPath}
                </div>
              )}
            </div>
            {l.state === 'real' && !canonicalExists && (
              <Button
                variant="outline"
                size="xs"
                onClick={() => onAdopt(l)}
                disabled={pending !== null}
              >
                {t('web.adopt.button')}
              </Button>
            )}
          </div>
        );
      })}
    </div>
  );
}
