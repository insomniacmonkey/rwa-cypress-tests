#!/usr/bin/env python3
"""Append a prompt to the human-friendly Prompt Log.

Two ways to run it:
  1. As a Claude Code UserPromptSubmit hook: the hook payload (JSON with a
     "prompt" field) arrives on stdin. This runs automatically on every prompt.
  2. By hand:  python3 log_prompt.py "the prompt text"

Entries go to  <project>/Prompt Log/<YYYY-MM-DD> (<Weekday>).md, one file per
day, with times in US Central Time (shows CST or CDT depending on the season).
The script never prints to stdout, so it adds nothing to Claude's context, and
it never blocks a prompt: any error is swallowed and it exits 0.
"""
import fcntl
import json
import os
import re
import sys
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

CENTRAL = ZoneInfo("America/Chicago")
LOG_DIR_NAME = "Prompt Log"


def project_dir() -> Path:
    env = os.environ.get("CLAUDE_PROJECT_DIR")
    if env:
        return Path(env)
    # .claude/skills/prompt-log/log_prompt.py -> project root is 3 levels up
    return Path(__file__).resolve().parents[3]


def read_prompt() -> str:
    if len(sys.argv) > 1:
        return " ".join(sys.argv[1:])
    raw = sys.stdin.read()
    try:
        return json.loads(raw).get("prompt", "")
    except (json.JSONDecodeError, AttributeError):
        return raw


def format_entry(number: int, now: datetime, prompt: str) -> str:
    time_str = now.strftime("%I:%M %p").lstrip("0")
    zone = now.strftime("%Z")  # CST or CDT
    quoted = "\n".join(f"> {line}" if line.strip() else ">" for line in prompt.strip().splitlines())
    return f"\n## Prompt #{number} · {time_str} {zone}\n\n{quoted}\n\n---\n"


def day_header(now: datetime) -> str:
    pretty = now.strftime("%A, %B %d, %Y").replace(" 0", " ")
    return (
        f"# Prompt Log: {pretty}\n\n"
        "Every prompt sent to Claude today, oldest first. "
        "Times are US Central Time.\n\n---\n"
    )


def main() -> None:
    prompt = read_prompt()
    if not prompt.strip():
        return

    now = datetime.now(CENTRAL)
    log_dir = project_dir() / LOG_DIR_NAME
    log_dir.mkdir(parents=True, exist_ok=True)
    day_file = log_dir / f"{now:%Y-%m-%d} ({now:%A}).md"

    with open(day_file, "a+", encoding="utf-8") as f:
        fcntl.flock(f, fcntl.LOCK_EX)  # safe if two sessions log at once
        f.seek(0)
        existing = f.read()
        if not existing:
            f.write(day_header(now))
        number = len(re.findall(r"^## Prompt #", existing, flags=re.M)) + 1
        f.write(format_entry(number, now, prompt))
        fcntl.flock(f, fcntl.LOCK_UN)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:  # never block the user's prompt
        print(f"prompt-log: {exc}", file=sys.stderr)
    sys.exit(0)
