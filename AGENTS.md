<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Commits and pushes

Follow [CONTRIBUTING.md](CONTRIBUTING.md) for every commit, branch and push. In short: never commit a secret; work on a branch and never rewrite `main`; run typecheck, lint and tests before anything reaches `main`; commit as the repository owner, or Vercel blocks the deploy; confirm the deploy after pushing `main`; delete a branch once it is merged. Git hooks check each commit for secrets and run the checks before each push; do not skip them with `--no-verify`.
