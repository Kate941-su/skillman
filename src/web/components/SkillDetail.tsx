import { useEffect, useState } from 'react';
import type {
  AgentLinkStatus,
  ContextInfo,
  Scope,
  SkillDetail as SkillDetailData,
} from '../../shared/types';
import { api, qs } from '../api';
import { AgentLinkMatrix } from './AgentLinkMatrix';
import { countFiles, FileBrowser } from './FileBrowser';
import { Markdown } from './Markdown';
import { Badge, Button, Modal, PathText, tildify } from './ui';

interface AdoptPlan {
  sourcePath: string;
  canonicalPath: string;
  backupPath: string;
  linkBack: boolean;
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
  // App が scope と id ごとに key を付けて作り直すので、ここでは version の変化だけを追う
  const [skill, setSkill] = useState<SkillDetailData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'skill' | 'files'>('skill');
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

  if (error) return <div className="p-6 text-sm text-red-600">{error}</div>;
  if (!skill) return <div className="p-6 text-sm text-zinc-500">読み込み中…</div>;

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
    setConfirmDelete(false);
    setPending('delete');
    setActionError(null);
    try {
      const r = await api<{ success: boolean; log: string[] }>(
        `/api/skills/${encodeURIComponent(id)}?${qs({ scope })}`,
        { method: 'DELETE' },
      );
      if (!r.success) throw new Error(`削除に失敗しました:\n${r.log.join('\n')}`);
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
  const fileCount = countFiles(skill.files);
  const agentName = (aid: string) => ctx.agents.find((a) => a.id === aid)?.name ?? aid;

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      {/* 見出し */}
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold">{skill.name}</h1>
          {skill.name !== skill.id && (
            <div className="font-mono text-xs text-zinc-500">{skill.id}</div>
          )}
          {skill.description && (
            <p className="mt-2 text-sm text-zinc-700 dark:text-zinc-300">{skill.description}</p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500">
            {skill.source && <span>取得元: {skill.source}</span>}
            {skill.lockStatus && <span>lock: {skill.lockStatus}</span>}
            {skill.updatedAt && (
              <span>更新: {new Date(skill.updatedAt).toLocaleString('ja-JP')}</span>
            )}
            {skill.rootPath && <PathText>{tildify(skill.rootPath, ctx.home)}</PathText>}
          </div>
        </div>
        {skill.managedByCli && (
          <Button
            variant="danger"
            onClick={() => setConfirmDelete(true)}
            disabled={pending !== null}
          >
            {pending === 'delete' ? '削除中…' : '削除'}
          </Button>
        )}
      </div>

      {/* 状態のお知らせ */}
      {skill.status === 'unmanaged' && (
        <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
          このスキルは正本（{tildify(ctx.canonical[scope], ctx.home)}
          ）にありません。「正本へ移す」で移すと、
          {ctx.agents
            .filter((a) => a.canonicalIn.includes(scope))
            .map((a) => a.name)
            .join('・')}{' '}
          からも使えるようになります。
        </div>
      )}
      {skill.status === 'conflict' && (
        <div className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
          正本とは別に、
          {skill.links
            .filter((l) => l.state === 'real')
            .map((l) => agentName(l.agentId))
            .join('・')}
          のフォルダにも同じ名前の実体フォルダがあります。どちらを残すか確かめて、片方を手で整理してください。
        </div>
      )}
      {skill.status === 'broken' && (
        <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
          リンク切れだけが残っています。スイッチをオフにするとリンクを外せます。
        </div>
      )}
      {skill.hasUpdate && (
        <div className="rounded-md border border-sky-300 bg-sky-50 p-3 text-sm text-sky-900 dark:border-sky-900 dark:bg-sky-950 dark:text-sky-200">
          取得元に新しい版があります。ヘッダーの「すべて更新」で更新できます。
        </div>
      )}
      {actionError && (
        <div className="rounded-md border border-red-300 bg-red-50 p-3 text-sm whitespace-pre-wrap text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
          {actionError}
        </div>
      )}

      {/* エージェント連携 */}
      <section>
        <h2 className="mb-2 text-sm font-semibold text-zinc-600 dark:text-zinc-400">
          エージェント連携（シンボリックリンク）
        </h2>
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
          <h2 className="mb-2 text-sm font-semibold text-zinc-600 dark:text-zinc-400">
            メタデータ
          </h2>
          <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 rounded-md border border-zinc-200 p-3 text-sm dark:border-zinc-800">
            {fmEntries.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="font-mono text-xs text-zinc-500">{k}</dt>
                <dd className="font-mono text-xs break-all">
                  {typeof v === 'string' ? v : JSON.stringify(v)}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {/* タブ */}
      {skill.rootPath && (
        <section>
          <div className="mb-3 flex items-center gap-1 border-b border-zinc-200 dark:border-zinc-800">
            {(
              [
                ['skill', 'SKILL.md'],
                ['files', `Files (${fileCount})`],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`-mb-px border-b-2 px-3 py-1.5 text-sm ${
                  tab === k
                    ? 'border-zinc-900 font-medium dark:border-zinc-100'
                    : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                {label}
              </button>
            ))}
            {tab === 'skill' && (
              <button
                type="button"
                onClick={() => setRaw((r) => !r)}
                className="ml-auto text-xs text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
              >
                {raw ? 'プレビュー表示' : 'Raw 表示'}
              </button>
            )}
          </div>
          {tab === 'skill' &&
            (raw ? (
              <pre className="overflow-x-auto rounded-md bg-zinc-100 p-4 font-mono text-[13px] leading-6 whitespace-pre-wrap dark:bg-zinc-900">
                {skill.rawContent}
              </pre>
            ) : (
              <Markdown>{skill.markdownBody}</Markdown>
            ))}
          {tab === 'files' && <FileBrowser scope={scope} skillId={skill.id} files={skill.files} />}
        </section>
      )}

      {adopt && (
        <Modal
          title={`「${skill.name}」を正本へ移す`}
          onClose={() => setAdopt(null)}
          footer={
            <>
              <Button onClick={() => setAdopt(null)}>キャンセル</Button>
              <Button variant="primary" onClick={runAdopt}>
                移す
              </Button>
            </>
          }
        >
          <ol className="list-decimal space-y-3 pl-5">
            <li>
              正本へコピーします
              <br />
              <PathText>{tildify(adopt.plan.sourcePath, ctx.home)}</PathText> →{' '}
              <PathText>{tildify(adopt.plan.canonicalPath, ctx.home)}</PathText>
            </li>
            <li>
              元のフォルダは消さずに退避します
              <br />
              <PathText>{tildify(adopt.plan.backupPath, ctx.home)}</PathText>
            </li>
            {adopt.plan.linkBack ? (
              <li>
                元の場所（{agentName(adopt.link.agentId)}
                ）に、正本を指すシンボリックリンクを張ります
              </li>
            ) : (
              <li>
                {agentName(adopt.link.agentId)} は正本を直接読むので、元の場所にはリンクを張りません
              </li>
            )}
          </ol>
          <p className="mt-4 text-xs text-zinc-500">
            正本に置くと、{' '}
            {ctx.agents
              .filter((a) => a.canonicalIn.includes(scope))
              .map((a) => a.name)
              .join('・')}{' '}
            など正本を直接読むエージェントからも見えるようになります。途中で失敗したときは元に戻します。
          </p>
        </Modal>
      )}

      {confirmDelete && (
        <Modal
          title={`「${skill.name}」を削除`}
          onClose={() => setConfirmDelete(false)}
          footer={
            <>
              <Button onClick={() => setConfirmDelete(false)}>キャンセル</Button>
              <Button variant="danger" onClick={() => void runDelete()}>
                削除する
              </Button>
            </>
          }
        >
          <p>
            <code className="font-mono">
              skills remove {skill.id}
              {scope === 'global' ? ' -g' : ''}
            </code>{' '}
            を実行し、正本と各エージェントのリンクを消します。元に戻すには、もう一度追加してください。
          </p>
          {skill.source && (
            <p className="mt-2">
              <Badge className="bg-zinc-100 dark:bg-zinc-800">取得元: {skill.source}</Badge>
            </p>
          )}
        </Modal>
      )}
    </div>
  );
}
