---
name: git-and-release-workflow
description: "User's git/release agreements for Dcode — commit in parts on dev, push only when asked, user picks versions"
metadata:
  node_type: memory
  type: feedback
  originSessionId: 8ea51d4c-aca8-475a-be52-47f40c3dac22
  modified: 2026-12-02T12:00:00.000Z
---

Commit work in logical parts on the `dev` branch; never push (branch or tags) unless the user explicitly asks; the user decides version numbers (asked for 0.2.1, 0.3.0, 0.3.1, 0.5.0, 0.6.0; on 2026-11-19 they chose 1.0.0 directly, no RC). A fix after a release that was never pushed went into the same version: packages rebuilt and the local tag moved with `git tag -f` (never move a tag that was pushed). A release also gets `make bundle` (one offline tar) on Linux after `make packages`.

**Why:** user repeatedly asked "commit part by part" and issued separate "push it" requests; they also asked for an honest readiness assessment before 1.0.
Commit trailer: the repo CLAUDE.md form `Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>` wins over harness defaults.

**How to apply:** follow the release checklist in the repo's CLAUDE.md; see [[dcode-project-goals]] and [[dcode-ui-preferences]].
