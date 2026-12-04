---
date: 2026-12-04T10:55:00+01:00
researcher: Claude (Opus 5.5) for Pawel Borys
git_commit: 69c42cf468fa9b8379f8b68cf74b09eb79a3d3e4
branch: feat/testing-runner-bootstrap
repository: lokalsi
topic: "Test runner bootstrap — Vitest for Astro 7 + Cloudflare Workers, npm test in CI, one seed test"
tags: [research, testing, vitest, ci, astro, cloudflare]
status: complete
last_updated: 2026-12-04
last_updated_by: Claude (Opus 5.5)
---

# Research: Test runner bootstrap

**Date**: 2026-12-04T10:55:00+01:00
**Researcher**: Claude (Opus 5.5) for Pawel Borys
**Git Commit**: 69c42cf468fa9b8379f8b68cf74b09eb79a3d3e4
**Branch**: feat/testing-runner-bootstrap
**Repository**: lokalsi

## Research Question

Rollout Phase 1 of `context/foundation/test-plan.md` (§3 row 1): how to put Vitest in
place for this Astro 7 + Cloudflare Workers app so S-03 can be built test-first; how to
add `npm test` and run it in CI next to lint / `astro check`; which existing pure code
makes a good seed test whose expected values come from an independent source; and what
test-plan §6.1 should record (location, naming, run command).

## Summary

- **No test runner is installed today.** `package.json` has no `test` script and no
  `vitest` dependency (`package.json:5-17`, `:42-63`); `node_modules/vitest` is absent.
- **Installed toolchain**: astro 7.3.2, vite 8.3.0 (single deduped copy across astro,
  @astrojs/cloudflare, @astrojs/react, @tailwindcss/vite), @astrojs/cloudflare 14.3.1,
  @cloudflare/vite-plugin 1.54.8, typescript 6.0.3 (from `node_modules/*/package.json`
  and `npm ls vite`, 2026-12-04).
- **Vitest 5.1.2 is `latest` on npm** (2026-12-04) and accepts `vite ^6.4 || ^7 || ^8`,
  Node `^22.12.0 || ^24 || >=26` — compatible with vite 8.3.0 and `.nvmrc` 22.14.0.
- **`@cloudflare/vitest-pool-workers` (latest 0.23.0) peers on `vitest ^4.1.0`**, so it
  cannot be combined with Vitest 5 today. Running tests inside workerd would mean
  pinning Vitest 4.1.x (4.1.12 accepts vite 8).
- **Astro's `getViteConfig()` does not work for Vitest in this project.** Probe run
  (Vitest 5.1.2, 2026-12-04) failed at startup with
  `TypeError: Cannot read properties of undefined (reading 'addId')` from
  `vite-plugin-cloudflare:dev` / `configureServer`. Cause: `getViteConfig` runs the
  integration config hooks (`node_modules/astro/dist/config/index.js:27`), and the
  Cloudflare adapter injects `@cloudflare/vite-plugin`
  (`node_modules/@astrojs/cloudflare/dist/index.js:12`).
- **A plain `vitest.config.ts` with `resolve.tsconfigPaths: true` works** for pure
  modules: the probe imported `@/lib/auth-errors` through the tsconfig `@/*` alias
  (`tsconfig.json:8-10`) and passed 1/1. `resolve.tsconfigPaths` is a Vite 8 built-in
  option (`node_modules/vite/dist/node/index.d.ts:2718-2723`, default `false`); no
  `vite-tsconfig-paths` plugin is needed.
- **Modules that import `astro:env/server` cannot be loaded under the plain config**
  (probe: `Cannot find package 'astro:env/server'` from `src/lib/config-status.ts:1`).
  The same applies to `src/lib/supabase.ts` (per CLAUDE.md it reads `astro:env/server`).
  Code that S-03 wants to unit-test must therefore live in modules free of `astro:*`
  imports, or be passed its config as arguments.
