# UI のルール（shadcn/ui + Tailwind CSS）

画面（`src/web/`）は **shadcn/ui の部品と Tailwind CSS v4 のユーティリティだけ**で組む。見た目をそろえるため、色・角丸・部品の選び方をここに決める。

## 1. 部品は shadcn/ui を使う

- ボタン・入力・選択・ダイアログ・タブ・バッジ・お知らせなど、shadcn/ui にある部品は自分で作らず、`@/components/ui/*` を使う
- 足りない部品は shadcn の CLI で追加する。手で書き写さない

  ```bash
  npx shadcn@latest add <name>        # 例: tooltip, scroll-area, select
  ```

  設定は `components.json`（style: `radix-nova`、アイコン: lucide、エイリアス `@/` = `src/web/`）
- `src/web/components/ui/` は shadcn が生成したもの。直してよいのは**バリアントを足すときだけ**（下の §3）。直したら、その行にコメントで理由を書く。Prettier はかけない（`.prettierignore` 済み。再生成したときの差分を小さくするため）
- アプリ固有の部品は `src/web/components/` に置き、shadcn の部品を組み合わせて作る。共通の小物（エージェントのバッジ、パス表示、メッセージ）は `components/common.tsx`
- 生の `<button>` `<input>` `<dialog>` は使わない。例外は一覧の行やファイルツリーのような「行全体がクリックできる」もので、そのときも色はトークンで付ける

| やりたいこと | 使う部品 |
| --- | --- |
| 操作ボタン | `Button`（主な操作は `default`、それ以外は `outline`、控えめなものは `ghost`、削除は `destructive`。小さい場所は `size="sm"` / `"xs"`） |
| 切り替え（2〜3 択） | `ToggleGroup type="single"` |
| オン・オフ | `Switch` |
| 入力 | `Input` + `Label`（`htmlFor` と `id` をつなぐ） |
| 複数選択／1 つ選択 | `Checkbox` / `RadioGroup` |
| 入力や確認のための画面 | `Dialog`（`DialogHeader` / `DialogTitle` / `DialogDescription` / `DialogFooter`） |
| 取り消せない操作の確認（削除など） | `AlertDialog`（実行ボタンは `variant="destructive"`） |
| 画面内のお知らせ | `Alert` + `AlertDescription`。先頭に lucide のアイコン |
| 状態の印 | `Badge` |
| タブ | `Tabs`（`TabsList variant="line"`） |
| アイコン | `lucide-react` だけ。絵文字や記号（⚠ ↑ など）をアイコン代わりにしない |

## 2. 色はトークンだけで付ける

- Tailwind の色名（`zinc-500` `red-600` `amber-100` など）や、`#fff`・`oklch(...)` を直接書かない。`index.css` のトークンから作られるクラスだけを使う
  - 面: `bg-background` `bg-card` `bg-muted` `bg-accent` `bg-popover`
  - 文字: `text-foreground` `text-muted-foreground`（補足・パス・空の表示）
  - 線: `border`（色は自動で `border-border`）、`border-b` など
  - 状態: `destructive`（エラー・削除）、`warning`（注意・未管理・リンク切れ）、`info`（お知らせ・更新あり・リンク）、`success`（完了）
  - エージェント: `agent-claude` `agent-cursor` `agent-gemini` `agent-codex`（`AgentBadge` を使えば自分で書かなくてよい）
- 薄い背景は透明度で作る（例: `bg-warning/15 text-warning`、`bg-accent/50`）
- 新しい色が要るときは、`index.css` の `:root` と `.dark` の両方に変数を足し、`@theme inline` に `--color-*` を足してから使う。ライトとダークの両方で読めることを確かめる
- 状態とバリアントの対応はそろえる:

| 状態 | Badge | Alert | 文字色 |
| --- | --- | --- | --- |
| エラー・競合・削除 | `destructive` | `destructive` | `text-destructive` |
| 注意（未管理・リンク切れ・実体フォルダ） | `warning` | `warning` | `text-warning` |
| お知らせ（更新あり） | `info` | `info` | `text-info` |
| 完了 | `success` | — | `text-success` |

## 3. バリアントを足すとき

- 同じ見た目を 2 か所以上で使うなら、`className` で毎回色を付けず、`components/ui/*` の `cva` にバリアントを足す（例: `badge.tsx` / `alert.tsx` の `warning` `info`）
- 1 か所だけの調整は `className` で足す。クラスをつなぐときは `cn()`（`@/lib/utils`）を使い、文字列の連結で条件を書かない

## 4. ダークモード

- `<html class="dark">` で切り替える（`main.tsx` が OS の設定に合わせて付け外しする）。`dark:` を個別に書くのは最後の手段で、まずトークンで両方に対応させる
- shiki などクラスで切り替えられないものは、`document.documentElement.classList.contains('dark')` で判断する

## 5. レイアウトと文字

- 角丸は `rounded-lg`（カード・枠・ダイアログ内の箱）にそろえる。部品が持っている角丸は変えない
- 余白は 4 の倍数（`p-3` `p-4` `p-6`、`gap-2` `gap-3`）。詳細ペインの節の間は `space-y-6`
- 節の見出しは `text-sm font-medium text-muted-foreground`。ページの見出しは `font-heading text-xl font-semibold`
- パスやコマンドは等幅（`PathText` か `font-mono`）
- フォントは `index.css` の `--font-sans`（Geist + 日本語は OS のフォント）。個別に `font-family` を書かない
- Markdown のプレビューは `.md`、コードのハイライトは `.code-view`（どちらも `index.css` の `@layer components`）。ここもトークンだけで書く

## 6. 文言とアクセシビリティ

- 画面の文言は直書きせず、`useI18n()` の `t()` で `src/shared/i18n/ja.ts` と `en.ts` の両方に書いたキーを使う（日付は `formatDate`）。日本語のボタンは動詞で終える（「追加する」「削除する」「正本へ移す」）。英語は文頭だけ大文字（"Move to canonical"）
- アイコンだけのボタンやスイッチには `aria-label` を付ける
- ダイアログには必ず `DialogTitle` を付ける（読み上げに使われる）

## 7. 確かめること

- `npm run lint` と `npm run typecheck` が通る
- 色名の直書きが無い:

  ```bash
  grep -rnE "(zinc|red|amber|sky|emerald|blue|orange|slate|gray|green|yellow)-[0-9]" src/web --include='*.tsx' | grep -v components/ui/
  ```

- ライトとダークの両方で画面を見る（OS の外観を切り替えるか、Chrome の DevTools で `prefers-color-scheme` を切り替える）
