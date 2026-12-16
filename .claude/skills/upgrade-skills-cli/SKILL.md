---
name: upgrade-skills-cli
description: skillman が同梱している skills CLI（Vercel Labs、npm の skills）を新しい版に上げる。契約テストで skillman が頼っていること（エージェントの定義・引数・check の出力・lock）を確かめ、通らなければ直してから上げる。「skills CLI を上げて」「skills の更新に追従して」「skills の新しい版が出ています」と言われたとき、skillman の起動時に「skills CLI の新しい版 … が出ています」と出たとき、npm run skills:upgrade が失敗したときに使う。
---

# skills CLI を上げる

skillman は skills CLI の公式 API だけでなく、画面に出る文字列やパスの決まりにも頼っている。版は `package.json` で**番号どおりに固定**し（`^` を付けない）、上げるときは必ずこの手順で確かめる。

## いつ気づくか

`skillman` は起動時（と起動したままなら 1 日ごと）に npm のレジストリへ最新版を問い合わせる。問い合わせは 1 日 1 回までで、結果は `~/.agents/.skillman-update-check.json` に残る。新しい版があればターミナルに次のように出る:

```
skills CLI の新しい版 1.12.0 が出ています（今は 1.11.0）。次のコマンドで、skillman が動くか確かめてから上げられます:
  cd ~/skillman && npm run skills:upgrade
```

止めるときは `SKILLMAN_NO_UPDATE_CHECK=1`。

## 手順

1. **ブランチを切る。** `git branch --show-current` が `main` なら `git switch -c chore/skills-<新しい版>`。
2. **試す。** `npm run skills:upgrade` を実行する。スクリプト（`scripts/upgrade-skills.ts`）は次の順に進む:
   1. 最新版を入れる（`npm install --save-exact`）
   2. 契約テスト（`npm run test:contract`）、`typecheck`、`test`、`lint`、`build` を流す
   3. すべて通れば新しい版のままにする。1 つでも落ちれば元の版に戻し、`dist` も作り直す（グローバルの `skillman` を壊さないため）

   版を指定するときは `-- --to 1.12.0`。
3. **通ったら**、次の「通ったあと」へ進む。
4. **落ちたら**、`npm run skills:upgrade -- --keep` で新しい版のまま、下の「落ちたときに見るところ」を直す。直したら `npm test` と `npm run build` を通し、最後にもう一度 `npm run test:contract` を流す。

### 通ったあと

- リリースノート（https://github.com/vercel-labs/skills/releases）と差分（`npm diff --diff=skills@<前> --diff=skills@<新>`）を読む。テストで見ていない変化が無いかを見る: 対話プロンプトの増加（`-y` で飛ばせるか）、テレメトリ、`add` の既定（`--copy` が既定になる、など）、`.agents/skills` 以外の正本、新しいフラグの必須化
- `CLAUDE.md` の「skills CLI 1.11.0 では…」の版の番号を新しい版に直す（契約テストが通っていれば中身は成り立っている）
- 偽の HOME で画面から一通り試す: `HOME=$(mktemp -d) node dist/cli.js --cwd $(mktemp -d)`。追加（例: `vercel-labs/agent-skills` から 1 つ）→ 更新を確認 → 削除
- コミットする（`chore: skills CLI を <新> に上げる`）。PR とマージはユーザーが行う

## 落ちたときに見るところ

契約テスト（`test/skills-contract.test.ts`）の各テストは、skillman の次の場所に対応している。落ちたテストから、直す場所を探す。

| 落ちたテスト | 何が変わったか | 直す場所 |
| --- | --- | --- |
| 版 | `package.json` が固定されていない／入っている版と違う | `npm install --save-exact skills@<版>` |
| エージェントの CLI 名・フォルダ・正本を読むか | `getSupportedAgents()` の `id`・`projectSkillsDir`・`globalSkillsDir`・`universal` | `src/server/config/agents.ts` の `AGENT_DEFS`（`cliName`・`global`・`project`・`readsCanonical`）。`readsCanonical` が変わると、リンクを張る・張らないの判定（`routes/links.ts`、`adopt.ts`、画面の `AgentLinkMatrix`）と CLAUDE.md の説明も変わる |
| 使っているサブコマンドとフラグ | `add` `remove` `update` や `-g` `-p` `-y` `-a` `-s` の名前 | `src/server/services/cliRunner.ts` の `build*Args` |
| check の出力の文言 | `↑ name has an update` / `✎ name has local changes` の形 | `parseCheckOutput`（と `isCheckOk`。更新があると終了コード 1 になる決まりが変わっていないかも CLI のコードで確かめる） |
| 本物の CLI で追加・確認・削除 | 正本の場所、Claude Code へのリンクの張り方、Cursor・Gemini CLI が自分のフォルダを作らないこと、lock の `status`・`source`、`remove` の後始末 | `CANONICAL_AGENT`（`codex` を渡すと正本に入る、という前提）、`services/lock.ts`（`listSkills` の返す形）、`services/catalog.ts` |

- CLI の中身は `node_modules/skills/dist/` にある。型は `node_modules/skills/dist/index.d.mts`、使い方は `node_modules/skills/docs/`
- 契約テストで確かめていない頼りどころを見つけたら、**先に契約テストに足してから**直す（次に上げるときも同じ確かめ方ができるように）
- 直し方の判断に迷う変更（`readsCanonical` が変わってリンクの方針を変える必要がある、など）は、ユーザーに選択肢を示して決めてもらう

## 前の版に戻すとき

```bash
npm install --save-exact skills@<前の版>
npm run build
```
