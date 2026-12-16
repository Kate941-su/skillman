import { useEffect, useState } from 'react';

// main.tsx が <html class="dark"> を付け外しする
const theme = () =>
  document.documentElement.classList.contains('dark') ? 'github-dark' : 'github-light';

/** shiki でハイライトする。読み込みや言語の解決に失敗したらそのまま表示 */
export function CodeView({ code, language }: { code: string; language: string }) {
  const [result, setResult] = useState<{ code: string; language: string; html: string } | null>(
    null,
  );
  useEffect(() => {
    let cancelled = false;
    import('shiki')
      .then(({ codeToHtml }) =>
        codeToHtml(code, { lang: language, theme: theme() }).catch(() =>
          codeToHtml(code, { lang: 'text', theme: theme() }),
        ),
      )
      .then((html) => {
        if (!cancelled) setResult({ code, language, html });
      })
      .catch(() => {
        // ハイライトできなければプレーン表示のまま
      });
    return () => {
      cancelled = true;
    };
  }, [code, language]);
  if (result && result.code === code && result.language === language) {
    return <div className="code-view" dangerouslySetInnerHTML={{ __html: result.html }} />;
  }
  return <pre className="overflow-x-auto p-4 font-mono text-[13px] leading-6">{code}</pre>;
}
