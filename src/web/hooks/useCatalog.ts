import { useCallback, useEffect, useState } from 'react';
import type { RuleSummary, Scope, SkillSummary } from '../../shared/types';
import { api, qs } from '../api';

interface Loaded<T> {
  key: string;
  items: T[];
  error: string | null;
}

/** endpoint（/api/skills・/api/rules）の一覧をスコープごとに読む */
function useCatalog<T>(endpoint: string, scope: Scope) {
  const [version, setVersion] = useState(0);
  const [loaded, setLoaded] = useState<Loaded<T> | null>(null);
  const key = `${scope}:${version}`;

  useEffect(() => {
    let cancelled = false;
    api<T[]>(`${endpoint}?${qs({ scope })}`)
      .then((items) => {
        if (!cancelled) setLoaded({ key, items, error: null });
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setLoaded((prev) => ({
            key,
            items: prev?.items ?? [],
            error: e instanceof Error ? e.message : String(e),
          }));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [endpoint, scope, key]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  // スコープを切り替えた直後は前のスコープの一覧を出さない
  const sameScope = loaded?.key.startsWith(`${scope}:`) ?? false;
  return {
    items: sameScope ? loaded!.items : [],
    loading: loaded?.key !== key,
    error: sameScope ? loaded!.error : null,
    reload,
    version,
  };
}

export function useSkills(scope: Scope) {
  return useCatalog<SkillSummary>('/api/skills', scope);
}

export function useRules(scope: Scope) {
  return useCatalog<RuleSummary>('/api/rules', scope);
}

interface Searchable {
  id: string;
  name: string;
  description: string;
  searchText: string;
}

/** 名前・説明・本文で絞り込む（空白区切りの語をすべて含むもの） */
export function filterByQuery<T extends Searchable>(items: T[], query: string): T[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return items;
  return items.filter((s) => {
    const hay = `${s.id}\n${s.name}\n${s.description}\n${s.searchText}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}
