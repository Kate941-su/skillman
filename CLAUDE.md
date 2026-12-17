# skillman

ローカルの AI エージェント用スキル（`SKILL.md`）とルールを、ブラウザで一覧・閲覧・管理するローカル Web アプリ。Vercel Labs の `skills` CLI（依存パッケージとして同梱）をラップする。npm に `@kaitokitaya/skillman`（MIT）として公開する（`skillman` は別のパッケージが使っているため scope 付き。コマンド名は `skillman`）。

## コマンド

- `npm install` — 依存を入れる（Node は `.nvmrc` の 22.20 以上）
- `npm run dev` — 開発。API サーバー（127.0.0.1:3456、トークンは `dev`）と Vite（127.0.0.1:5173）を同時に起動。`http://127.0.0.1:5173/?token=dev` を開く
- `npm run build` — `dist/web`（Vite）と `dist/cli.js`（tsup）を作る
- `npm start` / `skillman` — ビルド済みを起動してブラウザを開く。`--port` `--cwd <最初に選ぶ Project>` `--lang <en|ja>` `--no-open`
- `npm link` — `skillman` コマンドとして使えるようにする（一度だけ）
- リリース: `main` で `npm version <patch|minor|major>` → `npm publish`（`prepublishOnly` が lint・typecheck・test・build を流す。npm のアカウントは `kaitokitaya`、初回は `npm login`）→ `git push --follow-tags`。パッケージに入るのは `dist`・README・LICENSE だけ（`files`）。入る中身は `npm pack --dry-run` で確かめる
- `npm run lint` / `npm run typecheck` / `npm test`（`npm run test:contract` は本物の skills CLI を動かす契約テストだけ）
- `npm run skills:upgrade` — skills CLI を最新版に上げて確かめる。落ちたら元に戻す（`-- --keep` で残す、`-- --to <版>`）。手順は `.claude/skills/upgrade-skills-cli`

本物の `~` に触れずに試すときは `HOME=<一時フォルダ> node dist/cli.js --cwd <一時フォルダ>` で起動する。

## 構成

- `bin/cli.ts` — 起動（ポート探し・トークン生成・ブラウザを開く）
- `src/shared/types.ts` — API の型（フロントとサーバーで共有）
- `src/shared/i18n/` — 文言の辞書（`ja.ts` がキーと引数の形を決め、`en.ts` は同じ形。型で確かめる）と言語の判定
- `src/server/` — Hono。`config/agents.ts`（エージェントとパス）、`config/rules.ts`（ルールの書き出し先）、`services/`（`catalog` 一覧・`symlink` リンク・`adopt` 正本へ移す・`reader` SKILL.md とファイル・`lock` lock の読み取り・`cliRunner` CLI 実行・`rules` ルールの一覧と書き出し・`ruleFormat` ルールの形式の変換）、`routes/`、`security.ts`
- `src/web/` — React 19 + shadcn/ui + Tailwind v4。`App.tsx`（2 ペイン。左のペインの上でスキルとルールを切り替える）、`components/`（アプリの部品）、`components/ui/`（shadcn が生成した部品）、`lib/`。エイリアス `@/` = `src/web/`
- `test/` — Vitest。一時ディレクトリに偽の home と project を作って試す

## 設計の約束

- **UI は shadcn/ui の部品と Tailwind のトークンだけで組む。** 詳しくは [.claude/rules/ui.md](.claude/rules/ui.md)
- **文言は直書きしない（英語・日本語に対応）。** 画面は `useI18n()` の `t('web.…')`、サーバーのエラーは `new HttpError(status, 'server.…', 引数)`（`message` は英語。返すときに `x-skillman-locale` → `Accept-Language` → サーバーの言語で訳す）、CLI は `translator(locale)`。サーバーの言語（`Env.locale`）は `--lang` → `SKILLMAN_LANG` → `LC_ALL`/`LC_MESSAGES`/`LANG` → OS の順。画面の言語は localStorage の選択 → ブラウザの言語
- ルールの書き出し（`.mdc` の注意書き、`GEMINI.md`/`AGENTS.md` のブロックの見出しと「次のファイルを扱うときに従う」）は `Env.locale` で書く。古いかどうかは全言語の候補と比べる（言語を変えただけで `stale` にしない）

