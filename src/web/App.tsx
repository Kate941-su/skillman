import { CircleAlert, CircleCheck, FolderOpen, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import type { ContextInfo, ProjectsInfo, RuleSyncResult, Scope } from '../shared/types';
import { api, setApiProject } from './api';
import { AddSkillModal } from './components/AddSkillModal';
import { Header, type Kind } from './components/Header';
import { ProjectPicker } from './components/ProjectPicker';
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
/** このタブで選んだ Project（sessionStorage）と、最後に選んだ Project（localStorage） */
const PROJECT_KEY = 'skillman-project';

/**
 * 最初に開く Project: このタブで選んでいたもの → 起動時の --cwd など → 最後に選んだもの。
 * 消えたフォルダなどはサーバーが断るので、そのときは選ばない
 */
async function initialProject(): Promise<string | null> {
  const info = await api<ProjectsInfo>('/api/projects').catch(() => null);
  const candidates = [
    sessionStorage.getItem(PROJECT_KEY),
    info?.launch ?? null,
    localStorage.getItem(PROJECT_KEY),
  ];
  for (const path of candidates) {
    if (!path) continue;
    try {
      const r = await api<{ project: string }>('/api/projects', {
        method: 'POST',
        body: JSON.stringify({ path }),
      });
      return r.project;
    } catch {
      // 次の候補
    }
  }
  return null;
}

interface Notice {
  tone: 'success' | 'error';
  text: string;
}

export default function App() {
  const { t } = useI18n();
  const [ctx, setCtx] = useState<ContextInfo | null>(null);
  // undefined は「まだ決めていない」（起動直後）
  const [project, setProject] = useState<string | null | undefined>(undefined);
  const [showProjects, setShowProjects] = useState(false);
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
  const skills = useSkills(scope, project ?? null);
  const rules = useRules(scope, project ?? null);
  const { job, run, clear, running } = useCliJob();

  useEffect(() => {
    void initialProject().then((p) => {
      setApiProject(p);
      setProject(p);
    });
  }, []);

  // Project ごとにパス（正本・各エージェントのフォルダ）が変わるので読み直す
  useEffect(() => {
    if (project === undefined) return;
    let cancelled = false;
    api<ContextInfo>('/api/context')
      .then((c) => {
        if (!cancelled) setCtx(c);
      })
      .catch((e: unknown) => {
        if (!cancelled) setCtxError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      cancelled = true;
    };
  }, [project]);

  const changeProject = (p: string | null) => {
    // 次のリクエストから新しい Project を送る（state の更新より先に）
    setApiProject(p);
    setProject(p);
    setSelected({ skills: null, rules: null });
    if (p) {
      sessionStorage.setItem(PROJECT_KEY, p);
      localStorage.setItem(PROJECT_KEY, p);
      setScope('project');
    } else {
      sessionStorage.removeItem(PROJECT_KEY);
      localStorage.removeItem(PROJECT_KEY);
      setScope('global');
    }
  };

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
  // Project を切り替えた直後は、前の Project の ctx を使わない
  if (!ctx || ctx.project !== (project ?? null)) return <Message>{t('web.loading')}</Message>;

  const needProject = scope === 'project' && !ctx.project;
  const pickProjectButton = (
    <Button variant="outline" size="sm" onClick={() => setShowProjects(true)}>
      <FolderOpen />
      {t('web.project.select')}
    </Button>
  );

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
        onPickProject={() => setShowProjects(true)}
        query={query}
        onQuery={setQuery}
        busy={running || needProject}
        updateCount={updateCount}
        onCheck={() => void onCheck()}
        onUpdateAll={() => void onUpdateAll()}
        onAdd={() => setShowAdd(true)}
        staleCount={staleCount}
        syncing={syncing || needProject}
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
              {scope === 'project' && ctx.project && (
                <span className="ml-2 font-mono">{tildify(ctx.project, ctx.home)}</span>
              )}
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {needProject ? (
              <div className="space-y-3 p-4">
                <p className="text-sm text-muted-foreground">{t('web.project.needed')}</p>
                {pickProjectButton}
              </div>
            ) : kind === 'skills' ? (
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
          {needProject ? (
            <Message>{t('web.project.needed')}</Message>
          ) : !currentId ? (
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
      {showProjects && (
        <ProjectPicker
          home={ctx.home}
          project={ctx.project}
          onSelect={changeProject}
          onClose={() => setShowProjects(false)}
        />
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
