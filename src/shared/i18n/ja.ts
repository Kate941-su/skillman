// 日本語の文言。キーと引数の形はここで決め、en.ts は同じ形にする（型で確かめる）

export const ja = {
  // ---- サーバーのエラー ----
  'server.jsonBodyRequired': 'JSON の本文が必要です',
  'server.project.notSelected': 'Project を見るには、先にプロジェクトのフォルダを選んでください',
  'server.project.pathRequired': 'フォルダのパスを指定してください',
  'server.project.notAbsolute': (p: { path: string }) =>
    `フォルダは / から始まる絶対パスで指定してください: ${p.path}`,
  'server.project.missing': (p: { path: string }) => `フォルダがありません: ${p.path}`,
  'server.project.notDirectory': (p: { path: string }) => `フォルダではありません: ${p.path}`,
  'server.project.isHome':
    'ホームフォルダは Global と同じ場所なので、Project には選べません。Global のタブで見てください',
  'server.project.unreadable': (p: { path: string }) => `フォルダの中を読めません: ${p.path}`,
  'server.hostNotAllowed': 'Host が許可されていません',
  'server.originNotAllowed': 'Origin が許可されていません',
  'server.badToken': 'トークンが違います。起動時に表示された URL から開き直してください',
  'server.invalidScope': 'scope は global か project を指定してください',
  'server.unknownAgent': (p: { value: string }) => `不明なエージェントです: ${p.value}`,
  'server.invalidSkillName': 'スキル名に使えない文字が含まれています',
  'server.invalidRuleName': 'ルール名に使えない文字が含まれています',
  'server.invalidSkillSelector': (p: { value: string }) => `スキル名の指定が不正です: ${p.value}`,
  'server.repoRequired': 'リポジトリを指定してください',
  'server.invalidRepo':
    'リポジトリは owner/repo、https://github.com/owner/repo、git@github.com:owner/repo.git の形で指定してください',
  'server.invalidBoolean': (p: { name: string }) => `${p.name} は true か false を指定してください`,
  'server.agentsMustBeArray': 'agents は配列で指定してください',
  'server.skillFolderUnreadable': 'このスキルのフォルダが読めません',
  'server.notInstalledByCli': 'skills CLI で入れたスキルではないので、ここからは削除できません',
  'server.busy': '別の処理を実行中です。終わってからやり直してください',
  'server.skillNotFound': (p: { id: string }) => `スキル ${p.id} が見つかりません`,
  'server.ruleNotFound': (p: { id: string }) => `ルール ${p.id} が見つかりません`,
  'server.link.noCanonicalSkill': '正本にスキルが無いのでリンクを張れません',
  'server.link.noCanonicalRule': '正本にルールが無いのでリンクを張れません',
  'server.link.realFolder': (p: { path: string }) =>
    `${p.path} に実体フォルダがあるのでリンクを張れません`,
  'server.link.realFile': (p: { path: string }) =>
    `${p.path} に実体ファイルがあるのでリンクを張れません`,
  'server.link.foreign': (p: { path: string }) =>
    `${p.path} は別の場所を指しているのでリンクを張れません`,
  'server.link.notSymlink': (p: { path: string }) =>
    `${p.path} はシンボリックリンクではないので外せません`,
  'server.link.agentDirIsCanonical':
    'このエージェントのフォルダは正本そのものなので、リンクの切り替えはできません',
  'server.link.readsCanonical': 'このエージェントは正本を直接読むので、リンクは要りません',
  'server.read.badPath': 'パスが不正です',
  'server.read.outsideSkill': 'スキルのフォルダの外は読めません',
  'server.read.fileNotFound': 'ファイルがありません',
  'server.read.linkOutsideSkill': 'スキルのフォルダの外を指すリンクは読めません',
  'server.read.notAFile': 'ファイルではありません',
  'server.adopt.alreadyCanonical': 'このエージェントのフォルダはすでに正本です',
  'server.adopt.sourceMissing': (p: { path: string }) => `${p.path} がありません`,
  'server.adopt.notRealFolder': (p: { path: string }) => `${p.path} は実体フォルダではありません`,
  'server.adopt.noSkillMd': (p: { path: string }) => `${p.path} に SKILL.md がありません`,
  'server.adopt.canonicalExists': (p: { path: string }) =>
    `正本に同じ名前のもの（${p.path}）がすでにあります`,
  'server.adopt.backupExists': (p: { path: string }) => `退避先 ${p.path} がすでにあります`,
  'server.adopt.copyMismatch': (p: { source: string; canonical: string }) =>
    `コピーの中身が一致しません（元: ${p.source}、正本: ${p.canonical}）`,
  'server.rules.brokenSymlink': (p: { path: string }) =>
    `${p.path} はリンク切れのシンボリックリンクなので書き込めません`,
  'server.rules.noCanonical': '正本にルールが無いので書き出せません',
  'server.rules.unsupportedTarget': 'このエージェントにはこのスコープのルールを書き出せません',
  'server.rules.handWritten': (p: { path: string }) =>
    `${p.path} は手で置いたファイルなので、skillman からは変えません`,
  'server.rules.notGenerated': (p: { path: string }) =>
    `${p.path} は skillman が書き出したものではないので変えません`,
  'server.rules.cannotAdopt': 'このエージェントのルールは正本へ移せません',
  'server.rules.notRealFile': (p: { path: string }) => `${p.path} は実体ファイルではありません`,
  'server.rules.generatedFile': (p: { path: string }) =>
    `${p.path} は skillman が書き出したファイルです`,
  'server.rules.writeMismatch': '正本に書いた中身が一致しません',
  'server.lockReadFailed': 'lock の読み込みに失敗しました:',

  // ---- ルールの書き出し（エージェントが読むファイルに入る文） ----
  'export.cursorNote': 'このファイルは直さず、元のファイルを直してください',
  'export.blockHeader': (p: { source: string }) =>
    `ここから下は skillman が ${p.source} のルールから書き出します。手で直さず、元のファイルを直してください`,
  'export.appliesTo': (p: { list: string }) =>
    `このルールは次のファイルを扱うときに従う: ${p.list}`,

  // ---- CLI ----
  'cli.help': `skillman: ローカルの AI エージェント用スキルとルールをブラウザで管理する

使い方: skillman [オプション]

  --port <番号>   待ち受けるポート（既定: 3456。使われていれば次の番号）
  --cwd <パス>    最初に開くプロジェクトのフォルダ（既定: 今いるフォルダ。
                  ホームで起動したときは選ばず、画面で選ぶ）
  --lang <言語>   表示の言語（en / ja。既定: 環境変数 LANG などから決める）
  --no-open       ブラウザを自動で開かない
  --dev           開発用（Vite の dev サーバー http://localhost:5173 から使う）
  -h, --help      この説明を表示
`,
  'cli.cwdInvalid': (p: { message: string }) => `--cwd が使えません: ${p.message}`,
  'cli.badPort': (p: { value: string }) => `--port が不正です: ${p.value}`,
  'cli.badLang': (p: { value: string }) => `--lang は en か ja を指定してください: ${p.value}`,
  'cli.noWebFiles': '画面のファイル（dist/web）がありません。先に npm run build を実行してください',
  'cli.listenFailed': (p: { port: number }) => `ポート ${p.port} で起動できませんでした:`,
  'cli.started': (p: { cwd: string }) => `skillman を起動しました（Project: ${p.cwd}）`,
  'cli.startedNoProject':
    'skillman を起動しました（Project は画面の「プロジェクトを選ぶ」から選べます）',
  'cli.quitHint': '終了するには Ctrl+C',
  'cli.openFailed': 'ブラウザを開けませんでした。上の URL を開いてください',
  'cli.skillsUpdate': (p: { current: string; latest: string }) =>
    `skills CLI の新しい版 ${p.latest} が出ています（今は ${p.current}）。次のコマンドで、skillman が動くか確かめてから上げられます:`,

  // ---- skills CLI を上げる（npm run skills:upgrade） ----
  'upgrade.notPinned': (p: { value: string }) =>
    `package.json の skills が版の番号で固定されていません: ${p.value}`,
  'upgrade.fetchFailed': (p: { message: string }) => `最新版を調べられませんでした: ${p.message}`,
  'upgrade.upToDate': (p: { current: string; latest: string }) =>
    `skills CLI は最新です（固定している版 ${p.current}、最新 ${p.latest}）`,
  'upgrade.start': (p: { current: string; latest: string }) =>
    `skills CLI を ${p.current} から ${p.latest} に上げて、skillman が動くか確かめます`,
  'upgrade.notes': 'リリースノート:',
  'upgrade.diff': '中身の差分:',
  'upgrade.installFailed': (p: { latest: string }) =>
    `skills@${p.latest} を入れられませんでした。元の版に戻します`,
  'upgrade.ok': (p: { current: string; latest: string }) =>
    `✓ すべて通りました。skills CLI を ${p.current} から ${p.latest} に上げました（package.json・package-lock.json・dist）`,
  'upgrade.okNext':
    '  残りの作業: リリースノートを読み、CLAUDE.md の skills CLI の版の記述を直して、ブランチでコミットする',
  'upgrade.failed': (p: { latest: string; steps: string }) =>
    `✗ skills ${p.latest} では通りませんでした: ${p.steps}`,
  'upgrade.reverted': (p: { current: string }) =>
    `元の版 ${p.current} に戻しました。直すときは npm run skills:upgrade -- --keep で新しい版のままにして、.claude/skills/upgrade-skills-cli の手順で直す`,
  'upgrade.kept': (p: { latest: string }) =>
    `--keep なので ${p.latest} のままにしました。.claude/skills/upgrade-skills-cli の手順で直す`,

  // ---- 画面: 共通 ----
  'web.loading': '読み込み中…',
  'web.cancel': 'キャンセル',
  'web.close': '閉じる',
  'web.switching': '切り替え中…',
  'web.exporting': '書き出し中…',
  'web.listSeparator': '・',
  'web.metadata': 'メタデータ',
  'web.showRaw': 'Raw 表示',
  'web.showPreview': 'プレビュー表示',
  'web.updatedAt': (p: { date: string }) => `更新: ${p.date}`,
  'web.brokenLinks': 'リンク切れがあります',
  'web.realSuffix': '（実体）',
  'web.badge.unmanaged': '未管理',
  'web.badge.conflict': '競合',
  'web.badge.hasUpdate': '更新あり',
  'web.badge.noCanonical': '正本なし',
  'web.badge.stale': '書き出しが古い',
  'web.adopt.button': '正本へ移す',
  'web.adopt.title': (p: { name: string }) => `「${p.name}」を正本へ移す`,
  'web.adopt.rollback': '途中で失敗したときは元の状態に戻します。',
  'web.adopt.run': '移す',
  'web.language': '表示の言語',

  // ---- 画面: 一覧とヘッダー ----
  'web.kind.skills': (p: { count: number }) => `スキル（${p.count}）`,
  'web.kind.rules': (p: { count: number }) => `ルール（${p.count}）`,
  'web.list.count': (p: { shown: number; total: number | null }) =>
    p.total === null ? `${p.shown} 件` : `${p.shown} 件 / 全 ${p.total} 件`,
  'web.select.skill': '左の一覧からスキルを選んでください',
  'web.select.rule': '左の一覧からルールを選んでください',
  'web.empty.noMatchSkill': '一致するスキルがありません',
  'web.empty.noMatchRule': '一致するルールがありません',
  'web.empty.noSkills': (p: { dir: string }) =>
    `${p.dir} にも各エージェントのフォルダにもスキルがありません。「追加」から入れられます`,
  'web.empty.noRules': (p: { dir: string }) =>
    `${p.dir} にも各エージェントのフォルダにもルールがありません。${p.dir}/<名前>.md を置くか、Claude Code のルールを「正本へ移す」で移せます`,
  'web.sync.nothing': '書き直すものはありませんでした',
  'web.sync.done': (p: { files: string[]; backup: string }) =>
    `${p.files.join('、')} を書き直しました。前の中身は ${p.backup} にあります`,
  'web.sync.title': '正本と違ってしまった書き出し（.mdc・GEMINI.md・AGENTS.md）を作り直します',
  'web.sync.button': (p: { count: number }) => `書き出しを更新（${p.count}）`,
  'web.dismissNotice': 'お知らせを閉じる',
  'web.search.skills': 'スキルを検索（名前・説明・本文）',
  'web.search.rules': 'ルールを検索（名前・説明・本文）',
  'web.check.title': 'skills check を実行して、更新があるスキルに印を付けます',
  'web.check.button': '更新を確認',
  'web.updateAll.title': (p: { scope: string }) => `skills update（${p.scope}）を実行します`,
  'web.updateAll.button': (p: { count: number }) => `すべて更新（${p.count}）`,
  'web.add.button': '追加',

  // ---- 画面: プロジェクトを選ぶ ----
  'web.project.select': 'プロジェクトを選ぶ',
  'web.project.change': (p: { path: string }) => `プロジェクトを切り替える（今: ${p.path}）`,
  'web.project.needed':
    'Project のスキルとルールを見るには、プロジェクトのフォルダを選んでください。',
  'web.project.dialogTitle': 'プロジェクトを選ぶ',
  'web.project.dialogDescription':
    'Project のタブで見るフォルダを選びます。そのフォルダの .agents/skills・.claude/skills・.claude/rules などを表示します。',
  'web.project.current': (p: { path: string }) => `今のプロジェクト: ${p.path}`,
  'web.project.pathLabel': 'フォルダのパス',
  'web.project.pathPlaceholder': '/Users/you/my-app',
  'web.project.open': '開く',
  'web.project.recent': '最近',
  'web.project.browse': 'フォルダから選ぶ',
  'web.project.noRecent':
    'まだありません。「フォルダから選ぶ」か、上にパスを入れて選んでください。',
  'web.project.removeRecent': (p: { path: string }) => `${p.path} を最近の一覧から外す`,
  'web.project.up': '上のフォルダへ',
  'web.project.home': 'ホームへ',
  'web.project.looksLikeProject': '.git・.agents・.claude などがあるフォルダ',
  'web.project.noDirs': 'この中にフォルダはありません',
  'web.project.truncated': (p: { count: number }) => `先頭の ${p.count} 件だけ表示しています`,
  'web.project.chooseThis': 'このフォルダを選ぶ',
  'web.project.clear': '選択を外す',

  // ---- 画面: スキルの詳細 ----
  'web.skill.source': (p: { source: string }) => `取得元: ${p.source}`,
  'web.skill.delete': '削除',
  'web.skill.deleting': '削除中…',
  'web.skill.deleteFailed': (p: { log: string }) => `削除に失敗しました:\n${p.log}`,
  'web.skill.unmanaged': (p: { dir: string; agents: string }) =>
    `このスキルは正本（${p.dir}）にありません。「正本へ移す」で移すと、${p.agents} からも使えるようになります。`,
  'web.skill.conflict': (p: { agents: string }) =>
    `正本とは別に、${p.agents} のフォルダにも同じ名前の実体フォルダがあります。どちらを残すか確かめて、片方を手で整理してください。`,
  'web.skill.broken': 'リンク切れだけが残っています。スイッチをオフにするとリンクを外せます。',
  'web.skill.hasUpdate': '取得元に新しい版があります。ヘッダーの「すべて更新」で更新できます。',
  'web.skill.linksTitle': 'エージェント連携（シンボリックリンク）',
  'web.skill.adopt.copy': '正本へコピーします',
  'web.skill.adopt.backup': '元のフォルダは消さずに退避します',
  'web.skill.adopt.linkBack': (p: { agent: string }) =>
    `元の場所（${p.agent}）に、正本を指すシンボリックリンクを張ります`,
  'web.skill.adopt.noLinkBack': (p: { agent: string }) =>
    `${p.agent} は正本を直接読むので、元の場所にはリンクを張りません`,
  'web.skill.adopt.note': (p: { agents: string }) =>
    `正本に置くと、${p.agents} など正本を直接読むエージェントからも見えるようになります。`,
  'web.skill.deleteDialog.title': (p: { name: string }) => `「${p.name}」を削除しますか？`,
  'web.skill.deleteDialog.description':
    '次のコマンドを実行し、正本と各エージェントのリンクを消します。元に戻すには、もう一度追加してください。',
  'web.skill.deleteDialog.confirm': '削除する',

  // ---- 画面: スキルのリンク ----
  'web.link.canonical': '正本を直接読む',
  'web.link.linked': 'リンク済み',
  'web.link.real': '実体フォルダ',
  'web.link.foreign': '別の場所へのリンク',
  'web.link.broken': 'リンク切れ',
  'web.link.none': '未リンク',
  'web.link.invisible': '正本に無いので見えない',
  'web.link.duplicate': '（正本も直接読むので重複）',
  'web.link.aria': (p: { agent: string }) => `${p.agent} へのリンク`,

  // ---- 画面: ルール ----
  'web.ruleHow.symlink': '正本へのリンク',
  'web.ruleHow.file': '正本から .mdc を書き出す',
  'web.ruleHow.block': 'ファイルの中のブロックに書き込む',
  'web.ruleState.linked': 'リンク済み',
  'web.ruleState.exported': '書き出し済み',
  'web.ruleState.stale': '書き出し済み（正本と違う）',
  'web.ruleState.real': '実体ファイル',
  'web.ruleState.foreignLink': '別の場所へのリンク',
  'web.ruleState.foreignFile': 'skillman 以外のファイル',
  'web.ruleState.broken': 'リンク切れ',
  'web.ruleState.noneLink': '未リンク',
  'web.ruleState.noneExport': '未書き出し',
  'web.ruleState.unsupported': 'Global のルールは設定画面にあり、ファイルに書き出せない',
  'web.ruleTarget.aria': (p: { agent: string }) => `${p.agent} への書き出し`,
  'web.rule.appliesTo': '対象:',
  'web.rule.always': 'いつも',
  'web.rule.onDemand': '必要なときだけ（Cursor）',
  'web.rule.unmanaged': (p: { dir: string }) =>
    `このルールは正本（${p.dir}）にありません。「正本へ移す」で移すと、ほかのエージェントにも書き出せるようになります。`,
  'web.rule.conflict': (p: { agents: string }) =>
    `正本とは別に、${p.agents} のフォルダにも同じ名前の実体ファイルがあります。どちらを残すか確かめて、片方を手で整理してください。`,
  'web.rule.broken':
    '正本が無く、リンク切れや前に書き出した中身だけが残っています。スイッチをオフにすると外せます。',
  'web.rule.stale': (p: { backup: string }) =>
    `書き出した中身が今の正本と違います（正本を直したか、書き出し先を手で直したため）。作り直すと、前の中身は ${p.backup} に退避します。`,
  'web.rule.syncButton': '書き出しを更新する',
  'web.rule.codexTooLarge': (p: { path: string; size: string }) =>
    `${p.path} が ${p.size} あります。Codex は既定で 32 KiB までしか読まないので、後ろのルールが読まれません。`,
  'web.rule.cursorTwice':
    'Cursor はプロジェクトの AGENTS.md も読むので、このルールが 2 回読まれます。Cursor か Codex のどちらかをオフにしてください。',
  'web.rule.exportsTitle': 'エージェントへの書き出し',
  'web.rule.body': '本文',
  'web.rule.adopt.write': (p: { convert: boolean }): string =>
    p.convert ? '正本へ、globs を paths に直して書きます' : '正本へ書きます',
  'web.rule.adopt.backup': '元のファイルは消さずに退避します',
  'web.rule.adopt.linkBack': (p: { agent: string }) =>
    `元の場所（${p.agent}）に、正本を指すシンボリックリンクを張ります`,
  'web.rule.adopt.generate': (p: { agent: string }) =>
    `元の場所（${p.agent}）に、正本から作り直した .mdc を置きます`,
  'web.rule.adopt.note':
    '移したあとは、ほかのエージェントへの書き出しをスイッチで切り替えられます。',

  // ---- 画面: スキルの追加 ----
  'web.addSkill.title': 'スキルを追加',
  'web.addSkill.description': 'GitHub などのリポジトリから skills add で入れます。',
  'web.addSkill.repo': 'リポジトリ',
  'web.addSkill.repoPlaceholder': 'owner/repo または https://github.com/owner/repo',
  'web.addSkill.scope': '入れる場所',
  'web.addSkill.agents': 'リンクするエージェント',
  'web.addSkill.canonicalNote': (p: { dir: string; agents: string }) =>
    `スキルの本体は正本（${p.dir}）に置かれます。${p.agents} は正本を直接読むので、リンクしなくても使えます。`,
  'web.addSkill.names': 'スキル名',
  'web.addSkill.namesHint': '（空ならリポジトリ内のすべて。カンマ区切り、* も使える）',
  'web.addSkill.namesPlaceholder': '例: frontend-design, core-*',
  'web.addSkill.adding': '追加中…',
  'web.addSkill.submit': '追加する',

  // ---- 画面: CLI のログ ----
  'web.job.running': '実行中…',
  'web.job.done': '完了しました',
  'web.job.failed': (p: { code: number }) => `失敗しました（終了コード ${p.code}）`,
  'web.job.error': (p: { message: string }) => `エラー: ${p.message}`,
  'web.job.disconnected': '接続が切れました',
  'web.job.update': (p: { scope: string }) => `skills update（${p.scope}）`,

  // ---- 画面: ファイル ----
  'web.files.symlink': 'シンボリックリンク',
  'web.files.pick': '左のファイルを選ぶと中身を表示します',
  'web.files.binary': 'バイナリファイルなので表示しません',
  'web.files.tooLarge': '1 MB を超えるので表示しません',
};

export type Messages = typeof ja;
