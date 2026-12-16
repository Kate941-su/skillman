import { FolderGit2, FolderOpen, Globe, Plus, RefreshCw, Search, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { tildify } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { LOCALES, type Locale } from '../../shared/i18n';
import type { ContextInfo, Scope } from '../../shared/types';

export type Kind = 'skills' | 'rules';

/** 言語の名前は、その言語で書く（どちらの表示でも読めるように） */
const LOCALE_NAMES: Record<Locale, string> = { en: 'English', ja: '日本語' };

export function Header({
  ctx,
  kind,
  scope,
  onScope,
  onPickProject,
  query,
  onQuery,
  busy,
  updateCount,
  onCheck,
  onUpdateAll,
  onAdd,
  staleCount,
  syncing,
  onSync,
}: {
  ctx: ContextInfo;
  kind: Kind;
  scope: Scope;
  onScope: (s: Scope) => void;
  /** プロジェクトを選ぶダイアログを開く */
  onPickProject: () => void;
  query: string;
  onQuery: (q: string) => void;
  busy: boolean;
  updateCount: number;
  onCheck: () => void;
  onUpdateAll: () => void;
  onAdd: () => void;
  /** 書き出しが古くなっているルールの数 */
  staleCount: number;
  syncing: boolean;
  onSync: () => void;
}) {
  const { t, locale, setLocale } = useI18n();
  const canonical = kind === 'skills' ? ctx.canonical : ctx.rules.canonical;
  const { project } = ctx;
  const showDir = scope === 'global' || project !== null;
  return (
    <header className="flex items-center gap-3 border-b bg-card px-5 py-2.5">
      <div className="flex items-center gap-2">
        {/* 装飾なので alt は空（名前は隣の文字で読める） */}
        <img src="/logo.png" alt="" className="size-6" />
        <span className="text-base font-semibold tracking-tight">skillman</span>
      </div>
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        value={scope}
        onValueChange={(v) => {
          if (v === 'global' || v === 'project') onScope(v);
        }}
      >
        <ToggleGroupItem value="global" title={canonical.global}>
          Global
        </ToggleGroupItem>
        <ToggleGroupItem value="project" title={project ? canonical.project : undefined}>
          Project
        </ToggleGroupItem>
      </ToggleGroup>
      <Button
        variant="outline"
        size="sm"
        className="max-w-56"
        onClick={onPickProject}
        title={project ? t('web.project.change', { path: tildify(project, ctx.home) }) : undefined}
      >
        {project ? <FolderGit2 /> : <FolderOpen />}
        <span className="truncate">
          {project ? project.split('/').pop() : t('web.project.select')}
        </span>
      </Button>
      {showDir && (
        <div
          className="hidden truncate font-mono text-xs text-muted-foreground lg:block"
          title={canonical[scope]}
        >
          {tildify(canonical[scope], ctx.home)}
        </div>
      )}
      <div className="relative ml-auto w-72">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder={t(kind === 'skills' ? 'web.search.skills' : 'web.search.rules')}
          className="pl-8"
        />
      </div>
      {kind === 'skills' ? (
        <>
          <Button variant="outline" onClick={onCheck} disabled={busy} title={t('web.check.title')}>
            <RefreshCw />
            {t('web.check.button')}
          </Button>
          {updateCount > 0 && (
            <Button
              variant="outline"
              onClick={onUpdateAll}
              disabled={busy}
              title={t('web.updateAll.title', { scope })}
            >
              <Upload />
              {t('web.updateAll.button', { count: updateCount })}
            </Button>
          )}
          <Button onClick={onAdd} disabled={busy}>
            <Plus />
            {t('web.add.button')}
          </Button>
        </>
      ) : (
        staleCount > 0 && (
          <Button variant="outline" onClick={onSync} disabled={syncing} title={t('web.sync.title')}>
            <RefreshCw />
            {syncing ? t('web.exporting') : t('web.sync.button', { count: staleCount })}
          </Button>
        )
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('web.language')}
            title={t('web.language')}
          >
            <Globe />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>{t('web.language')}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuRadioGroup
            value={locale}
            onValueChange={(v) => {
              const next = LOCALES.find((l) => l === v);
              if (next) setLocale(next);
            }}
          >
            {LOCALES.map((l) => (
              <DropdownMenuRadioItem key={l} value={l} lang={l}>
                {LOCALE_NAMES[l]}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
