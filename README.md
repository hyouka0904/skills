# skills

My Claude Code skill library. `main` is the source of truth.

| Skill | Purpose |
|---|---|
| [motionkit](skills/motionkit/SKILL.md) | Make 2D and 3D motion graphics for videos from a small JSON file |
| [onboard](skills/onboard/SKILL.md) | Write standard agent rules into a project and build its `docs/` |
| [skillsync](skills/skillsync/SKILL.md) | Sync this library to a machine or cloud session |
| [videoparse](skills/videoparse/SKILL.md) | Turn videos into scripts, shot sheets and key frames an agent can read |

## First-time setup

Needs Git and Python 3. Use `python` instead of `python3` on Windows.

```bash
git clone https://github.com/hyouka0904/skills.git
```

```bash
python3 skills/skills/skillsync/scripts/sync.py sync
```

```bash
python3 ~/.claude/skills/skillsync/scripts/sync.py install-hook
```

The last command syncs at every session start, so whatever is on `main` gets installed and run automatically.

## Cloud environments

Put this in the environment's setup script:

```bash
d="$(mktemp -d)"
if git clone -q https://github.com/hyouka0904/skills.git "$d" && python3 "$d/skills/skillsync/scripts/sync.py" sync; then
  python3 "$HOME/.claude/skills/skillsync/scripts/sync.py" install-hook || echo "skillsync: hook not installed"
else
  echo "skillsync: sync failed, continuing without it"
fi
rm -rf "$d"
```
