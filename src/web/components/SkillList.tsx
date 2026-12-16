import { TriangleAlert } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { AgentConfig, SkillSummary } from '../../shared/types';
import { AgentBadge, Message } from './common';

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
  const { t } = useI18n();
  if (error) return <Message tone="error">{error}</Message>;
  if (loading && skills.length === 0) return <Message>{t('web.loading')}</Message>;
  if (skills.length === 0) return <Message>{emptyHint}</Message>;
  return (
    <ul className="divide-y">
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
              className={cn(
                'block w-full px-4 py-3 text-left transition-colors',
                selectedId === s.id ? 'bg-accent' : 'hover:bg-accent/50',
              )}
            >
              <div className="flex items-center gap-2">
                <span className="truncate font-medium">{s.name}</span>
                {s.status === 'unmanaged' && (
                  <Badge variant="warning">{t('web.badge.unmanaged')}</Badge>
                )}
                {s.status === 'conflict' && (
                  <Badge variant="destructive">{t('web.badge.conflict')}</Badge>
                )}
                {broken && (
                  <TriangleAlert
                    className="size-4 shrink-0 text-warning"
                    aria-label={t('web.brokenLinks')}
                  />
                )}
                {s.hasUpdate && <Badge variant="info">{t('web.badge.hasUpdate')}</Badge>}
              </div>
              {s.description && (
                <div className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                  {s.description}
                </div>
              )}
              {active.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {active.map((l) => (
                    <AgentBadge key={l.agentId} agentId={l.agentId}>
                      {agents.find((a) => a.id === l.agentId)?.name ?? l.agentId}
                      {l.state === 'real' && t('web.realSuffix')}
                    </AgentBadge>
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
