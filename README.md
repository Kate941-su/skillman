# skillman

English | [日本語](README.ja.md)

A local web app for browsing and managing your AI agent skills (`SKILL.md`) and rules. It uses the bundled [`skills` CLI](https://www.npmjs.com/package/skills) (Vercel Labs) to add, update, and remove skills.

- See the skills for Claude Code, Cursor, Gemini CLI, and Codex in one place
- Preview `SKILL.md` and browse files in `scripts/`, `references/`, and other folders
- Link a skill to Claude Code, or unlink it, with a switch
- Move skills you placed by hand into the shared location (the canonical folder)
- Add skills from GitHub, check them for updates, update them, and remove them
- Keep rules (such as Claude Code's `.claude/rules/*.md`) in one place and export them to Cursor `.mdc` files, `GEMINI.md`, and `AGENTS.md`
- The UI and messages are available in English and Japanese

## Requirements

- Node.js 22.20 or later (see `.nvmrc`)
- macOS (Linux should work too; Windows is untested)

## Installation

```bash
npm install -g @kaitokitaya/skillman
```

Install it globally with `-g`. This gives you the `skillman` command in any folder; you do not need to install it in each project.

- Upgrade: run `npm install -g @kaitokitaya/skillman` again
- See the installed version: `npm ls -g @kaitokitaya/skillman`
- Uninstall: `npm uninstall -g @kaitokitaya/skillman`
- If you switch Node versions with nvm, install it again under the new Node version

To try it once without installing:

```bash
npx @kaitokitaya/skillman
```

Without `-g` (`npm install @kaitokitaya/skillman`), the package only goes into the current folder's `node_modules`, and the `skillman` command is not on your PATH (start it with `npx skillman` instead).

To run from source (for development):

```bash
git clone https://github.com/Kate941-su/skillman.git
cd skillman
npm install
npm run build
npm link        # makes the skillman command available (once)
```

## Starting

```bash
skillman
```

Run it from any folder. The browser opens automatically. Press `Ctrl+C` in the terminal to quit.

### Global and Project

- **Global** (skills and rules for every project, such as `~/.agents/skills`) is available as soon as the app opens
- **Project** (a project's `.agents/skills`, `.claude/skills`, `.claude/rules`, and so on): pick the project in the app. Click **Select project** in the header and choose one of these ways:
  - **Folder path**: enter `/Users/you/my-app` or `~/my-app` and click Open
  - **Recent**: projects you picked before (up to 10, kept in `~/.agents/.skillman-projects.json`; remove one with ×)
  - **Browse**: walk through folders and click "Select this folder". Folders that contain `.git`, `.agents`, `.claude`, `AGENTS.md`, and similar are marked
- The selected project stays selected when you reopen the app. To switch, click the project name in the header and pick another one ("Clear selection" goes back to Global only)
- Your home folder cannot be a project (it is the same place as Global)

When you start skillman inside a project folder (`cd ~/my-app && skillman`) or pass `--cwd`, that folder is selected when the app opens. When you start it in your home folder, no project is selected.

| Option | Description |
| --- | --- |
| `--port <number>` | Port to listen on (default 3456; if it is taken, the next free port is used) |
| `--cwd <path>` | Project to select when the app opens (default: the current folder; none when started in your home folder) |
| `--lang <en\|ja>` | Language of the terminal output and of the text added to rule exports (default: see "Language" below) |
| `--no-open` | Do not open the browser (open the printed URL yourself) |
| `-h`, `--help` | Show help |

The URL printed at startup carries a token (`?token=...`) that changes every time the server starts. The app only works when opened from that URL.

### Language

skillman supports English and Japanese.

- **UI**: click the globe icon at the top right and pick a language from the menu. Your choice is saved in the browser. Until you choose, the browser's language setting is used (English if it is neither English nor Japanese). Error messages from the server follow the UI language too
- **Terminal output**: decided by `--lang`, then the `SKILLMAN_LANG` environment variable, then `LC_ALL` / `LC_MESSAGES` / `LANG`, then the OS language
- **Rule exports**: the sentences skillman adds to `GEMINI.md`, `AGENTS.md`, and `.mdc` files (such as "Follow this rule when working with these files") use the same language as the terminal output. Changing the language does not mark exports written in the other language as outdated; they switch to the current language the next time they are rewritten

## Where skills live

| | Canonical folder (the skill itself) | Where Claude Code reads |
| --- | --- | --- |
| Global | `~/.agents/skills/` | `~/.claude/skills/` |
| Project | `<project>/.agents/skills/` | `<project>/.claude/skills/` |

- **Cursor, Gemini CLI, and Codex read the canonical folder directly**, so a skill placed there works for them as is
- **Claude Code does not read the canonical folder**, so skillman puts a symbolic link to the canonical skill in `.claude/skills/`

## Using the app

### List (left)

- Switch between **Global** and **Project** at the top (for Project, pick the project first; see "Global and Project" above)
- The search box filters by name, description, and body (separate words with spaces to show only skills that contain all of them)
- Under each skill are the agents that can use it
- Markers:

| Marker | Meaning |
| --- | --- |
| Unmanaged | Not in the canonical folder; the skill exists only in an agent's folder (for example `~/.claude/skills/`) |
| Conflict | Both the canonical folder and an agent's folder have separate copies with the same name |
| Warning icon | There is a broken link |
| Update | "Check for updates" found a newer version at the source |

### Details (right)

- **Agent links**: the state of each agent, with a switch
  - Claude Code: the switch adds or removes the link. Removing only deletes the link; the canonical skill stays
  - Cursor, Gemini CLI, Codex: they read the canonical folder directly, so the switch is not used ("Reads canonical directly" is shown). You can only remove an old link left in their own folder
  - The switch never deletes a real folder
- **SKILL.md** tab: preview. "Show raw" at the top right switches to the raw text
- **Files** tab: files in the skill's folder. Click one to view it (files over 1 MB and binary files are not shown)
- **Delete**: shown only for skills installed with the `skills` CLI. Skills you placed by hand cannot be removed from this app

### Moving a hand-placed skill to the canonical folder

Open an "Unmanaged" skill and press **Move to canonical** on the row of the real folder. A confirmation shows what is moved where.

1. Copy it to the canonical folder and check that the contents match
2. Back up the original folder to `~/.agents/.skillman-backup/<timestamp>/` (it is not deleted)
3. If it came from Claude Code's folder, put a link to the canonical copy at the original location

If anything fails along the way, everything is put back as it was. Once a skill is in the canonical folder, Cursor, Gemini CLI, and Codex can see it too.

**To undo** (for example, after moving `my-skill` from Global Claude Code):

```bash
rm ~/.claude/skills/my-skill                       # remove the link (it is not the real folder, so rm is fine)
mv ~/.agents/.skillman-backup/<timestamp>/global-claude/my-skill ~/.claude/skills/
rm -r ~/.agents/skills/my-skill                    # remove the canonical copy
```

Backups are never deleted automatically. When you no longer need them, delete `~/.agents/.skillman-backup/` by hand.

### Adding skills

Press **Add** at the top right.

- **Repository**: `owner/repo`, `owner/repo@v1.2.3`, `https://github.com/owner/repo` (a path inside it such as `/tree/main/skills/xxx` also works), or `git@github.com:owner/repo.git`
- **Install to**: Global or Project
- **Agents to link**: whether to link to Claude Code (the other agents read the canonical folder directly)
- **Skill names**: leave empty for every skill in the repository. Separate several names with commas; wildcards such as `core-*` work too

The log streams at the bottom while it runs. When it finishes, the list reloads.

### Updating

- **Check for updates**: runs `skills check` and marks skills that have an update
- **Update all (n)**: shown only when there are updates. Runs `skills update` for the scope of the current tab

Only skills installed with the `skills` CLI are checked and updated.

## Rules

Switch with **Skills / Rules** above the list on the left.

### Where rules live and how they are exported

The canonical rules live in `~/.agents/rules/<name>.md` (`<project>/.agents/rules/` for Project). One rule per file, with the same frontmatter as Claude Code.

```markdown
---
description: How to write TypeScript   # optional
paths:                                 # omit to always apply
  - "src/**/*.ts"
alwaysApply: false                     # for Cursor; optional (true when there are no paths)
---

# Body
```

| Agent | Exported to | How |
| --- | --- | --- |
| Claude Code | `.claude/rules/<name>.md` | A symbolic link to the canonical rule |
| Cursor | `<project>/.cursor/rules/<name>.mdc` | Generated from the canonical rule (`paths` → `globs`). **Project only** (Cursor keeps global rules in its settings, not in files) |
| Gemini CLI | `~/.gemini/GEMINI.md`, `<project>/GEMINI.md` | Written into skillman's block inside the file |
| Codex | `~/.codex/AGENTS.md`, `<project>/AGENTS.md` | Same as above |

- In `GEMINI.md` and `AGENTS.md`, only the part from `<!-- skillman:rules:begin -->` to `<!-- skillman:rules:end -->` is rewritten. Anything you wrote outside it is left alone. The file is created if missing, and a file that contains only the block is deleted when you remove every rule from it
- A rule with `paths` is written to `GEMINI.md` and `AGENTS.md` with a sentence saying which files it applies to (these two files have no way to target specific files)
- By default Codex reads only the first 32 KiB of `AGENTS.md`. The details pane warns you when the file is larger
- Cursor also reads the project's `AGENTS.md`, so exporting a Project rule to both Cursor and Codex makes Cursor read it twice (the details pane warns you)

### Usage

- In **Exports to agents** in the details pane, use the switches to export to or remove from each agent. Only what skillman created (links, `.mdc` files, the block) is removed; files you placed by hand are never touched
- When you edit a canonical rule, Claude Code picks it up through the link, while Cursor, Gemini CLI, and Codex show "Outdated export". **Update exports (n)** in the header regenerates them. The previous contents are backed up to `~/.agents/.skillman-backup/<timestamp>/rules/` first
- Claude Code rules (`.claude/rules/*.md`) and Cursor rules (`.cursor/rules/*.mdc`) placed by hand show as "Unmanaged". **Move to canonical** moves them to the canonical folder and backs up the original file. The original location then gets a link to the canonical rule (Claude Code) or an `.mdc` regenerated from it (Cursor)
- Content you wrote by hand in `GEMINI.md` or `AGENTS.md` is not listed as rules. Rules in subfolders (such as `.claude/rules/frontend/*.md`) are not listed for now either
- Rules cannot be created, deleted, or edited in this app. Create and edit the files directly in the canonical folder

## Troubleshooting

| Symptom | What to do |
| --- | --- |
| "Invalid token" | Restarting the server changes the token. Reopen the app from the new URL printed at startup |
| "The UI files (dist/web) are missing" | Run `npm run build` |
| "Another operation is running" | Add, update, and delete run one at a time. Wait for the current one to finish |
| Port 3456 is in use | The next free port is used automatically. Use `--port` to pick one |
| Adding fails (private repository) | Check that `git clone` works in your terminal (the CLI tries git credentials, then `gh`, then SSH) |

### New versions of the skills CLI

skillman pins the version of the bundled `skills` CLI. If you installed skillman from npm, it moves to a newer `skills` CLI with new skillman releases. When running from source, at startup (and once a day while it keeps running) it asks the npm registry for the latest version and tells you in the terminal when a newer one is out (at most one request a day; set `SKILLMAN_NO_UPDATE_CHECK=1` to turn this off). When you see the notice, run this in the skillman folder:

```bash
npm run skills:upgrade
```

It installs the new version and runs a contract test against the real CLI, plus all tests and the build. If everything passes, you are on the new version; if anything fails, the previous version is restored. How to fix failures is described in [.claude/skills/upgrade-skills-cli/SKILL.md](.claude/skills/upgrade-skills-cli/SKILL.md) (in Japanese).

The `skills` CLI sends anonymous usage statistics. To turn this off, start with `DISABLE_TELEMETRY=1 skillman`.

## Development

```bash
npm run dev        # starts the API server (127.0.0.1:3456) and Vite (127.0.0.1:5173)
                   # → open http://127.0.0.1:5173/?token=dev
npm run lint
npm run typecheck
npm test
npm run test:contract   # only the contract test that runs the real skills CLI
npm run build
```

To try it without touching your real home directory, start it with a fake HOME:

```bash
HOME=/tmp/fakehome node dist/cli.js --cwd /tmp/fakeproj
```

UI and message text is not written directly in the code. It goes in `src/shared/i18n/ja.ts` (which defines each key and its parameters) and `src/shared/i18n/en.ts`. The type check catches a key that exists in only one of them.

The UI is built with shadcn/ui and Tailwind CSS. Add components with `npx shadcn@latest add <name>`. The rules for colors and components are in [.claude/rules/ui.md](.claude/rules/ui.md), and the design conventions and folder layout are in [CLAUDE.md](CLAUDE.md) (both in Japanese).

## License

[MIT](LICENSE)
