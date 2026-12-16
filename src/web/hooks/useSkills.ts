import { useCallback, useEffect, useState } from 'react';
import type { Scope, SkillSummary } from '../../shared/types';
import { api, qs } from '../api';

interface Loaded {
  key: string;
  skills: SkillSummary[];
  error: string | null;
}

export function useSkills(scope: Scope) {
  const [version, setVersion] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const key = `${scope}:${version}`;

  useEffect(() => {
    let cancelled = false;
    api<SkillSummary[]>(`/api/skills?${qs({ scope })}`)
      .then((skills) => {
        if (!cancelled) setLoaded({ key, skills, error: null });
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setLoaded((prev) => ({
            key,
            skills: prev?.skills ?? [],
            error: e instanceof Error ? e.message : String(e),
          }));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [scope, key]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  // スコープを切り替えた直後は前のスコープの一覧を出さない
  const sameScope = loaded?.key.startsWith(`${scope}:`) ?? false;
  return {
    skills: sameScope ? loaded!.skills : [],
    loading: loaded?.key !== key,
    error: sameScope ? loaded!.error : null,
    reload,
    version,
  };
}

/** 名前・説明・本文で絞り込む（空白区切りの語をすべて含むもの） */
export function filterSkills(skills: SkillSummary[], query: string): SkillSummary[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return skills;
  return skills.filter((s) => {
    const hay = `${s.id}\n${s.name}\n${s.description}\n${s.searchText}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}
