---
name: repo-setup
description: Checklist for bootstrapping a new repository and configuring GitHub Actions CI workflows (tracked Git pre-push hooks, multi-stage CI, Docker smoke tests, editor config, AGENTS.md layout, oxlint, and dependency-cruiser). Use when initializing a new project, setting up its tooling and guardrails, or creating and refactoring GitHub Actions CI workflows.
---

# New repository setup checklist

Apply these conventions when bootstrapping a new repository.

## Git hooks and editor defaults

- Prefer a fast, Docker-free tracked Git `pre-push` hook in `.githooks/pre-push` running a single `verify` script over slow `pre-commit` hooks or per-edit agent hooks.
- Wire the hook path in `package.json` with `"prepare": "git config core.hooksPath .githooks || true"`.
- Add `.editorconfig`.

## Agent steering files

- Add a one-line `CLAUDE.md` containing `@AGENTS.md`.
- Include a `Repository layout` section in `AGENTS.md` listing `GLOSSARY.md`, `docs/`, and key directories.

## TypeScript and JavaScript projects

- Pin `engines.node` in `package.json` to match CI and Docker.
- Include `typecheck`, `oxlint --deny-warnings`, `dependency-cruiser` (`check:deps` to block circular dependencies and cross-boundary imports), and unit tests in `verify`.
- Keep `verify` for the local `pre-push` hook, and split CI into parallel stages as described below.
- After writing `.oxlintrc.json`, run `./node_modules/.bin/oxlint --print-config` to confirm every intended plugin and rule is active, because older `oxlint` versions can silently ignore unknown plugin names.
- In monorepos where downstream packages import compiled `dist/` types, make root `typecheck` build shared internal packages first so `pre-push`, CI, and post-merge checks never read stale `dist/` output.

## GitHub Actions CI

- Split CI into two stages instead of one monolithic `verify` job. Run fast checks in parallel first (`quality` for `typecheck`, `lint`, and `check:deps` as separate steps, `test` for unit and integration tests, and `build` uploading `dist/` with short retention). Gate heavy jobs (`e2e` and `docker`) on Stage 1 via `needs`.
- Add `workflow_dispatch:` to the main CI workflow for manual runs on `main` instead of creating a duplicate workflow file.
- Set least-privilege `permissions: { contents: read }`, explicit `timeout-minutes` on every job, and `concurrency` that cancels stale PR runs without cancelling `main` (`cancel-in-progress: ${{ github.ref != 'refs/heads/main' }}`).
- Before pinning `uses:` tags, verify each action's latest major release and `action.yml` runtime (`runs.using`) so workflows do not trigger deprecated Node runtime warnings from stale tags.
- In Playwright E2E jobs, download the `dist/` artifact from `build`, cache `~/.cache/ms-playwright` keyed on the installed version in `node_modules/@playwright/test/package.json`, install OS dependencies only on a cache hit (`install-deps`), and upload `test-results/` on failure.
- In Docker jobs, use Buildx with GitHub Actions layer caching (`cache-from: type=gha`, `cache-to: type=gha,mode=max`).
- In Docker container HTTP smoke tests, use `curl --fail --silent --show-error --retry-all-errors` (with `--retry` and `--retry-delay`) instead of `--retry-connrefused`, because `docker-proxy` accepts TCP before the app binds and resets the connection with exit code 56.
- Write `curl` output to a temp file (`-o /tmp/...`) before `grep -q` so `bash -eo pipefail` does not fail with `SIGPIPE` (`curl` exit 23), and clean up the container in an `EXIT` trap with `docker rm -f <name>` instead of `docker stop <name>` to avoid 10-second shutdown waits.

## Docker and static hosting

- In `Dockerfile`, run `npm ci --ignore-scripts` so the `prepare` Git hook script does not run inside Alpine images without `git`, and omit test config files (such as `vitest.config.ts` and `playwright.config.ts`) from `COPY` so test edits do not invalidate build layers.
- In `.dockerignore`, exclude `.worktrees`, `e2e`, `test-results`, and `playwright-report` so worktrees and test artifacts stay out of the Docker build context.
- When serving a built single-page app with Nginx, enable `gzip` for static text, CSS, JavaScript, JSON, and SVG assets (leave `text/html` out of `gzip_types` because Nginx compresses it by default).
