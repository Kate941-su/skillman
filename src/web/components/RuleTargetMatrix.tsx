import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { tildify } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { Translate } from '../../shared/i18n';
import type {
  RuleSummary,
  RuleTargetConfig,
  RuleTargetKind,
  RuleTargetState,
  RuleTargetStatus,
} from '../../shared/types';
import { AgentBadge } from './common';

/** 一覧のバッジに出す（そのエージェントがルールを読める）状態 */
export function isActiveTarget(state: RuleTargetState): boolean {
  return state === 'linked' || state === 'exported' || state === 'stale' || state === 'real';
}

const HOW = {
  symlink: 'web.ruleHow.symlink',
  file: 'web.ruleHow.file',
  block: 'web.ruleHow.block',
} as const satisfies Record<RuleTargetKind, string>;

function stateLabel(x: RuleTargetStatus, t: Translate): string {
  switch (x.state) {
    case 'linked':
      return t('web.ruleState.linked');
    case 'exported':
      return t('web.ruleState.exported');
    case 'stale':
      return t('web.ruleState.stale');
    case 'real':
      return t('web.ruleState.real');
    case 'foreign':
      return t(x.targetPath ? 'web.ruleState.foreignLink' : 'web.ruleState.foreignFile');
    case 'broken':
      return t('web.ruleState.broken');
    case 'none':
      return t(x.kind === 'symlink' ? 'web.ruleState.noneLink' : 'web.ruleState.noneExport');
    case 'unsupported':
      return t('web.ruleState.unsupported');
  }
}

export function RuleTargetMatrix({
  rule,
  targets,
  home,
  pending,
  onToggle,
  onAdopt,
}: {
  rule: RuleSummary;
  targets: RuleTargetConfig[];
  home: string;
  pending: string | null;
  onToggle: (t: RuleTargetStatus, enabled: boolean) => void;
  onAdopt: (t: RuleTargetStatus) => void;
}) {
  const { t: tr } = useI18n();
  const canonicalExists = rule.status === 'managed' || rule.status === 'conflict';
  return (
    <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
      {rule.targets.map((t) => {
        const name = targets.find((a) => a.id === t.agentId)?.name ?? t.agentId;
        const checked =
          t.state === 'linked' ||
          t.state === 'exported' ||
          t.state === 'stale' ||
          t.state === 'broken';
        // 外せるのは skillman が作ったもの（リンク・書き出し）だけ。入れるのは正本があるときだけ
        const canToggle =
          checked ||
          (t.kind === 'symlink' && t.state === 'foreign' && !!t.targetPath) ||
          (t.state === 'none' && canonicalExists);
        const warn = t.state === 'real' || t.state === 'foreign' || t.state === 'broken';
        return (
          <div
            key={t.agentId}
            className="flex items-center gap-3 rounded-lg border bg-card px-3 py-2"
          >
            <Switch
              aria-label={tr('web.ruleTarget.aria', { agent: name })}
              checked={checked}
              disabled={!canToggle || pending !== null}
              onCheckedChange={(v) => onToggle(t, v)}
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2">
                <AgentBadge agentId={t.agentId}>{name}</AgentBadge>
                <span
                  className={cn(
                    'text-xs',
                    warn
                      ? 'text-warning'
                      : t.state === 'stale'
                        ? 'text-info'
                        : 'text-muted-foreground',
                  )}
                >
                  {pending === t.agentId ? tr('web.switching') : stateLabel(t, tr)}
                </span>
              </div>
              {t.path && (
                <div
                  className="truncate font-mono text-[11px] text-muted-foreground"
                  title={`${tr(HOW[t.kind])}: ${t.path}`}
                >
                  {tildify(t.path, home)}
                  {t.targetPath && t.state !== 'linked' && ` → ${tildify(t.targetPath, home)}`}
                </div>
              )}
            </div>
            {t.state === 'real' && !canonicalExists && (
              <Button
                variant="outline"
                size="xs"
                onClick={() => onAdopt(t)}
                disabled={pending !== null}
              >
                {tr('web.adopt.button')}
              </Button>
            )}
          </div>
        );
      })}
    </div>
  );
}
