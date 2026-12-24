#!/usr/bin/env python3
"""Download or update the private video-making notes and print their README."""

import os
import subprocess
import sys
from pathlib import Path

URL = os.environ.get("VIDEOMAKER_REPO_URL", "https://github.com/hyouka0904/videomaker.git")
FOLDER = Path(os.environ.get("VIDEOMAKER_DIR") or Path.home() / ".claude" / "videomaker")


def git(*args):
    """Run git without ever asking for a password; return its error text."""
    env = {**os.environ, "GIT_TERMINAL_PROMPT": "0", "GCM_INTERACTIVE": "never"}
    try:
        result = subprocess.run(["git", *args], capture_output=True, text=True,
                                encoding="utf-8", errors="replace", timeout=90, env=env)
    except (OSError, subprocess.TimeoutExpired) as error:
        return str(error)
    return (result.stderr.strip() or "git failed") if result.returncode else ""


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    readme = FOLDER / "README.md"
    if readme.is_file():
        error = git("-C", str(FOLDER), "pull", "--ff-only", "--quiet")
    else:
        error = git("clone", "--quiet", URL, str(FOLDER))
    if not readme.is_file():
        print(f"NO NOTES: cannot get {URL}\n{error}")
        sys.exit(1)
    if error:
        print(f"NOT UPDATED, using the copy on this computer: {error}")
    print(f"NOTES {FOLDER}\nPaths below are relative to that folder.\n")
    print(readme.read_text(encoding="utf-8"))


if __name__ == "__main__":
    main()
