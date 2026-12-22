"""fetch.py --root DIR URL... : download videos with their subtitles and description into DIR/videos/<id>/."""
import argparse, os, subprocess, sys
from pathlib import Path

ap = argparse.ArgumentParser()
ap.add_argument("--root", required=True, type=Path)
ap.add_argument("urls", nargs="+", help="video, playlist or channel URLs")
a = ap.parse_args()

# deno, which yt-dlp needs for YouTube, is installed next to this Python
env = {**os.environ, "PYTHONUTF8": "1", "PATH": str(Path(sys.executable).parent) + os.pathsep + os.environ["PATH"]}
sys.exit(subprocess.run([
    sys.executable, "-m", "yt_dlp", "--no-progress", "--ignore-errors", "--no-overwrites",
    "--sleep-interval", "5", "--max-sleep-interval", "12",
    "-f", "bv*[height<=1080]+ba/b[height<=1080]", "-S", "res:1080,vcodec:h264,acodec:m4a", "--merge-output-format", "mp4",
    "--write-description", "--write-info-json", "--no-write-playlist-metafiles", "--write-subs", "--sub-langs", "all,-live_chat",
    "-o", str(a.root / "videos/%(id)s/%(id)s.%(ext)s"), "--", *a.urls], env=env).returncode)
