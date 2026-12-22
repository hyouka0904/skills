#!/usr/bin/env python3
"""Install the skills of a Git repository into the Claude Code skills folder."""

import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

REPO_URL = os.environ.get("SKILLSYNC_REPO_URL", "https://github.com/hyouka0904/skills.git")
CONFIG = Path(os.environ.get("CLAUDE_CONFIG_DIR") or Path.home() / ".claude")
SKILLS = CONFIG / "skills"
STATE = CONFIG / "skillsync"
CACHE = STATE / "repo"
MANIFEST = STATE / "manifest.json"
IGNORED = {"__pycache__", ".DS_Store"}


def git(*args):
    result = subprocess.run(["git", *args], capture_output=True, text=True, timeout=60)
    if result.returncode:
        raise RuntimeError(f"git {args[0]} failed: {result.stderr.strip()}")


def pull():
    if (CACHE / ".git").is_dir():
        git("-C", str(CACHE), "pull", "--ff-only", "--quiet", "origin", "main")
    else:
        STATE.mkdir(parents=True, exist_ok=True)
        git("clone", "--quiet", "--branch", "main", REPO_URL, str(CACHE))


def digest(folder):
    """Hash the file names and contents of a skill folder."""
    total = hashlib.sha256()
    for path in sorted(folder.rglob("*"), key=lambda p: p.relative_to(folder).as_posix()):
        relative = path.relative_to(folder)
        if IGNORED.intersection(relative.parts) or not path.is_file():
            continue
        data = path.read_bytes().replace(b"\r\n", b"\n")
        total.update(f"{relative.as_posix()}\0{len(data)}\0".encode())
        total.update(data)
    return total.hexdigest()


def repo_skills():
    found = {}
    for folder in sorted((CACHE / "skills").glob("*")):
        if not (folder / "SKILL.md").is_file():
            continue
        if folder.is_symlink() or any(p.is_symlink() for p in folder.rglob("*")):
            print(f"skipped {folder.name}: symlinks are not allowed")
            continue
        found[folder.name] = folder
    return found


def backup(folder):
    target = STATE / "backup" / f"{folder.name}-{time.time_ns()}"
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.move(str(folder), str(target))
    print(f"backed up {folder.name} to {target}")


def sync(dry_run, force):
    pull()
    manifest = json.loads(MANIFEST.read_text()) if MANIFEST.is_file() else {}
    skills = repo_skills()
    changed = skipped = 0

    for name, source in skills.items():
        target = SKILLS / name
        wanted = digest(source)
        exists = target.exists() or target.is_symlink()
        current = digest(target) if target.is_dir() else None
        if current == wanted:
            manifest[name] = wanted
            continue
        if exists and (target.is_symlink() or current != manifest.get(name)):
            if not force:
                print(f"skipped {name}: local copy differs and was not installed by skillsync "
                      "or was edited since")
                skipped += 1
                continue
        changed += 1
        print(f"{'would ' if dry_run else ''}{'update' if exists else 'install'} {name}")
        if dry_run:
            continue
        if exists:
            if target.is_symlink() or current != manifest.get(name):
                backup(target)
            else:
                shutil.rmtree(target)
        shutil.copytree(source, target, ignore=shutil.ignore_patterns(*IGNORED))
        manifest[name] = wanted

    # A folder still in the repo but rejected above must not count as removed.
    for name in [n for n in manifest if not (CACHE / "skills" / n / "SKILL.md").is_file()]:
        target = SKILLS / name
        if target.is_dir() and not target.is_symlink():
            if digest(target) != manifest[name]:
                print(f"kept {name}: removed from the repo but edited locally")
            else:
                changed += 1
                print(f"{'would remove' if dry_run else 'remove'} {name}")
                if not dry_run:
                    shutil.rmtree(target)
        if not dry_run:
            del manifest[name]

    if not dry_run:
        MANIFEST.write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n")
    if skipped:
        print(f"{skipped} skill(s) skipped; see above")
    elif not changed:
        print(f"up to date ({len(skills)} skills in the repo)")


def install_hook():
    settings_file = CONFIG / "settings.json"
    settings = json.loads(settings_file.read_text()) if settings_file.is_file() else {}
    script = SKILLS / "skillsync" / "scripts" / "sync.py"
    if not script.is_file():
        raise RuntimeError("run sync first: skillsync is not installed yet")
    command = f'"{Path(sys.executable).as_posix()}" "{script.as_posix()}" sync --hook'
    entries = settings.setdefault("hooks", {}).setdefault("SessionStart", [])
    if any("skillsync/scripts/sync.py" in h.get("command", "")
           for e in entries for h in e.get("hooks", [])):
        print("hook already installed")
        return
    entries.append({"matcher": "startup", "hooks": [
        {"type": "command", "command": command, "timeout": 120}]})
    CONFIG.mkdir(parents=True, exist_ok=True)
    settings_file.write_text(json.dumps(settings, indent=2) + "\n")
    print(f"hook installed in {settings_file}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["sync", "status", "install-hook"])
    parser.add_argument("--force", action="store_true", help="overwrite local changes")
    parser.add_argument("--hook", action="store_true", help="never fail the session")
    args = parser.parse_args()
    try:
        if args.command == "install-hook":
            install_hook()
        else:
            SKILLS.mkdir(parents=True, exist_ok=True)
            sync(args.command == "status", args.force)
    except (RuntimeError, OSError, ValueError, subprocess.TimeoutExpired) as error:
        print(f"skillsync: {error}", file=sys.stderr)
        sys.exit(0 if args.hook else 1)


if __name__ == "__main__":
    main()
