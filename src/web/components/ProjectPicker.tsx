import { ArrowUp, Folder, FolderGit2, House, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { tildify } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import type { DirListing, ProjectsInfo } from '../../shared/types';
import { api, qs } from '../api';
import { Message, PathText } from './common';

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** フォルダの中のフォルダを辿る（行をクリックで中へ） */
function DirBrowser({
  home,
  start,
  onPath,
}: {
  home: string;
  start: string;
  onPath: (p: string) => void;
}) {
  const { t } = useI18n();
  const [dir, setDir] = useState(start);
  const [loaded, setLoaded] = useState<{ dir: string; listing?: DirListing; error?: string }>();

  useEffect(() => {
    let cancelled = false;
    api<DirListing>(`/api/projects/dirs?${qs({ path: dir })}`)
      .then((listing) => {
        if (cancelled) return;
        setLoaded({ dir, listing });
        onPath(listing.path);
      })
      .catch((e: unknown) => {
        if (!cancelled) setLoaded({ dir, error: errorText(e) });
      });
    return () => {
      cancelled = true;
    };
  }, [dir, onPath]);

  const current = loaded?.dir === dir ? loaded : undefined;
  const listing = current?.listing;
  return (
    <div className="grid gap-2">
      <div className="flex items-center gap-1">
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          aria-label={t('web.project.up')}
          title={t('web.project.up')}
          disabled={!listing?.parent}
          onClick={() => listing?.parent && setDir(listing.parent)}
        >
          <ArrowUp />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          aria-label={t('web.project.home')}
          title={t('web.project.home')}
          onClick={() => setDir(home)}
        >
          <House />
        </Button>
        <PathText className="ml-1 truncate">{tildify(listing?.path ?? dir, home)}</PathText>
      </div>
      <div className="h-72 overflow-y-auto rounded-lg border">
        {current?.error && <Message tone="error">{current.error}</Message>}
        {!current && <Message>{t('web.loading')}</Message>}
        {listing && listing.entries.length === 0 && <Message>{t('web.project.noDirs')}</Message>}
        {listing && listing.entries.length > 0 && (
          <ul className="py-1 text-sm">
            {listing.entries.map((e) => (
              <li key={e.path}>
                <button
                  type="button"
                  onClick={() => setDir(e.path)}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-accent/50"
                >
                  {e.project ? (
                    <FolderGit2 className="size-4 shrink-0 text-info" aria-hidden />
                  ) : (
                    <Folder className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  )}
                  <span className="truncate">{e.name}</span>
                  {e.project && (
                    <span className="sr-only">{t('web.project.looksLikeProject')}</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
        {listing?.truncated && (
          <Message>{t('web.project.truncated', { count: listing.entries.length })}</Message>
        )}
      </div>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <FolderGit2 className="size-3.5 text-info" aria-hidden />
        {t('web.project.looksLikeProject')}
      </p>
    </div>
  );
}

export function ProjectPicker({
  home,
  project,
  onSelect,
  onClose,
}: {
  home: string;
  project: string | null;
  /** 確かめた Project を渡す。null は選択を外す */
  onSelect: (project: string | null) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [recent, setRecent] = useState<string[] | null>(null);
  const [tab, setTab] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [browsed, setBrowsed] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<ProjectsInfo>('/api/projects')
      .then((info) => setRecent(info.recent))
      .catch((e: unknown) => {
        setRecent([]);
        setError(errorText(e));
      });
  }, []);

  const choose = async (path: string) => {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ project: string }>('/api/projects', {
        method: 'POST',
        body: JSON.stringify({ path }),
      });
      onSelect(r.project);
      onClose();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const forget = async (path: string) => {
    try {
      const r = await api<{ recent: string[] }>('/api/projects', {
        method: 'DELETE',
        body: JSON.stringify({ path }),
      });
      setRecent(r.recent);
    } catch (e) {
      setError(errorText(e));
    }
  };

  // 最近の一覧があれば最初はそちら、無ければフォルダから
  const activeTab = tab ?? (recent && recent.length > 0 ? 'recent' : 'browse');
  const typedPath = typed.trim().replace(/^~(?=$|\/)/, home);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('web.project.dialogTitle')}</DialogTitle>
          <DialogDescription>{t('web.project.dialogDescription')}</DialogDescription>
        </DialogHeader>

        {project && (
          <div className="text-xs text-muted-foreground">
            {t('web.project.current', { path: tildify(project, home) })}
          </div>
        )}

        <form
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (typedPath && !busy) void choose(typedPath);
          }}
        >
          <Label htmlFor="project-path">{t('web.project.pathLabel')}</Label>
          <div className="flex gap-2">
            <Input
              id="project-path"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={t('web.project.pathPlaceholder')}
              className="font-mono"
            />
            <Button type="submit" variant="outline" disabled={!typedPath || busy}>
              {t('web.project.open')}
            </Button>
          </div>
        </form>

        {error && <Message tone="error">{error}</Message>}

        <Tabs value={activeTab} onValueChange={setTab}>
          <TabsList variant="line">
            <TabsTrigger value="recent">{t('web.project.recent')}</TabsTrigger>
            <TabsTrigger value="browse">{t('web.project.browse')}</TabsTrigger>
          </TabsList>
          <TabsContent value="recent">
            {recent === null ? (
              <Message>{t('web.loading')}</Message>
            ) : recent.length === 0 ? (
              <Message>{t('web.project.noRecent')}</Message>
            ) : (
              <ul className="h-72 divide-y overflow-y-auto rounded-lg border text-sm">
                {recent.map((p) => (
                  <li key={p} className="flex items-center gap-1 pr-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void choose(p)}
                      className="flex min-w-0 flex-1 items-center gap-2 px-3 py-2 text-left hover:bg-accent/50"
                    >
                      <FolderGit2 className="size-4 shrink-0 text-info" aria-hidden />
                      <span className="shrink-0 font-medium">{p.split('/').pop()}</span>
                      <PathText className="truncate">{tildify(p, home)}</PathText>
                    </button>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={t('web.project.removeRecent', { path: tildify(p, home) })}
                      title={t('web.project.removeRecent', { path: tildify(p, home) })}
                      onClick={() => void forget(p)}
                    >
                      <X />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </TabsContent>
          <TabsContent value="browse">
            <DirBrowser home={home} start={project ?? home} onPath={setBrowsed} />
          </TabsContent>
        </Tabs>

        <DialogFooter>
          {project && (
            <Button
              variant="ghost"
              className="mr-auto"
              onClick={() => {
                onSelect(null);
                onClose();
              }}
            >
              {t('web.project.clear')}
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            {t('web.cancel')}
          </Button>
          {activeTab === 'browse' && (
            <Button disabled={!browsed || busy} onClick={() => browsed && void choose(browsed)}>
              {t('web.project.chooseThis')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
