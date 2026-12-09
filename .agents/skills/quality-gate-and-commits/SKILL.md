---
name: quality-gate-and-commits
description: Local and remote quality gate workflow, Conventional Commits, and PR hygiene for SM.Old.Lobby.
---

# Quality Gate & Commits Skill

## Pre-PR Verification Checklist

Run all checks in order before opening or updating a pull request:

1. `npm run format:check`
2. `npm run lint`
3. `npm run typecheck`
4. `npm test`
5. `npm run build`

## Commit Conventions

- Follow Conventional Commits (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`).
- Keep commits focused and atomic.
- Include `Co-authored-by` trailers when AI agents contribute to a commit.
- Never commit generated artifacts (`dist/`, `coverage/`, `server/data/*.json`) or secrets.