- **Recommended seed target: `readCredentials` in `src/lib/auth-form.ts:10-25`.** It is
  pure (only `Request`/`FormData` web APIs), has a written contract in its doc comment
  (`src/lib/auth-form.ts:6-9`), and is used by both auth endpoints
  (`src/pages/api/auth/signin.ts:4`, `src/pages/api/auth/signup.ts:4`). Expected values
  can come from that contract and from the Fetch/FormData standard instead of the
  implementation. `polishAuthError` is a worse seed: its observable output is Polish
  wording, which test-plan §7 says tests must not assert.
- **CI**: add `npm test` to the `ci` job (`.github/workflows/ci.yml:10-25`) after
  `npx astro check` (`:22`) and before `npm run build` (`:23`). Unit tests need no
  secrets and no Supabase.

## Detailed Findings

### Current test surface

- `package.json:5-17` scripts: dev, dev:local, build, preview, astro, lint, lint:fix,
  format, smoke, smoke:local, rls-check. No `test`, no `check`.
- CI (`.github/workflows/ci.yml`) has two jobs. `ci` (`:10-25`): `npm ci`, `astro sync`,
  `npm run lint`, `npx astro check`, `npm run build` (with repo secrets). `smoke`
  (`:27-63`): local Supabase, production preview, `npm run smoke`, `npm run rls-check`.
- `.gitignore` already ignores `.astro/`, `dist/`, `.wrangler/`; nothing test-specific
  (no coverage dir) is needed unless coverage is added.

### Vitest version and runtime choice

| Option | Runtime for tests | Works with vite 8.3.0 | Notes |
|---|---|---|---|
| Vitest 5.1.2, plain config, Node env | Node (CI uses Node 22, `ci.yml:16`) | yes (peer `^8.0.0`) | Verified by probe for `@/` imports; current `latest` |
| Vitest 4.1.12 + `@cloudflare/vitest-pool-workers` 0.23.0 | workerd | yes (peer `^8.0.0`) | Only option for in-workerd tests today; not probed; one major behind |
| Any version + `getViteConfig()` | — | — | Fails at startup (Cloudflare Vite plugin under Vitest), see Summary |

