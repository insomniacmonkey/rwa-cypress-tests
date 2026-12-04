---
name: prompt-log
description: Keeps a human-friendly, timestamped (US Central Time) log of every prompt the user sends, in the "Prompt Log" folder at the project root. Use when the user asks to see, search, summarize or fix their prompt history, or to log a prompt by hand.
---

# Prompt Log

Every prompt the user sends is recorded automatically in `Prompt Log/` at the
project root, one Markdown file per day, for example
`Prompt Log/2026-12-04 (Friday).md`.

## How it runs automatically

A `UserPromptSubmit` hook in `.claude/settings.json` runs
`.claude/skills/prompt-log/log_prompt.py` each time a prompt is submitted. The
script reads the prompt from the hook payload, stamps it with the current
Central Time (CST in winter, CDT in summer) and appends it to today's file.
It prints nothing and never blocks a prompt, even if something goes wrong.

## What an entry looks like

```markdown
## Prompt #3 · 2:47 PM CST

> The prompt text, exactly as typed.

---
```

Entries are numbered from 1 each day, oldest first.

## When the user asks about their prompts

- "What did I ask today / on Tuesday?" → read the matching day file and summarize.
- "Find when I asked about X" → search `Prompt Log/` for X and give the date and time.
- "Log this prompt" (e.g. if the hook was off) → run:
  `python3 .claude/skills/prompt-log/log_prompt.py "<prompt text>"`

Do not edit or delete past entries unless the user asks.
