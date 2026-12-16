import { useCallback, useEffect, useState } from 'react';
import type { RuleSummary, Scope, SkillSummary } from '../../shared/types';
import { api, qs } from '../api';

interface Loaded<T> {
  key: string;
  items: T[];
  error: string | null;
}

/**
 * endpoint（/api/skills・/api/rules）の一覧をスコープごとに読む。
 * project が変わったら読み直す。Project スコープで project が無ければ読まない（空）
 */
function useCatalog<T>(endpoint: string, scope: Scope, project: string | null) {
  const [version, setVersion] = useState(0);
  const [loaded, setLoaded] = useState<Loaded<T> | null>(null);
  const enabled = scope === 'global' || project !== null;
  const where = `${scope}:${project ?? ''}`;
  const key = `${where}:${version}`;

  useEffect(() => {
    if (!enabled) return;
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
  }, [endpoint, scope, key, enabled]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  // スコープや Project を切り替えた直後は前の一覧を出さない
  const sameScope = enabled && (loaded?.key.startsWith(`${where}:`) ?? false);
  return {
    items: sameScope ? loaded!.items : [],
    loading: enabled && loaded?.key !== key,
    error: sameScope ? loaded!.error : null,
    reload,
    version,
  };
}

export function useSkills(scope: Scope, project: string | null) {
  return useCatalog<SkillSummary>('/api/skills', scope, project);
}

export function useRules(scope: Scope, project: string | null) {
  return useCatalog<RuleSummary>('/api/rules', scope, project);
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
