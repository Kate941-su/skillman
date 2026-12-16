# skills-ui（skillman）

ローカルの AI エージェント用スキル（`SKILL.md`）を、ブラウザで一覧・閲覧・管理するローカル Web アプリ。Vercel Labs の `skills` CLI（依存パッケージとして同梱）をラップする。利用者は自分だけ（npm には公開していない）。

## コマンド

- `npm install` — 依存を入れる（Node は `.nvmrc` の 22.20 以上）
- `npm run dev` — 開発。API サーバー（127.0.0.1:3456、トークンは `dev`）と Vite（127.0.0.1:5173）を同時に起動。`http://127.0.0.1:5173/?token=dev` を開く
- `npm run build` — `dist/web`（Vite）と `dist/cli.js`（tsup）を作る
- `npm start` / `skills-ui` — ビルド済みを起動してブラウザを開く。`--port` `--cwd <Project の基準>` `--no-open`
- `npm link` — `skills-ui` コマンドとして使えるようにする（一度だけ）
- `npm run lint` / `npm run typecheck` / `npm test`

本物の `~` に触れずに試すときは `HOME=<一時フォルダ> node dist/cli.js --cwd <一時フォルダ>` で起動する。

## 構成

- `bin/cli.ts` — 起動（ポート探し・トークン生成・ブラウザを開く）
- `src/shared/types.ts` — API の型（フロントとサーバーで共有）
- `src/server/` — Hono。`config/agents.ts`（エージェントとパス）、`services/`（`catalog` 一覧・`symlink` リンク・`adopt` 正本へ移す・`reader` SKILL.md とファイル・`lock` lock の読み取り・`cliRunner` CLI 実行）、`routes/`、`security.ts`
- `src/web/` — React 19 + Tailwind v4。`App.tsx`（2 ペイン）と `components/`
- `test/` — Vitest。一時ディレクトリに偽の home と project を作って試す

## 設計の約束

- **正本**は `~/.agents/skills`（Global）と `<cwd>/.agents/skills`（Project）
- **リンクが要るのは Claude Code だけ。** skills CLI 1.11.0 では Cursor・Gemini CLI・Codex は Global でも Project でも正本を直接読む（`config/agents.ts` の `readsCanonical`）。この 3 つにリンクを張ると同じスキルが 2 回見えるので、張らない（残っているリンクを外すことだけできる）。CLI を上げたらここが変わっていないか確かめる
- 一覧は正本と各エージェントのフォルダを合わせて作る。`SKILL.md` のあるフォルダだけがスキル。`.` で始まるものと `synced`（Claude の同期フォルダ）は除く
- エージェント側の実体フォルダ（未管理）は「正本へ移す」で移せる: コピー → 照合 → 元を `~/.agents/.skills-ui-backup/<日時>/` へ退避 → 元の場所にリンク。失敗したら戻す。元のフォルダは消さない
- リンクを外すときは、シンボリックリンクであることを確かめてから `unlink` する。実体フォルダは消さない
- 削除（`skills remove`）は lock に載っているスキルだけ。手で置いたスキルはこのアプリから消さない
- `skills` CLI は `node <skills/bin/cli.mjs>` を `shell:false` で実行し、stdin は閉じる（対話プロンプトで止まらないように）。同時に 1 つまで。入力は `validate.ts` の正規表現で許したものだけを渡す
- `skills add` には必ず `codex` を足す（正本に入れるため。Claude Code へのリンクは選んだときだけ）
- `skills check` に JSON 出力が無いので、出力の「`↑ name has an update`」「`✎ name has local changes`」を読む（`parseCheckOutput`）。CLI を上げたら形が変わっていないか確かめる
- セキュリティ: 127.0.0.1 にだけバインド。Host と Origin がローカル以外なら 403。`/api` は起動ごとのトークン（`x-skills-ui-token` ヘッダー）が無ければ 401。ファイル API は realpath でスキルのフォルダの外を拒否

## まだ決まっていないこと

- npm に公開するか（公開するならパッケージ名の空き、README、LICENSE、CI）
- GitHub にリポジトリを作り、CI を入れるか
- 対応エージェントを増やすか（CLI は 79 に対応）。Phase 3（SKILL.md の編集、lock の差分、カスタムパス）