- **Project は画面で選ぶ。** サーバーは Project を持たず、画面が `x-skillman-project` ヘッダー（`encodeURIComponent` したパス）でリクエストごとに送る（タブごとに別の Project を開ける）。`index.ts` のミドルウェアが `resolveProject` で確かめて `c.get('env')`（`cwd` = Project。無ければホーム）を作る。ルートでは `deps.env` ではなく `c.get('env')` を使い、スコープは `parseScopeFor`（Project 未選択なら 400）で読む。ホームは Global と同じ場所なので Project にできない。起動時の `--cwd`（無ければホーム以外で起動したときの今いるフォルダ）は `launchProject` として画面に渡すだけ。最近の Project は `~/.agents/.skillman-projects.json`。`skills check` の結果は Project ごとに持つ
- **正本**は `~/.agents/skills`（Global）と `<cwd>/.agents/skills`（Project。`cwd` は選んだ Project）
- **リンクが要るのは Claude Code だけ。** skills CLI 1.11.0 では Cursor・Gemini CLI・Codex は Global でも Project でも正本を直接読む（`config/agents.ts` の `readsCanonical`）。この 3 つにリンクを張ると同じスキルが 2 回見えるので、張らない（残っているリンクを外すことだけできる）。CLI を上げたらここが変わっていないか確かめる
- Project の Cursor は、CLI の定義（`.agents/skills`）とは別に `.cursor/skills` も見る（`AgentDef.projectOwn`。`agentDir` はここを返し、一覧・リンクを外す・正本へ移すに使う。`agentConfigs` の `projectDir` は CLI どおり）。Global の Cursor と同じ扱いで、ここにはリンクを張らない。Gemini CLI の Project の `.gemini/skills` は見ていない
- 一覧は正本と各エージェントのフォルダを合わせて作る。`SKILL.md` のあるフォルダだけがスキル。`.` で始まるものと `synced`（Claude の同期フォルダ）は除く
- エージェント側の実体フォルダ（未管理）は「正本へ移す」で移せる: コピー → 照合 → 元を `~/.agents/.skillman-backup/<日時>/` へ退避 → 元の場所にリンク。失敗したら戻す。元のフォルダは消さない
- リンクは `createLink`（`services/symlink.ts`）で張り、リンク先は相対パスで書く（Project をコミットしても切れないように。リンクを置くフォルダと正本のフォルダの realpath から計算する。Windows の junction だけ絶対パス）。前に絶対パスで張ったリンクも `linked` と見なす
- リンクを外すときは、シンボリックリンクであることを確かめてから `unlink` する。実体フォルダは消さない
- 削除（`skills remove`）は lock に載っているスキルだけ。手で置いたスキルはこのアプリから消さない
- **skills CLI の版は `package.json` で番号どおりに固定する**（`^` を付けない）。skillman は CLI の出力やエージェントの定義に頼っているので、上げるのは `npm run skills:upgrade` で契約テスト（`test/skills-contract.test.ts`）を通してから。新しい頼りどころを足したら契約テストにも足す。起動時に npm のレジストリへ 1 日 1 回だけ最新版を問い合わせ（`services/skillsCliUpdate.ts`、記録は `~/.agents/.skillman-update-check.json`、`SKILLMAN_NO_UPDATE_CHECK=1` で止める）、新しい版があればターミナルに知らせる
- `skills` CLI は `node <skills/bin/cli.mjs>` を `shell:false` で実行し、stdin は閉じる（対話プロンプトで止まらないように）。同時に 1 つまで。入力は `validate.ts` の正規表現で許したものだけを渡す
- `skills add` には必ず `codex` を足す（正本に入れるため。Claude Code へのリンクは選んだときだけ）
- `skills check` に JSON 出力が無いので、出力の「`↑ name has an update`」「`✎ name has local changes`」を読む（`parseCheckOutput`）。CLI を上げたら形が変わっていないか確かめる
- **ルール**の正本は `~/.agents/rules/<名前>.md`（Project は `<cwd>/.agents/rules`）。frontmatter は Claude Code と同じ `paths`（と任意の `description`、Cursor 用の `alwaysApply`）。ルールには skills CLI も共通の正本も無いので、エージェントごとに書き出し方が違う（`config/rules.ts`）:
  - Claude Code: `.claude/rules/<名前>.md` に正本へのファイルのシンボリックリンク
  - Cursor: `.cursor/rules/<名前>.mdc` を正本から作る（`paths` → `globs`。`skillman:generated` の印を入れる）。Project だけ（Global は設定画面にあり、ファイルが無い）
  - Gemini CLI / Codex: `GEMINI.md` / `AGENTS.md`（Global は `~/.gemini/`・`~/.codex/`）の `<!-- skillman:rules:begin -->`〜`end` のブロックにだけ書く。ブロックの外は 1 文字も変えない（テストで確かめている）。ファイルがリンクならリンク先を書く
- 書き出しは正本から作るので、正本を直すと `stale` になる。「書き出しを更新」（`syncRuleExports`）で作り直す。書き直す・消すときに中身が正本と違えば、先に `~/.agents/.skillman-backup/<日時>/rules/` へ退避する。正本が無いルールの書き出しは自動では消さない
- 外せるのは skillman が作ったもの（リンク・印のある `.mdc`・ブロックの中）だけ。手で置いたルールのファイルには触れない。「正本へ移す」は Claude Code の `.md` と Cursor の `.mdc` から（`.mdc` は `globs` → `paths` に直す）
- gray-matter は読み取りの前に結果をキャッシュするので、YAML が壊れた文字列（Cursor の `globs: **/*.ts` など）を 2 回読むと空の frontmatter が返る。ルールでは `matter(raw, {})` でキャッシュを使わない
- エージェントのルールの仕様（置き場所、`.mdc` の frontmatter、Codex の 32 KiB の上限、Cursor がプロジェクトの `AGENTS.md` も読むこと）は 2026-12 時点のもの。エージェントを上げたら確かめる
- セキュリティ: 127.0.0.1 にだけバインド。Host と Origin がローカル以外なら 403。`/api` は起動ごとのトークン（`x-skillman-token` ヘッダー）が無ければ 401。ファイル API は realpath でスキルのフォルダの外を拒否

## まだ決まっていないこと

- CI を入れるか（リポジトリは GitHub の Kate941-su/skillman。CI は無く、リリースは手元で `prepublishOnly` が確かめる）
- 対応エージェントを増やすか（CLI は 79 に対応）。Phase 3（SKILL.md の編集、lock の差分、カスタムパス）
- ルールの新規作成・編集・削除を画面でできるようにするか。サブフォルダの中のルール（`.claude/rules/frontend/*.md`）を扱うか。`CODEX_HOME` を見るか（今は `~/.codex` 固定）
