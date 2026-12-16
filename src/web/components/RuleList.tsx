import { TriangleAlert } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { RuleSummary, RuleTargetConfig } from '../../shared/types';
import { AgentBadge, Message } from './common';
import { isActiveTarget } from './RuleTargetMatrix';

export function RuleList({
  rules,
  targets,
  selectedId,
  onSelect,
  loading,
  error,
  emptyHint,
}: {
  rules: RuleSummary[];
  targets: RuleTargetConfig[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  loading: boolean;
  error: string | null;
  emptyHint: string;
}) {
  const { t } = useI18n();
  if (error) return <Message tone="error">{error}</Message>;
  if (loading && rules.length === 0) return <Message>{t('web.loading')}</Message>;
  if (rules.length === 0) return <Message>{emptyHint}</Message>;
  return (
    <ul className="divide-y">
      {rules.map((r) => {
        const active = r.targets.filter((x) => isActiveTarget(x.state));
        const broken = r.targets.some((x) => x.state === 'broken');
        const stale = r.targets.some((x) => x.state === 'stale');
        return (
          <li key={r.id}>
            <button
              type="button"
              onClick={() => onSelect(r.id)}
              className={cn(
                'block w-full px-4 py-3 text-left transition-colors',
                selectedId === r.id ? 'bg-accent' : 'hover:bg-accent/50',
              )}
            >
              <div className="flex items-center gap-2">
                <span className="truncate font-medium">{r.name}</span>
                {r.status === 'unmanaged' && (
                  <Badge variant="warning">{t('web.badge.unmanaged')}</Badge>
                )}
                {r.status === 'conflict' && (
                  <Badge variant="destructive">{t('web.badge.conflict')}</Badge>
                )}
                {r.status === 'broken' && (
                  <Badge variant="warning">{t('web.badge.noCanonical')}</Badge>
                )}
                {broken && (
                  <TriangleAlert
                    className="size-4 shrink-0 text-warning"
                    aria-label={t('web.brokenLinks')}
                  />
                )}
                {stale && r.status !== 'broken' && (
                  <Badge variant="info">{t('web.badge.stale')}</Badge>
                )}
              </div>
              {r.description && (
                <div className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                  {r.description}
                </div>
              )}
              {r.paths.length > 0 && (
                <div className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
                  {r.paths.join(', ')}
                </div>
              )}
              {active.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {active.map((x) => (
                    <AgentBadge key={x.agentId} agentId={x.agentId}>
                      {targets.find((a) => a.id === x.agentId)?.name ?? x.agentId}
                      {x.state === 'real' && t('web.realSuffix')}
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
