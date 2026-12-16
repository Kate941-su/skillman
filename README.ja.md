# skillman

[English](README.md) | 日本語

ローカルにある AI エージェント用スキル（`SKILL.md`）とルールを、ブラウザで一覧・閲覧・管理するツール。スキルの追加・更新・削除は、同梱の [`skills` CLI](https://www.npmjs.com/package/skills)（Vercel Labs）で行う。

- Claude Code・Cursor・Gemini CLI・Codex のスキルを 1 か所で見られる
- `SKILL.md` をプレビューし、`scripts/` や `references/` の中身も見られる
- Claude Code へのリンクをスイッチで付け外しできる
- 手で置いたスキルを、共有の場所（正本）へ移せる
- GitHub からスキルを追加し、更新の確認・更新・削除ができる
- ルール（Claude Code の `.claude/rules/*.md` など）を 1 か所に置き、Cursor の `.mdc`・`GEMINI.md`・`AGENTS.md` へ書き出せる
- 画面・メッセージは日本語と英語に対応

## 必要なもの

- Node.js 22.20 以上（`.nvmrc` 参照）
- macOS（Linux でも動く想定。Windows は未確認）

## インストール

```bash
npm install -g @kaitokitaya/skillman
```

`-g` を付けてグローバルに入れる。どのフォルダからでも `skillman` コマンドが使えるようになる（プロジェクトごとに入れる必要はない）。

- 新しい版にする: もう一度 `npm install -g @kaitokitaya/skillman`
- 入っている版を見る: `npm ls -g @kaitokitaya/skillman`
- 消す: `npm uninstall -g @kaitokitaya/skillman`
- nvm で Node のバージョンを切り替えたときは、切り替えた Node でもう一度入れる

入れずに一度だけ試すとき:

```bash
npx @kaitokitaya/skillman
```

`-g` を付けずに `npm install @kaitokitaya/skillman` とすると、今いるフォルダの `node_modules` に入るだけで、`skillman` コマンドはそのままでは使えない（その場合は `npx skillman` で起動する）。

ソースから使うとき（開発する人向け）:

```bash
git clone https://github.com/Kate941-su/skillman.git
cd skillman
npm install
npm run build
npm link        # skillman コマンドを使えるようにする（一度だけ）
```

## 起動

```bash
skillman
```

どのフォルダで実行してもよい。ブラウザが自動で開く。終了するにはターミナルで `Ctrl+C`。

### Global と Project

- **Global**（`~/.agents/skills` など、すべてのプロジェクトで使うスキルとルール）は、起動するとすぐ見られる
- **Project**（そのプロジェクトの `.agents/skills`・`.claude/skills`・`.claude/rules` など）は、画面で見るプロジェクトを選ぶ。ヘッダーの **プロジェクトを選ぶ** を押し、次のどれかで選ぶ:
  - **フォルダのパス**: `/Users/you/my-app` や `~/my-app` を入れて「開く」
  - **最近**: 前に選んだプロジェクト（`~/.agents/.skillman-projects.json` に 10 件まで残る。× で一覧から外せる）
  - **フォルダから選ぶ**: フォルダを辿り、「このフォルダを選ぶ」。`.git`・`.agents`・`.claude`・`AGENTS.md` などがあるフォルダには印が付く
- 選んだプロジェクトは、画面を開き直しても選ばれたまま。別のプロジェクトにするときは、ヘッダーのプロジェクト名を押して選び直す（「選択を外す」で Global だけに戻る）
- ホームフォルダはプロジェクトに選べない（Global と同じ場所のため）

プロジェクトのフォルダで起動したとき（`cd ~/my-app && skillman`）や、`--cwd` を付けたときは、そのフォルダを選んだ状態で開く。ホームフォルダで起動したときは、何も選ばずに開く。

| オプション | 説明 |
| --- | --- |
| `--port <番号>` | 待ち受けるポート（既定 3456。使われていれば次の番号を使う） |
| `--cwd <パス>` | 最初に選んでおくプロジェクト（既定: 今いるフォルダ。ホームで起動したときは選ばない） |
| `--lang <en\|ja>` | ターミナルの出力と、ルールの書き出しに入れる文の言語（既定: 下の「表示の言語」） |
| `--no-open` | ブラウザを開かない（表示された URL を自分で開く） |
| `-h`, `--help` | 使い方を表示 |

起動時に表示される URL には、起動ごとに変わるトークン（`?token=...`）が付いている。この URL から開かないと画面が使えない。

### 表示の言語

日本語と英語に対応している。

- **画面**: 右上の地球儀のアイコンを押し、メニューから選ぶ。選んだ言語はブラウザに保存される。選んでいなければブラウザの言語設定に従う（日本語でも英語でもなければ英語）。サーバーからのエラーメッセージも画面の言語で出る
- **ターミナルの出力**: `--lang` → 環境変数 `SKILLMAN_LANG` → `LC_ALL` / `LC_MESSAGES` / `LANG` → OS の言語の順に決める
- **ルールの書き出し**: `GEMINI.md`・`AGENTS.md`・`.mdc` に skillman が添える一文（「このルールは次のファイルを扱うときに従う」など）は、ターミナルの出力と同じ言語で書く。言語を変えても、前の言語で書いた書き出しは「書き出しが古い」にはならない（次に書き直したときに今の言語になる）

## スキルの置き場所

| | 正本（スキルの本体） | Claude Code が読む場所 |
| --- | --- | --- |
| Global | `~/.agents/skills/` | `~/.claude/skills/` |
| Project | `<プロジェクト>/.agents/skills/` | `<プロジェクト>/.claude/skills/` |

- **Cursor・Gemini CLI・Codex は正本を直接読む**ので、正本に置けばそのまま使える
- **Claude Code は正本を読まない**ので、`.claude/skills/` に正本へのシンボリックリンクを張って使う

## 画面の使い方

### 一覧（左）

- 上の **Global / Project** で切り替える（Project は先にプロジェクトを選ぶ。上の「Global と Project」）
- 検索欄では、名前・説明・本文から絞り込める（空白で区切ると、すべての語を含むものだけ出る）
- 各スキルの下には、そのスキルを使えるエージェントが出る
- 印の意味:

| 印 | 意味 |
| --- | --- |
| 未管理 | 正本に無く、エージェントのフォルダ（例: `~/.claude/skills/`）にだけ実体がある |
| 競合 | 正本にもエージェントのフォルダにも、同じ名前の別々の実体がある |
| ⚠ | リンク切れがある |
| 更新あり | 「更新を確認」で、取得元に新しい版が見つかった |

### 詳細（右）

- **エージェント連携**: エージェントごとの状態とスイッチ
  - Claude Code: スイッチでリンクを張る・外す。外すときはリンクを消すだけで、正本は消えない
  - Cursor・Gemini CLI・Codex: 正本を直接読むのでスイッチは使わない（「正本を直接読む」と出る）。自分のフォルダに古いリンクが残っている場合だけ、外せる
  - 実体フォルダはスイッチでは消さない
- **SKILL.md** タブ: プレビュー。右上の「Raw 表示」で生のテキストに切り替える
- **Files** タブ: スキルのフォルダ内のファイル。クリックで中身を表示する（1 MB を超えるファイルとバイナリは表示しない）
- **削除**: `skills` CLI で入れたスキルにだけ出る。手で置いたスキルは、このツールからは消せない

### 手で置いたスキルを正本へ移す

「未管理」のスキルを開き、実体フォルダの行にある **正本へ移す** を押す。確認画面に、何をどこへ動かすかが出る。

1. 正本へコピーし、中身が一致することを確かめる
2. 元のフォルダを `~/.agents/.skillman-backup/<日時>/` へ退避する（消さない）
3. Claude Code のフォルダから移したときは、元の場所に正本へのリンクを張る

途中で失敗したら元の状態に戻る。正本へ移すと、Cursor・Gemini CLI・Codex からも見えるようになる。

**元に戻したいとき**（例: Global の Claude Code から `my-skill` を移した場合）:

```bash
rm ~/.claude/skills/my-skill                       # リンクを消す（実体ではないので rm でよい）
mv ~/.agents/.skillman-backup/<日時>/global-claude/my-skill ~/.claude/skills/
rm -r ~/.agents/skills/my-skill                    # 正本のコピーを消す
```

退避したフォルダは自動では消えない。不要になったら `~/.agents/.skillman-backup/` を手で消す。

### スキルを追加する

右上の **＋ 追加** を押す。

- **リポジトリ**: `owner/repo`、`owner/repo@v1.2.3`、`https://github.com/owner/repo`（`/tree/main/skills/xxx` のような途中のパスも可）、`git@github.com:owner/repo.git`
- **入れる場所**: Global か Project
- **リンクするエージェント**: Claude Code にリンクするかどうか（他のエージェントは正本を直接読む）
- **スキル名**: 空ならリポジトリ内のすべて。カンマ区切りで複数指定でき、`core-*` のような `*` も使える

実行中は下にログが流れる。終わると一覧が読み直される。

### 更新する

- **更新を確認**: `skills check` を実行し、更新のあるスキルに「更新あり」の印を付ける
- **すべて更新（n）**: 更新があるときだけ出る。今のタブのスコープで `skills update` を実行する

更新の確認と更新の対象は、`skills` CLI で入れたスキルだけ。

## ルール

左の一覧の上にある **スキル／ルール** で切り替える。

### 置き場所と書き出し方

正本は `~/.agents/rules/<名前>.md`（Project は `<プロジェクト>/.agents/rules/`）。1 ルール 1 ファイルで、frontmatter は Claude Code と同じ書き方にする。

```markdown
---
description: TypeScript の書き方    # 省略可
paths:                              # 省略するといつも使う
  - "src/**/*.ts"
alwaysApply: false                  # Cursor 用。省略可（paths が無ければ true）
---

# 本文
```

| エージェント | 書き出し先 | 書き出し方 |
| --- | --- | --- |
| Claude Code | `.claude/rules/<名前>.md` | 正本へのシンボリックリンク |
| Cursor | `<プロジェクト>/.cursor/rules/<名前>.mdc` | 正本から作る（`paths` → `globs`）。**Project だけ**（Global のルールは Cursor の設定画面にあり、ファイルが無い） |
| Gemini CLI | `~/.gemini/GEMINI.md`・`<プロジェクト>/GEMINI.md` | ファイルの中の skillman のブロックに書き込む |
| Codex | `~/.codex/AGENTS.md`・`<プロジェクト>/AGENTS.md` | 同上 |

- `GEMINI.md`・`AGENTS.md` は、`<!-- skillman:rules:begin -->` から `<!-- skillman:rules:end -->` までだけを書き換える。その外に手で書いた内容は変えない。ファイルが無ければ作り、ブロックしか無いファイルはルールを全部外すと消える
- `paths` のあるルールは、`GEMINI.md`・`AGENTS.md` では「次のファイルを扱うときに従う」という一文を添えて書く（この 2 つには対象のファイルを絞る仕組みが無いため）
- Codex は既定で `AGENTS.md` を 32 KiB までしか読まない。超えると詳細に注意が出る
- Cursor はプロジェクトの `AGENTS.md` も読むので、Project で Cursor と Codex の両方に書き出すと 2 回読まれる（詳細に注意が出る）

### 使い方

- 詳細の **エージェントへの書き出し** で、エージェントごとにスイッチで書き出す・外す。skillman が作ったもの（リンク・`.mdc`・ブロック）だけを外し、手で置いたファイルには触れない
- 正本を直すと、Claude Code はリンクなのでそのまま、Cursor・Gemini CLI・Codex は「書き出しが古い」になる。ヘッダーの **書き出しを更新（n）** で作り直す。書き直す前の中身は `~/.agents/.skillman-backup/<日時>/rules/` に退避する
- 手で置いた Claude Code のルール（`.claude/rules/*.md`）と Cursor のルール（`.cursor/rules/*.mdc`）は「未管理」と出る。**正本へ移す** で正本へ移し、元のファイルは退避する。元の場所には、Claude Code なら正本へのリンク、Cursor なら正本から作り直した `.mdc` を置く
- `GEMINI.md`・`AGENTS.md` に手で書いた内容はルールとしては一覧に出さない。サブフォルダの中のルール（`.claude/rules/frontend/*.md` など）も今は出さない
- ルールの新規作成・削除・編集はこの画面ではできない。正本のフォルダで直接ファイルを作る・直す

## よくあること

| 症状 | 対処 |
| --- | --- |
| 「トークンが違います」と出る | サーバーを再起動するとトークンが変わる。起動時に表示された新しい URL から開き直す |
| 「画面のファイル（dist/web）がありません」 | `npm run build` を実行する |
| 「別の処理を実行中です」 | 追加・更新・削除は同時に 1 つしか動かせない。今の処理が終わるのを待つ |
| ポート 3456 が使われている | 自動で次の番号を使う。固定したいときは `--port` |
| 追加が失敗する（非公開リポジトリ） | ターミナルで `git clone` できるか確かめる（CLI は git の認証情報、`gh`、SSH の順に使う） |

### skills CLI の新しい版

skillman は同梱の `skills` CLI の版を固定している。npm から入れた場合は、skillman の新しい版で上がる。ソースから動かしているときは、起動時に（起動したままなら 1 日ごとに）npm のレジストリへ最新版を問い合わせ、新しい版があればターミナルに知らせる（問い合わせは 1 日 1 回まで。止めるときは `SKILLMAN_NO_UPDATE_CHECK=1`）。知らせが出たら、skillman のフォルダで次を実行する:

```bash
npm run skills:upgrade
```

新しい版を入れ、本物の CLI を動かす契約テストとすべてのテスト・ビルドを流す。通れば新しい版になり、落ちれば元の版に戻る。直し方は [.claude/skills/upgrade-skills-cli/SKILL.md](.claude/skills/upgrade-skills-cli/SKILL.md) にある。

`skills` CLI は匿名の利用統計を送る。止めたいときは `DISABLE_TELEMETRY=1 skillman` で起動する。

## 開発

```bash
npm run dev        # API サーバー（127.0.0.1:3456）と Vite（127.0.0.1:5173）を起動
                   # → http://127.0.0.1:5173/?token=dev を開く
npm run lint
npm run typecheck
npm test
npm run test:contract   # 本物の skills CLI を動かす契約テストだけ
npm run build
```

本物のホームに触れずに試すときは、偽の HOME で起動する:

```bash
HOME=/tmp/fakehome node dist/cli.js --cwd /tmp/fakeproj
```

画面・メッセージの文言はコードに直接書かず、`src/shared/i18n/ja.ts`（キーと引数の形を決める）と `src/shared/i18n/en.ts` に書く。片方にしか無いキーは型チェックで見つかる。

画面は shadcn/ui と Tailwind CSS で作っている。部品の追加は `npx shadcn@latest add <name>`。色や部品の使い分けのルールは [.claude/rules/ui.md](.claude/rules/ui.md)、設計の約束とフォルダの構成は [CLAUDE.md](CLAUDE.md) にある。

## ライセンス

[MIT](LICENSE)
