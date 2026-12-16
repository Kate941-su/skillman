import { CircleAlert, Info, RefreshCw, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatSize, tildify } from '@/lib/format';
import { formatDate, useI18n } from '@/lib/i18n';
import type {
  ContextInfo,
  RuleAdoptPlan,
  RuleDetail as RuleDetailData,
  RuleTargetStatus,
  Scope,
} from '../../shared/types';
import { api, qs } from '../api';
import { Message, PathText } from './common';
import { Markdown } from './Markdown';
import { RuleTargetMatrix } from './RuleTargetMatrix';

/** Codex が読む AGENTS.md の大きさの上限（project_doc_max_bytes の既定値） */
const CODEX_MAX_BYTES = 32 * 1024;

function SectionTitle({ children }: { children: string }) {
  return <h2 className="mb-2 text-sm font-medium text-muted-foreground">{children}</h2>;
}

export function RuleDetail({
  ctx,
  scope,
  id,
  version,
  syncing,
  onChanged,
  onSync,
}: {
  ctx: ContextInfo;
  scope: Scope;
  id: string;
  /** 一覧を読み直したら詳細も読み直す */
  version: number;
  syncing: boolean;
  onChanged: () => void;
  onSync: () => void;
}) {
  const { t, locale } = useI18n();
  // App が scope と id ごとに key を付けて作り直すので、ここでは version の変化だけを追う
  const [rule, setRule] = useState<RuleDetailData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [raw, setRaw] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [adopt, setAdopt] = useState<{ target: RuleTargetStatus; plan: RuleAdoptPlan } | null>(
    null,
  );

  useEffect(() => {
    let cancelled = false;
    api<RuleDetailData>(`/api/rules/${encodeURIComponent(id)}?${qs({ scope })}`)
      .then((d) => {
        if (!cancelled) {
          setRule(d);
          setError(null);
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setRule(null);
          setError(e instanceof Error ? e.message : String(e));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [id, scope, version]);

  if (error) return <Message tone="error">{error}</Message>;
  if (!rule) return <Message>{t('web.loading')}</Message>;

  const act = async (key: string, fn: () => Promise<unknown>) => {
    setPending(key);
    setActionError(null);
    try {
      await fn();
      onChanged();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    } finally {
      setPending(null);
    }
  };

  const toggle = (x: RuleTargetStatus, enabled: boolean) =>
    act(x.agentId, () =>
      api(`/api/rules/${encodeURIComponent(id)}/targets/${x.agentId}`, {
        method: 'PUT',
        body: JSON.stringify({ scope, enabled }),
      }),
    );

  const openAdopt = async (target: RuleTargetStatus) => {
    try {
      const plan = await api<RuleAdoptPlan>(
        `/api/rules/${encodeURIComponent(id)}/adopt?${qs({ scope, fromAgent: target.agentId })}`,
      );
      setAdopt({ target, plan });
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    }
  };

  const runAdopt = () => {
    if (!adopt) return;
    const { target } = adopt;
    setAdopt(null);
    void act(target.agentId, () =>
      api(`/api/rules/${encodeURIComponent(id)}/adopt`, {
        method: 'POST',
        body: JSON.stringify({ scope, fromAgent: target.agentId }),
      }),
    );
  };

  const agentName = (aid: string) => ctx.rules.targets.find((a) => a.id === aid)?.name ?? aid;
  const target = (aid: string) => rule.targets.find((x) => x.agentId === aid);
  const canonicalExists = rule.status === 'managed' || rule.status === 'conflict';
  const stale = canonicalExists && rule.targets.some((x) => x.state === 'stale');
  const codex = target('codex');
  const codexTooLarge = (codex?.fileSize ?? 0) > CODEX_MAX_BYTES;
  // Cursor はプロジェクトの AGENTS.md も読むので、両方に書き出すと 2 回読まれる
  const cursorTwice =
    scope === 'project' &&
    ['exported', 'stale'].includes(target('cursor')?.state ?? '') &&
    ['exported', 'stale'].includes(codex?.state ?? '');
  const fmEntries = Object.entries(rule.frontmatter);

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      {/* 見出し */}
      <div className="min-w-0">
        <h1 className="font-heading text-xl font-semibold">{rule.name}</h1>
        {rule.description && <p className="mt-2 text-sm text-foreground/80">{rule.description}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span>
            {t('web.rule.appliesTo')}{' '}
            {rule.paths.length > 0 ? (
              <span className="font-mono">{rule.paths.join(', ')}</span>
            ) : rule.alwaysApply ? (
              t('web.rule.always')
            ) : (
              t('web.rule.onDemand')
            )}
          </span>
          {rule.updatedAt && (
            <span>{t('web.updatedAt', { date: formatDate(rule.updatedAt, locale) })}</span>
          )}
          {rule.rootPath && <PathText>{tildify(rule.rootPath, ctx.home)}</PathText>}
        </div>
      </div>

      {/* 状態のお知らせ */}
      {rule.status === 'unmanaged' && (
        <Alert variant="warning">
          <TriangleAlert />
          <AlertDescription>
            {t('web.rule.unmanaged', { dir: tildify(ctx.rules.canonical[scope], ctx.home) })}
          </AlertDescription>
        </Alert>
      )}
      {rule.status === 'conflict' && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertDescription>
            {t('web.rule.conflict', {
              agents: rule.targets
                .filter((x) => x.state === 'real')
                .map((x) => agentName(x.agentId))
                .join(t('web.listSeparator')),
            })}
          </AlertDescription>
        </Alert>
      )}
      {rule.status === 'broken' && (
        <Alert variant="warning">
          <TriangleAlert />
          <AlertDescription>{t('web.rule.broken')}</AlertDescription>
        </Alert>
      )}
      {stale && (
        <Alert variant="info">
          <Info />
          <AlertDescription>
            <p>{t('web.rule.stale', { backup: tildify(ctx.backupDir, ctx.home) })}</p>
            <Button
              variant="outline"
              size="sm"
              className="mt-2"
              onClick={onSync}
              disabled={syncing}
            >
              <RefreshCw />
              {syncing ? t('web.exporting') : t('web.rule.syncButton')}
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {codexTooLarge && (
        <Alert variant="warning">
          <TriangleAlert />
          <AlertDescription>
            {t('web.rule.codexTooLarge', {
              path: tildify(codex!.path, ctx.home),
              size: formatSize(codex!.fileSize!),
            })}
          </AlertDescription>
        </Alert>
      )}
      {cursorTwice && (
        <Alert variant="info">
          <Info />
          <AlertDescription>{t('web.rule.cursorTwice')}</AlertDescription>
        </Alert>
      )}
      {actionError && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertDescription className="whitespace-pre-wrap">{actionError}</AlertDescription>
        </Alert>
      )}

      {/* 書き出し */}
      <section>
        <SectionTitle>{t('web.rule.exportsTitle')}</SectionTitle>
        <RuleTargetMatrix
          rule={rule}
          targets={ctx.rules.targets}
          home={ctx.home}
          pending={pending}
          onToggle={(x, v) => void toggle(x, v)}
          onAdopt={(x) => void openAdopt(x)}
        />
      </section>

      {/* frontmatter */}
      {fmEntries.length > 0 && (
        <section>
          <SectionTitle>{t('web.metadata')}</SectionTitle>
          <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 rounded-lg border bg-card p-3">
            {fmEntries.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="font-mono text-xs text-muted-foreground">{k}</dt>
                <dd className="font-mono text-xs break-all">
                  {typeof v === 'string' ? v : JSON.stringify(v)}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {/* 本文 */}
      {rule.rootPath && (
        <section>
          <div className="mb-2 flex items-center">
            <SectionTitle>{t('web.rule.body')}</SectionTitle>
            <Button
              variant="ghost"
              size="xs"
              className="mb-2 ml-auto"
              onClick={() => setRaw((r) => !r)}
            >
              {raw ? t('web.showPreview') : t('web.showRaw')}
            </Button>
          </div>
          {raw ? (
            <pre className="overflow-x-auto rounded-lg bg-muted p-4 font-mono text-[13px] leading-6 whitespace-pre-wrap">
              {rule.rawContent}
            </pre>
          ) : (
            <Markdown>{rule.markdownBody}</Markdown>
          )}
        </section>
      )}

      {/* 正本へ移す */}
      <Dialog open={adopt !== null} onOpenChange={(open) => !open && setAdopt(null)}>
        {adopt && (
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>{t('web.adopt.title', { name: rule.name })}</DialogTitle>
              <DialogDescription>{t('web.adopt.rollback')}</DialogDescription>
            </DialogHeader>
            <ol className="list-decimal space-y-3 pl-5 text-sm">
              <li>
                {t('web.rule.adopt.write', { convert: adopt.plan.after === 'generate' })}
                <br />
                <PathText>{tildify(adopt.plan.sourcePath, ctx.home)}</PathText> →{' '}
                <PathText>{tildify(adopt.plan.canonicalPath, ctx.home)}</PathText>
              </li>
              <li>
                {t('web.rule.adopt.backup')}
                <br />
                <PathText>{tildify(adopt.plan.backupPath, ctx.home)}</PathText>
              </li>
              {adopt.plan.after === 'link' ? (
                <li>{t('web.rule.adopt.linkBack', { agent: agentName(adopt.target.agentId) })}</li>
              ) : (
                <li>{t('web.rule.adopt.generate', { agent: agentName(adopt.target.agentId) })}</li>
              )}
            </ol>
            <p className="text-xs text-muted-foreground">{t('web.rule.adopt.note')}</p>
            <DialogFooter>
              <Button variant="outline" onClick={() => setAdopt(null)}>
                {t('web.cancel')}
              </Button>
              <Button onClick={runAdopt}>{t('web.adopt.run')}</Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
