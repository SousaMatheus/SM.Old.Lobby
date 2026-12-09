# CLAUDE.md

Read [`AGENTS.md`](AGENTS.md) and [`docs/VISION.md`](docs/VISION.md) before making changes to this repository.

## Quick Rules

- **Zero Paid Dependencies**: Every package, asset, and runtime service must be 100% free and open-source (MIT-compatible).
- **Shared Contracts First**: Check `src/types/contracts.ts` before adding or modifying data structures across `engine`, `character`, `world`, `ui`, `audio`, `persistence`, or `network`.
- **Verify Before Finishing**: Always run `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`.
- **No Unsolicited GitHub Ruleset Changes**: Never call GitHub Rulesets APIs or alter repository protection rules automatically.
