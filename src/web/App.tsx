import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import type { ContextInfo, RuleSyncResult, Scope } from '../shared/types';
import { api } from './api';
import { AddSkillModal } from './components/AddSkillModal';
import { Header, type Kind } from './components/Header';
import { RuleDetail } from './components/RuleDetail';
import { RuleList } from './components/RuleList';
import { SkillDetail } from './components/SkillDetail';
import { SkillList } from './components/SkillList';
import { TerminalLog } from './components/TerminalLog';
import { Message } from './components/common';
import { tildify } from './lib/format';
import { filterByQuery, useRules, useSkills } from './hooks/useCatalog';
import { useI18n } from './lib/i18n';
import { useCliJob } from './hooks/useCliJob';

const SCOPE_KEY = 'skillman-scope';
const KIND_KEY = 'skillman-kind';

interface Notice {
  tone: 'success' | 'error';
  text: string;
}

export default function App() {
  const { t } = useI18n();
  const [ctx, setCtx] = useState<ContextInfo | null>(null);
  const [ctxError, setCtxError] = useState<string | null>(null);
  const [scope, setScope] = useState<Scope>(() =>
    localStorage.getItem(SCOPE_KEY) === 'project' ? 'project' : 'global',
  );
  const [kind, setKind] = useState<Kind>(() =>
    localStorage.getItem(KIND_KEY) === 'rules' ? 'rules' : 'skills',
  );
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Record<Kind, string | null>>({
    skills: null,
    rules: null,
  });
  const [showAdd, setShowAdd] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const skills = useSkills(scope);
  const rules = useRules(scope);
  const { job, run, clear, running } = useCliJob();

  useEffect(() => {
    api<ContextInfo>('/api/context')
      .then(setCtx)
      .catch((e: unknown) => setCtxError(e instanceof Error ? e.message : String(e)));
  }, []);

  useEffect(() => {
    localStorage.setItem(SCOPE_KEY, scope);
  }, [scope]);
  useEffect(() => {
    localStorage.setItem(KIND_KEY, kind);
  }, [kind]);

  const visibleSkills = useMemo(() => filterByQuery(skills.items, query), [skills.items, query]);
  const visibleRules = useMemo(() => filterByQuery(rules.items, query), [rules.items, query]);

  if (ctxError) {
    return (
      <div className="flex h-full items-center justify-center">
        <Message tone="error">{ctxError}</Message>
      </div>
    );
  }
  if (!ctx) return <Message>{t('web.loading')}</Message>;

  const list = kind === 'skills' ? skills : rules;
  const all = list.items;
  const visible = kind === 'skills' ? visibleSkills : visibleRules;
  // 選んでいたものが一覧に無ければ（消えた・まだ選んでいない）、表示中の先頭を選ぶ
  const selectedId = selected[kind];
  const currentId =
    selectedId && all.some((x) => x.id === selectedId) ? selectedId : (visible[0]?.id ?? null);
  const select = (id: string | null) => setSelected((s) => ({ ...s, [kind]: id }));

  const updateCount = skills.items.filter((s) => s.hasUpdate).length;
  const staleCount = rules.items.filter(
    (r) =>
      (r.status === 'managed' || r.status === 'conflict') &&
      r.targets.some((t) => t.state === 'stale'),
  ).length;

  const onCheck = async () => {
    await run('skills check', '/api/skills/update', { scope, checkOnly: true });
    skills.reload();
  };
  const onUpdateAll = async () => {
    await run(t('web.job.update', { scope }), '/api/skills/update', { scope });
    // 更新後は古い check 結果を出さないよう、もう一度確認する
    await run('skills check', '/api/skills/update', { scope, checkOnly: true });
    skills.reload();
  };
  const onSync = async () => {
    setSyncing(true);
    setNotice(null);
    try {
      const r = await api<RuleSyncResult>('/api/rules/sync', {
        method: 'POST',
        body: JSON.stringify({ scope }),
      });
      setNotice({
        tone: 'success',
        text:
          r.updated.length === 0
            ? t('web.sync.nothing')
            : t('web.sync.done', {
                files: r.updated.map((p) => tildify(p, ctx.home)),
                backup: tildify(r.backupPath ?? ctx.backupDir, ctx.home),
              }),
      });
    } catch (e) {
      setNotice({ tone: 'error', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setSyncing(false);
      rules.reload();
    }
  };

  const canonical = kind === 'skills' ? ctx.canonical[scope] : ctx.rules.canonical[scope];
  const dir = tildify(canonical, ctx.home);
  const emptyHint =
    kind === 'skills'
      ? query
        ? t('web.empty.noMatchSkill')
        : t('web.empty.noSkills', { dir })
      : query
        ? t('web.empty.noMatchRule')
        : t('web.empty.noRules', { dir });

  return (
    <div className="flex h-full flex-col">
      <Header
        ctx={ctx}
        kind={kind}
        scope={scope}
        onScope={(s) => {
          setScope(s);
          setSelected({ skills: null, rules: null });
        }}
        query={query}
        onQuery={setQuery}
        busy={running}
        updateCount={updateCount}
        onCheck={() => void onCheck()}
        onUpdateAll={() => void onUpdateAll()}
        onAdd={() => setShowAdd(true)}
        staleCount={staleCount}
        syncing={syncing}
        onSync={() => void onSync()}
      />
      {notice && (
        <div className="border-b px-5 py-2">
          <Alert variant={notice.tone === 'error' ? 'destructive' : 'default'}>
            {notice.tone === 'error' ? <CircleAlert /> : <CircleCheck className="text-success" />}
            <AlertDescription className="flex items-start gap-2">
              <span className="flex-1 break-all">{notice.text}</span>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={t('web.dismissNotice')}
                onClick={() => setNotice(null)}
              >
                <X />
              </Button>
            </AlertDescription>
          </Alert>
        </div>
      )}
      <div className="flex min-h-0 flex-1">
        <aside className="flex w-80 shrink-0 flex-col border-r bg-card">
          <div className="space-y-2 border-b px-4 py-3">
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              className="w-full"
              value={kind}
              onValueChange={(v) => {
                if (v === 'skills' || v === 'rules') setKind(v);
              }}
            >
              <ToggleGroupItem value="skills" className="flex-1">
                {t('web.kind.skills', { count: skills.items.length })}
              </ToggleGroupItem>
              <ToggleGroupItem value="rules" className="flex-1">
                {t('web.kind.rules', { count: rules.items.length })}
              </ToggleGroupItem>
            </ToggleGroup>
            <div className="text-xs text-muted-foreground">
              {t('web.list.count', { shown: visible.length, total: query ? all.length : null })}
              {scope === 'project' && (
                <span className="ml-2 font-mono">{tildify(ctx.cwd, ctx.home)}</span>
              )}
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {kind === 'skills' ? (
              <SkillList
                skills={visibleSkills}
                agents={ctx.agents}
                selectedId={currentId}
                onSelect={select}
                loading={skills.loading}
                error={skills.error}
                emptyHint={emptyHint}
              />
            ) : (
              <RuleList
                rules={visibleRules}
                targets={ctx.rules.targets}
                selectedId={currentId}
                onSelect={select}
                loading={rules.loading}
                error={rules.error}
                emptyHint={emptyHint}
              />
            )}
          </div>
        </aside>
        <main className="min-w-0 flex-1 overflow-y-auto">
          {!currentId ? (
            <Message>{t(kind === 'skills' ? 'web.select.skill' : 'web.select.rule')}</Message>
          ) : kind === 'skills' ? (
            <SkillDetail
              key={`skills:${scope}:${currentId}`}
              ctx={ctx}
              scope={scope}
              id={currentId}
              version={skills.version}
              onChanged={skills.reload}
              onDeleted={() => {
                select(null);
                skills.reload();
              }}
            />
          ) : (
            <RuleDetail
              key={`rules:${scope}:${currentId}`}
              ctx={ctx}
              scope={scope}
              id={currentId}
              version={rules.version}
              syncing={syncing}
              onChanged={rules.reload}
              onSync={() => void onSync()}
            />
          )}
        </main>
      </div>
      {job && (
        <div className="border-t p-3">
          <TerminalLog job={job} onClose={clear} />
        </div>
      )}
      {showAdd && (
        <AddSkillModal
          ctx={ctx}
          initialScope={scope}
          onClose={() => setShowAdd(false)}
          onDone={(s) => {
            if (s !== scope) setScope(s);
            skills.reload();
          }}
        />
      )}
    </div>
  );
}
