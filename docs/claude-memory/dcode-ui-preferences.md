---
name: dcode-ui-preferences
description: "User's taste for Dcode's CLI and web UI — CC-like layout with own identity, white text/blue structure, one artifact per chat, quiet output"
metadata:
  node_type: memory
  type: feedback
  originSessionId: 8ea51d4c-aca8-475a-be52-47f40c3dac22
  modified: 2026-12-02T12:00:00.000Z
---

CLI: Claude Code-like layout (input pinned at bottom between rules, status line) but with Dcode's own identity; white text, blue only on structure; quiet output (one line per artifact save, no raw JSON); show helpers/background jobs live; end every task with a report. Web: ChatGPT-like, white+blue, light/dark, humanized. Artifacts: one per chat, updated in place. Since 2026-11-19 both web UIs (Dcode and the Manager) share one scale in `theme.SCALE` (type, radius, spacing): new CSS uses those tokens, never ad-hoc pixel sizes or colors. Finished tool steps must keep their output visible (2026-11-19 bug report: the web UI collapsed finished commands to bare titles): steps stay open, commands show the first lines with "+N more lines", the approval decision shows inside the step, not as a separate card.

**Why:** user explicitly asked for each (said "too like claude code", "blue is too much", "i just want one artifact", "after the command is finnish its full collapsed").
**How to apply:** verify visuals on rendered screens (docs/dev/screen.py --html, headless Chrome) before claiming done. Related: [[git-and-release-workflow]].
