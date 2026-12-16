import { CircleAlert, Info, Trash2, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { tildify } from '@/lib/format';
import { formatDate, useI18n } from '@/lib/i18n';
import type {
  AgentLinkStatus,
  ContextInfo,
  Scope,
  SkillDetail as SkillDetailData,
} from '../../shared/types';
import { api, qs } from '../api';
import { AgentLinkMatrix } from './AgentLinkMatrix';
import { Message, PathText } from './common';
import { countFiles, FileBrowser } from './FileBrowser';
import { Markdown } from './Markdown';

interface AdoptPlan {
  sourcePath: string;
  canonicalPath: string;
  backupPath: string;
  linkBack: boolean;
}

function SectionTitle({ children }: { children: string }) {
  return <h2 className="mb-2 text-sm font-medium text-muted-foreground">{children}</h2>;
}

export function SkillDetail({
  ctx,
  scope,
  id,
  version,
  onChanged,
  onDeleted,
}: {
  ctx: ContextInfo;
  scope: Scope;
  id: string;
  /** 一覧を読み直したら詳細も読み直す */
  version: number;
  onChanged: () => void;
  onDeleted: () => void;
}) {
  const { t, locale } = useI18n();
  // App が scope と id ごとに key を付けて作り直すので、ここでは version の変化だけを追う
  const [skill, setSkill] = useState<SkillDetailData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [raw, setRaw] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [adopt, setAdopt] = useState<{ link: AgentLinkStatus; plan: AdoptPlan } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api<SkillDetailData>(`/api/skills/${encodeURIComponent(id)}?${qs({ scope })}`)
      .then((d) => {
        if (!cancelled) {
          setSkill(d);
          setError(null);
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setSkill(null);
          setError(e instanceof Error ? e.message : String(e));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [id, scope, version]);

  if (error) return <Message tone="error">{error}</Message>;
  if (!skill) return <Message>{t('web.loading')}</Message>;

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

  const toggle = (link: AgentLinkStatus, enabled: boolean) =>
    act(link.agentId, () =>
      api(`/api/skills/${encodeURIComponent(id)}/links/${link.agentId}`, {
        method: 'PUT',
        body: JSON.stringify({ scope, enabled }),
      }),
    );

  const openAdopt = async (link: AgentLinkStatus) => {
    try {
      const plan = await api<AdoptPlan>(
        `/api/skills/${encodeURIComponent(id)}/adopt?${qs({ scope, fromAgent: link.agentId })}`,
      );
      setAdopt({ link, plan });
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    }
  };

  const runAdopt = () => {
    if (!adopt) return;
    const { link } = adopt;
    setAdopt(null);
    void act(link.agentId, () =>
      api(`/api/skills/${encodeURIComponent(id)}/adopt`, {
        method: 'POST',
        body: JSON.stringify({ scope, fromAgent: link.agentId }),
      }),
    );
  };

  const runDelete = async () => {
    setPending('delete');
    setActionError(null);
    try {
      const r = await api<{ success: boolean; log: string[] }>(
        `/api/skills/${encodeURIComponent(id)}?${qs({ scope })}`,
        { method: 'DELETE' },
      );
      if (!r.success) throw new Error(t('web.skill.deleteFailed', { log: r.log.join('\n') }));
      onDeleted();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    } finally {
      setPending(null);
    }
  };

  const fmEntries = Object.entries(skill.frontmatter).filter(
    ([k]) => k !== 'name' && k !== 'description',
  );
  const agentName = (aid: string) => ctx.agents.find((a) => a.id === aid)?.name ?? aid;
  const sep = t('web.listSeparator');
  const directNames = ctx.agents
    .filter((a) => a.canonicalIn.includes(scope))
    .map((a) => a.name)
    .join(sep);

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      {/* 見出し */}
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="font-heading text-xl font-semibold">{skill.name}</h1>
          {skill.name !== skill.id && <PathText>{skill.id}</PathText>}
          {skill.description && (
            <p className="mt-2 text-sm text-foreground/80">{skill.description}</p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {skill.source && <span>{t('web.skill.source', { source: skill.source })}</span>}
            {skill.lockStatus && <span>lock: {skill.lockStatus}</span>}
            {skill.updatedAt && (
              <span>{t('web.updatedAt', { date: formatDate(skill.updatedAt, locale) })}</span>
            )}
            {skill.rootPath && <PathText>{tildify(skill.rootPath, ctx.home)}</PathText>}
          </div>
        </div>
        {skill.managedByCli && (
          <Button
            variant="destructive"
            onClick={() => setConfirmDelete(true)}
            disabled={pending !== null}
          >
            <Trash2 />
            {pending === 'delete' ? t('web.skill.deleting') : t('web.skill.delete')}
          </Button>
        )}
      </div>

      {/* 状態のお知らせ */}
      {skill.status === 'unmanaged' && (
        <Alert variant="warning">
          <TriangleAlert />
          <AlertDescription>
            {t('web.skill.unmanaged', {
              dir: tildify(ctx.canonical[scope], ctx.home),
              agents: directNames,
            })}
          </AlertDescription>
        </Alert>
      )}
      {skill.status === 'conflict' && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertDescription>
            {t('web.skill.conflict', {
              agents: skill.links
                .filter((l) => l.state === 'real')
                .map((l) => agentName(l.agentId))
                .join(sep),
            })}
          </AlertDescription>
        </Alert>
      )}
      {skill.status === 'broken' && (
        <Alert variant="warning">
          <TriangleAlert />
          <AlertDescription>{t('web.skill.broken')}</AlertDescription>
        </Alert>
      )}
      {skill.hasUpdate && (
        <Alert variant="info">
          <Info />
          <AlertDescription>{t('web.skill.hasUpdate')}</AlertDescription>
        </Alert>
      )}
      {actionError && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertDescription className="whitespace-pre-wrap">{actionError}</AlertDescription>
        </Alert>
      )}

      {/* エージェント連携 */}
      <section>
        <SectionTitle>{t('web.skill.linksTitle')}</SectionTitle>
        <AgentLinkMatrix
          skill={skill}
          agents={ctx.agents}
          pending={pending}
          onToggle={(l, v) => void toggle(l, v)}
          onAdopt={(l) => void openAdopt(l)}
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

      {/* SKILL.md / Files */}
      {skill.rootPath && (
        <Tabs defaultValue="skill">
          <div className="flex items-center border-b">
            <TabsList variant="line">
              <TabsTrigger value="skill">SKILL.md</TabsTrigger>
              <TabsTrigger value="files">Files ({countFiles(skill.files)})</TabsTrigger>
            </TabsList>
            <Button variant="ghost" size="xs" className="ml-auto" onClick={() => setRaw((r) => !r)}>
              {raw ? t('web.showPreview') : t('web.showRaw')}
            </Button>
          </div>
          <TabsContent value="skill" className="pt-3">
            {raw ? (
              <pre className="overflow-x-auto rounded-lg bg-muted p-4 font-mono text-[13px] leading-6 whitespace-pre-wrap">
                {skill.rawContent}
              </pre>
            ) : (
              <Markdown>{skill.markdownBody}</Markdown>
            )}
          </TabsContent>
          <TabsContent value="files" className="pt-3">
            <FileBrowser scope={scope} skillId={skill.id} files={skill.files} />
          </TabsContent>
        </Tabs>
      )}

      {/* 正本へ移す */}
      <Dialog open={adopt !== null} onOpenChange={(open) => !open && setAdopt(null)}>
        {adopt && (
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>{t('web.adopt.title', { name: skill.name })}</DialogTitle>
              <DialogDescription>{t('web.adopt.rollback')}</DialogDescription>
            </DialogHeader>
            <ol className="list-decimal space-y-3 pl-5 text-sm">
              <li>
                {t('web.skill.adopt.copy')}
                <br />
                <PathText>{tildify(adopt.plan.sourcePath, ctx.home)}</PathText> →{' '}
                <PathText>{tildify(adopt.plan.canonicalPath, ctx.home)}</PathText>
              </li>
              <li>
                {t('web.skill.adopt.backup')}
                <br />
                <PathText>{tildify(adopt.plan.backupPath, ctx.home)}</PathText>
              </li>
              {adopt.plan.linkBack ? (
                <li>{t('web.skill.adopt.linkBack', { agent: agentName(adopt.link.agentId) })}</li>
              ) : (
                <li>{t('web.skill.adopt.noLinkBack', { agent: agentName(adopt.link.agentId) })}</li>
              )}
            </ol>
            <p className="text-xs text-muted-foreground">
              {t('web.skill.adopt.note', { agents: directNames })}
            </p>
            <DialogFooter>
              <Button variant="outline" onClick={() => setAdopt(null)}>
                {t('web.cancel')}
              </Button>
              <Button onClick={runAdopt}>{t('web.adopt.run')}</Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>

      {/* 削除の確認 */}
      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t('web.skill.deleteDialog.title', { name: skill.name })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t('web.skill.deleteDialog.description')}
              <code className="mt-2 block font-mono">
                skills remove {skill.id}
                {scope === 'global' ? ' -g' : ''}
              </code>
              {skill.source && (
                <span className="mt-2 block">
                  {t('web.skill.source', { source: skill.source })}
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('web.cancel')}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => void runDelete()}>
              {t('web.skill.deleteDialog.confirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
