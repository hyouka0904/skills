---
name: "skillsync"
description: "Sync my skill library from the hyouka0904/skills GitHub repository into this machine or cloud session, or publish a local skill change back to it. Use when asked to sync, update, install or pull my skills, to check which skills are out of date, or to add or publish a skill to the skills repo."
---

# Sync the skill library

The repository `https://github.com/hyouka0904/skills` (branch `main`, one folder per skill under `skills/`) is the source of truth. The script installs those folders into `~/.claude/skills/` (or `$CLAUDE_CONFIG_DIR/skills/`).

## Commands

Run `scripts/sync.py` from this skill's folder with Python 3 (`python` on Windows):

| Command | Effect |
|---|---|
| `python3 scripts/sync.py sync` | Pull the repo and install, update or remove skills |
| `python3 scripts/sync.py status` | Pull the repo and show what `sync` would do |
| `python3 scripts/sync.py sync --force` | Also overwrite local changes and same-named folders (old copies are backed up) |
| `python3 scripts/sync.py install-hook` | Run `sync` automatically at every Claude Code session start |

Report the script's output. A skipped skill means a local change or a same-named folder that the script did not install: show the difference and ask before using `--force`.

Newly installed skills may only appear in the next session.

## Publishing a change

To add or change a skill so every machine gets it:

1. Clone the repo into a working folder. Do not edit `~/.claude/skillsync/repo`; the script manages it.
2. Copy the skill folder to `skills/<name>/` (it needs a `SKILL.md`; names use no `-`).
3. The repo is public: check the files for secrets and personal information.
4. Commit using Conventional Commits. Push to a working branch, or to `main` only with explicit permission.
5. After it reaches `main`, run `sync`.

If a push succeeds for a skill that was edited in place under `~/.claude/skills/`, `sync` sees the two copies match and resumes managing it.
