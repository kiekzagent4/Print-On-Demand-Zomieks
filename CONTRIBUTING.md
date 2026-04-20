# Contributing to ZomieksPOD

Thanks for your interest! This guide covers the minimum you need to open a productive PR.

## Getting set up

Follow the Quick start in the [`README`](README.md). Once `npm run dev:api` + `npm run dev:web` work and you can log in as the demo seller, you're ready.

## Branch strategy

- `main` is always deployable. PRs merge there after CI passes.
- Create feature branches from `main` with a short, descriptive slug:
  - `fix/checkout-cart-totals`
  - `feat/partner-shipping-webhook`
  - `chore/bump-vitest`
- Squash-merge PRs unless the author has a strong reason to keep individual commits.

## Before you open a PR

Run these locally — CI will run them too, but failing PRs are noisy for everyone:

```bash
npm run typecheck      # must pass across api/web/design-tool
npm run test           # must pass (Vitest, 3 workspaces)
```

For UI-level changes, prefer adding a Playwright test under `e2e/tests/`; for pure API changes, a Vitest unit test under `apps/api/src/__tests__/`.

## Code style

- **TypeScript strict** is on everywhere. No `any` in new code unless you leave a `// intentional: <why>` comment.
- **No new external dependencies without a note in the PR description.** The project is deliberately light on deps (the design tool has zero external canvas libraries — keep it that way).
- **Comments:** favour "why" over "what". Line-level comments should explain non-obvious tradeoffs, not restate the code.
- **File size:** if a file crosses ~800 lines, consider splitting it.
- **Money is integer cents end-to-end.** Conversions only at boundaries (`src/money.ts` on the API side, `lib/money.ts` on the web side). Never do arithmetic in rand floats.

## Commits

- Present-tense imperative subject: "Add X", "Fix Y" — not "Added X".
- Under 70 chars on the subject line.
- Body (optional): what changed and **why**, wrapped at 72 chars.

## Security issues

**Don't** open a public issue for security problems. See [`SECURITY.md`](SECURITY.md) for private reporting.

## What makes a good first PR

- Fix a typo in docs.
- Add a missing Vitest case for an uncovered branch.
- Tighten a TypeScript type currently stuck on `unknown` / `any`.
- Port a `console.log` to `src/logger.ts`.
- Look for issues tagged [`good first issue`](https://github.com/YOUR-USERNAME/ZomieksPOD/labels/good%20first%20issue).

## What's out of scope

- Removing the AGPL license or relicensing the project.
- Adding paid third-party services as hard dependencies (everything must have a graceful-disable path).
- Breaking changes to the D1 schema without an accompanying incremental migration file under `apps/api/migrations/`.

## License

By contributing, you agree that your contributions are licensed under the AGPL-3.0, the same license as the rest of the project.