The Phase 2 risks (#1 time conversion/formatting, #3 validation) are about pure logic
and DB round-trips (test-plan §2 Risk Response Guidance). None of them names a
workerd-specific API, so the Node runtime gives the needed signal at the lowest cost.
This is an inference from the test plan, not a verified absence of workerd-only code
in S-03 (S-03 is not built yet).

### Config shape that the probe verified

The probe used the equivalent of:

```ts
// vitest.config.ts (shape only)
import { defineConfig } from "vitest/config";
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: { include: ["src/**/*.test.ts"] },
});
```

The probe also had `globals: true`. For type-checked ESLint (`eslint.config.js:17-22`,
`projectService: true`) and `astro check`, explicit `import { describe, it, expect } from "vitest"`
avoids having to add `vitest/globals` to `tsconfig.json` types. The tsconfig includes
`**/*` (`tsconfig.json:3`), so test files and `vitest.config.ts` will be type-checked
and linted by the existing gates without config changes. Not verified by running lint.

### Seed test candidates

| Candidate | Pure? | Independent source for expected values | Verdict |
|---|---|---|---|
| `readCredentials` (`src/lib/auth-form.ts:10-25`) | yes (async, `Request.formData()`) | Doc contract `auth-form.ts:6-9` ("null when the body is not a form or when a field is missing, not a string, or empty"); Fetch standard (JSON body → `formData()` rejects; `File` entries are not strings) | **Recommended** |
| `polishAuthError` (`src/lib/auth-errors.ts:19-22`) | yes | Supabase error codes are external, but the output is Polish copy | Avoid as seed: test-plan §7 forbids asserting exact wording |
| `cn` (`src/lib/utils.ts:4-6`) | yes | tailwind-merge docs | Weak: it mainly tests a third-party library |
| `config-status` (`src/lib/config-status.ts`) | no — imports `astro:env/server` (`:1`) | — | Not loadable under plain config |

Contract cases for `readCredentials`, taken from the doc comment and web standards:
url-encoded body with an email padded by spaces → email trimmed, password unchanged;
`application/json` body → `null`; missing field → `null`; whitespace-only email → `null`;
empty password → `null`; password sent as a file/Blob → `null`. Note: the trimming
behaviour (`auth-form.ts:20,24`) is stated in the code, not in the doc comment. A
test asserting it pins existing behaviour, not an external requirement. This set was
designed but not run (a second probe was declined), so the plan must confirm it goes
green.

### Test-plan §6.1 content (to fill at the end of the phase)

Facts the plan can rely on: runner Vitest (version chosen in the plan), config at repo
root `vitest.config.ts`, alias via `resolve.tsconfigPaths`, run command `npm test`
(`vitest run`). Co-located `*.test.ts` next to the module vs a separate `tests/` dir
is a convention choice. Co-location matches the `src/lib/` layout (CLAUDE.md
"Services/helpers go in `src/lib/`"). No existing convention exists to follow.

## Code References

- `package.json:5-17` — scripts; no `test`
- `.github/workflows/ci.yml:10-25` — `ci` job where `npm test` belongs (after `:22` `npx astro check`)
- `tsconfig.json:3,8-10` — `**/*` include and `@/*` path alias
- `eslint.config.js:17-22` — type-checked lint with `projectService`
- `astro.config.mjs:24` — `adapter: cloudflare()`
- `node_modules/astro/dist/config/index.js:4-42` — `getViteConfig` runs integration hooks
- `node_modules/@astrojs/cloudflare/dist/index.js:12` — adapter imports `@cloudflare/vite-plugin`
- `node_modules/vite/dist/node/index.d.ts:2718-2723` — `resolve.tsconfigPaths` option
- `src/lib/auth-form.ts:6-25` — seed target and its contract
- `src/lib/auth-errors.ts:19-22` — Polish-wording mapper (not seed)
- `src/lib/config-status.ts:1` — `astro:env/server` import, not unit-loadable

## Architecture Insights

- Testable logic must stay out of modules that import `astro:*` virtual modules. For
  S-03 this means putting date/time conversion and zod schemas in plain `src/lib/*.ts`
  modules and passing env/config in as arguments. This is worth carrying into the S-03
  plan and possibly into `lessons.md`.
- Tests run in Node, the app runs in workerd. This difference is acceptable for pure
  logic. Runtime-specific behaviour stays covered by the existing smoke job against the
  production preview (`ci.yml:52-56`).

## Historical Context (from prior changes)

- `context/archive/2026-11-27-login-wall-polish/plan.md:39,235` — explicitly deferred a
  unit-test runner as out of proportion for that change; verification used the smoke
  script. This phase is that deferred step. (supported)
- `context/archive/2026-11-27-login-wall-polish/plan-brief.md:26` — same decision ("no new test runner"). (supported)
- `context/deployment/deploy-plan.md:68` — local `npm run lint` showed CRLF-only errors
  on Windows (`core.autocrlf=true`) while Linux CI lint passed. This matters for local
  verification of new test files on this machine.
- `context/foundation/lessons.md` — not present.

## Related Research

Not applicable — no prior `research.md` on testing in `context/changes/` or `context/archive/`.

## Open Questions

1. **Vitest 5 (Node) vs Vitest 4 + pool-workers (workerd)** — recommendation: Vitest 5
   in Node, because Phase 2 risks are pure-logic/DB and pool-workers does not support v5
   yet. Revisit if S-03 needs workerd-only APIs in tests.
2. **Test file location** — co-located `src/**/*.test.ts` (recommended) vs `tests/`.
3. **Seed test not yet run green** — the `readCredentials` cases above were designed but
   not executed. The plan's first verification step should run them.
4. **Local Node version** — the probe ran on local Node v24.20.0, while `.nvmrc` says
   22.14.0 and CI uses 22. Both are inside Vitest 5's engines range. Node 22 was not
   run locally.
