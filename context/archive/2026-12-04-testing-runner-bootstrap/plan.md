# Test Runner Bootstrap Implementation Plan

## Overview

Put Vitest in place so S-03 (`post-event-on-map`) can be built test-first with `/10x-tdd`.
This is rollout Phase 1 of `context/foundation/test-plan.md`: install the runner, add
`npm test`, run it as a required CI step, ship one seed unit test on existing pure code
whose expected values come from an independent source, and fill in test-plan §6.1. It
enables risks #1 and #3 but does not close either of them.

## Current State Analysis

- There is no test runner. `package.json:5-17` has no `test` script, and `vitest` is not installed.
- CI `ci` job (`.github/workflows/ci.yml:10-25`) runs `npm ci`, `astro sync`, lint,
  `astro check`, and build. The `smoke` job covers the auth flow and RLS against a local Supabase.
- Toolchain: astro 7.3.2, vite 8.3.0 (single copy), @astrojs/cloudflare 14.3.1,
  typescript 6.0.3. Vitest 5.1.2 supports vite `^8.0.0` and Node `^22.12.0`.
- Probe from research (Vitest 5.1.2, 2026-12-04):
  - A plain config with `resolve.tsconfigPaths: true` resolved `@/lib/...` and passed.
  - Astro's `getViteConfig()` crashed at startup inside `vite-plugin-cloudflare:dev`.
  - Modules importing `astro:env/server` failed to load.

## Desired End State

- `npm test` runs `vitest run` and passes, running one co-located seed test file
  (`src/lib/auth-form.test.ts`) that checks the documented input contract of `readCredentials`.
- The CI `ci` job runs `npm test` after `npx astro check`, so a failing unit test fails CI.
- Test-plan §6.1 says how to add a unit test: runner, location, naming, imports, run
  command, the `astro:*` boundary, and where expected values come from.
- CLAUDE.md and README list the new commands.

Verification: `npm test` is green locally and in CI, and a deliberate regression in
`readCredentials` turns it red.

### Key Discoveries:

- `getViteConfig` runs integration config hooks (`node_modules/astro/dist/config/index.js:27`).
  The Cloudflare adapter injects `@cloudflare/vite-plugin` (`node_modules/@astrojs/cloudflare/dist/index.js:12`),
  which crashes under Vitest. A standalone `vitest.config.ts` avoids it.
- Vite 8 has built-in `resolve.tsconfigPaths` (`node_modules/vite/dist/node/index.d.ts:2718-2723`).
  It resolves the `@/*` alias from `tsconfig.json:8-10` without a plugin.
- `readCredentials` (`src/lib/auth-form.ts:6-25`) is the input gate for both
  `src/pages/api/auth/signin.ts:4` and `signup.ts:4`. Its contract is in its doc comment (`:6-9`).
- `tsconfig.json:3` includes `**/*`, and ESLint uses `projectService` (`eslint.config.js:17-22`).
  New `.ts` files are type-checked and linted by the existing gates.
- `deploy-plan.md:68` notes that local `npm run lint` on Windows reports CRLF-only errors,
  while Linux CI lint passes. Local lint checks in this plan therefore target the new files.

## What We're NOT Doing

- Running tests inside workerd: no `@cloudflare/vitest-pool-workers`, which needs Vitest 4.
- Testing modules that import `astro:*` virtual modules (`config-status.ts`, `supabase.ts`).
- Asserting Polish message wording (`polishAuthError`). Test-plan §7 rules that out.
- Coverage reporting, coverage thresholds, `@vitest/ui`, jsdom/React component tests.
- Integration tests against local Supabase. These come in Phase 2 of the test plan, inside S-03.
- Updating test-plan §3 Status. `/10x-test-plan` reconciles that after this change merges.
- Pre-commit test runs. Lint-staged stays as is.

## Implementation Approach

Use a standalone Vitest 5 config in the Node runtime, not Astro's Vite config. Test files sit
next to the module they test, and the seed test exercises `readCredentials` through real
`Request`/`FormData` objects. Phase 1 proves the runner locally, including a deliberate
break. Phase 2 makes it a required CI step and writes the convention down for the next agent.

## Phase 1: Runner and seed test

### Overview

Install Vitest, configure it, add the scripts, and write the seed test. Prove that the
test passes, is accepted by lint and `astro check`, and fails when `readCredentials` regresses.

### Changes Required:

#### 1. Dependency and scripts

**File**: `package.json`, `package-lock.json`

**Intent**: Add Vitest as a dev dependency and expose one-shot and watch commands.

**Contract**:
- `devDependencies.vitest: "^5.1.2"`.
- `scripts.test: "vitest run"`.
- `scripts["test:watch"]: "vitest"`.
- Install with `npm install -D vitest@^5.1.2`, so the lockfile updates.

#### 2. Vitest config

**File**: `vitest.config.ts` (new, repo root)

**Intent**: Give Vitest a standalone config. It must not use `getViteConfig()`, so the
Cloudflare Vite plugin never loads, and it must still resolve the `@/` alias.

**Contract**: Default export `defineConfig` from `vitest/config` with
`resolve.tsconfigPaths: true`, `test.include: ["src/**/*.test.ts"]`, and the default `node`
environment. Do not set `globals`. A comment at the top says why `getViteConfig` is not used.

#### 3. Seed test

**File**: `src/lib/auth-form.test.ts` (new)

**Intent**: Pin the documented input contract of `readCredentials` using real web-standard
requests. Expected values come from the doc comment at `auth-form.ts:6-9` and from the
Fetch/FormData standard, not from reading the implementation.

**Contract**:
- Explicit `import { describe, it, expect } from "vitest"`.
- Build requests with `new Request(url, { method: "POST", body })`.
- Cases (one `it` each):
  - URL-encoded body with valid email and password → returns both. Source: doc comment.
  - Multipart `FormData` body with valid fields → returns both. Source: doc comment ("form POST").
  - `application/json` body → `null`. Source: doc comment ("body is not a form"); Fetch `formData()` rejects non-form MIME types.
  - Missing `password` field → `null`. Source: doc comment ("missing").
  - `password` sent as a file (`Blob`) entry → `null`. Source: doc comment ("not a string"); a FormData file entry is a `File`.
  - Empty `password` (`""`) → `null`. Source: doc comment ("empty").
  - Email padded with spaces → returned trimmed, password returned unchanged.
  - Whitespace-only email → `null`.
  - The last two are labelled in the test name or a comment as **pinning current
    behaviour** (`auth-form.ts:20,24`), not an external spec.

### Success Criteria:

#### Automated Verification:

- `npm test` exits 0 and reports 1 test file passed with every seed case passing
- `npx eslint vitest.config.ts src/lib/auth-form.test.ts` reports no errors
- `npx astro check` reports 0 errors
- `npm run build` still succeeds
- Deliberate break: removing `.trim()` from the returned email in `src/lib/auth-form.ts` makes `npm test` exit non-zero; reverting restores green, and `git diff src/lib/auth-form.ts` is empty afterwards

#### Manual Verification:

- Reviewer reads `src/lib/auth-form.test.ts` and confirms each expected value traces to the doc comment or web standard, except the two trim cases, which are labelled as pinned behaviour
- `npm run test:watch` starts, re-runs on saving the test file, and exits with `q`

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 2: CI gate and docs

### Overview

Make `npm test` a required CI step and record the convention so S-03 and `/10x-tdd`
follow it without rediscovery.

### Changes Required:

#### 1. CI step

**File**: `.github/workflows/ci.yml`

**Intent**: Fail the `ci` job when a unit test fails.

**Contract**: New step `- run: npm test` in the `ci` job, after `npx astro check` (`:22`) and
before `npm run build` (`:23`). No env or secrets. The `smoke` job is unchanged.

#### 2. Test plan updates

**File**: `context/foundation/test-plan.md`

**Intent**: Replace the §6.1 TBD with the working convention, and update the stack and gate
rows that pointed at this phase.

**Contract**:
- §6.1 bullets:
  - Runner: Vitest 5, Node env, `vitest.config.ts`.
  - Location and naming: co-located `src/**/<module>.test.ts`.
  - Imports: explicit `from "vitest"`.
  - Commands: `npm test` (one-shot, CI), `npm run test:watch`.
  - Boundary: modules importing `astro:*` are not unit-loadable, so keep testable logic in
    plain `src/lib/*.ts` modules and pass config in as arguments.
  - Expected values: from docs/spec/calendar, never computed by the code under test.
    The seed test `src/lib/auth-form.test.ts` is the example.
- §4 unit + integration row: `Vitest 5.1.x`. Notes: Node runtime; `getViteConfig` not used
  (Cloudflare plugin crashes under Vitest); pool-workers needs Vitest 4.
- §5 `npm test` row: Required changes from "required after §3 Phase 1" to "required", and
  Where becomes "local + CI (`ci` job)".
- §6.6: one dated note for Phase 1.
- Header `Last updated` set to the implementation date.

#### 3. Command docs

**File**: `CLAUDE.md`, `README.md`

**Intent**: List the new commands where the other npm scripts are listed. Put the unit-test
convention in CLAUDE.md as well, because agents load CLAUDE.md automatically (AGENTS.md only
points to it) but may never open the test plan.

**Contract**:
- CLAUDE.md `## Commands`: add `npm test` (Vitest one-shot, runs in CI) and `npm run test:watch`.
  Update the `## CI` line to say lint + astro check + tests + build.
- CLAUDE.md `### Key conventions`: add one bullet along these lines:
  **Unit tests**: Vitest, co-located `src/**/<module>.test.ts`, import from `vitest` explicitly;
  keep testable logic out of modules importing `astro:*`. Full pattern in
  `context/foundation/test-plan.md` §6.1.
- AGENTS.md: no edit. It only contains `CLAUDE.md`, a pointer.
- README.md commands list (`README.md:52-58`): add the same two entries.

### Success Criteria:

#### Automated Verification:

- `.github/workflows/ci.yml` has a `npm test` step in the `ci` job between `npx astro check` and `npm run build`
- `context/foundation/test-plan.md` §6.1 no longer contains "TBD"
- `npm test` still exits 0
- `npx prettier --check context/foundation/test-plan.md CLAUDE.md README.md` passes
- CLAUDE.md lists `npm test` and `npm run test:watch` under `## Commands` and has a unit-test bullet under `### Key conventions` that points to test-plan §6.1

#### Manual Verification:

- After pushing `feat/testing-runner-bootstrap`, the GitHub Actions `ci` job is green and its `npm test` step log shows the seed tests passing
- Test-plan §6.1 reads as enough to add a new unit test without opening this plan

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Testing Strategy

### Unit Tests:

- `readCredentials` contract: the 8 cases listed in Phase 1 §3, using real `Request`/`FormData`.
- Edge cases: non-form body, file entry where a string is expected, empty vs missing field,
  whitespace-only email.

### Integration Tests:

- None in this change. The local-Supabase integration pattern belongs to test-plan Phase 2 (inside S-03).

### Manual Testing Steps:

1. `npm test`: confirm it is green and shows 1 file.
2. Remove `.trim()` in `auth-form.ts`, run `npm test`, confirm it is red, then revert.
3. Push the branch and confirm the CI `ci` job shows the `npm test` step green.

## Performance Considerations

None. The suite runs in under a second (the probe took 0.7 s including startup).

## Migration Notes

Not applicable. This adds a dev dependency, and no runtime code changes.

## References

- Research: `context/changes/testing-runner-bootstrap/research.md`
- Test plan: `context/foundation/test-plan.md` §3 row 1, §4, §5, §6.1, §7
- Prior deferral: `context/archive/2026-11-27-login-wall-polish/plan.md:39`
- Seed target: `src/lib/auth-form.ts:6-25`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Runner and seed test

#### Automated

- [x] 1.1 `npm test` exits 0 and reports 1 test file passed with every seed case passing — f443069
- [x] 1.2 `npx eslint vitest.config.ts src/lib/auth-form.test.ts` reports no errors — f443069
- [x] 1.3 `npx astro check` reports 0 errors — f443069
- [x] 1.4 `npm run build` still succeeds — f443069
- [x] 1.5 Deliberate break: removing `.trim()` from the returned email in `src/lib/auth-form.ts` makes `npm test` exit non-zero; reverting restores green, and `git diff src/lib/auth-form.ts` is empty afterwards — f443069

#### Manual

- [x] 1.6 Reviewer reads `src/lib/auth-form.test.ts` and confirms each expected value traces to the doc comment or web standard, except the two trim cases, which are labelled as pinned behaviour — f443069
- [x] 1.7 `npm run test:watch` starts, re-runs on saving the test file, and exits with `q` — f443069

### Phase 2: CI gate and docs

#### Automated

- [x] 2.1 `.github/workflows/ci.yml` has a `npm test` step in the `ci` job between `npx astro check` and `npm run build` — 32cd0f0
- [x] 2.2 `context/foundation/test-plan.md` §6.1 no longer contains "TBD" — 32cd0f0
- [x] 2.3 `npm test` still exits 0 — 32cd0f0
- [x] 2.4 `npx prettier --check context/foundation/test-plan.md CLAUDE.md README.md` passes — 32cd0f0
- [x] 2.5 CLAUDE.md lists `npm test` and `npm run test:watch` under `## Commands` and has a unit-test bullet under `### Key conventions` that points to test-plan §6.1 — 32cd0f0

#### Manual

- [x] 2.6 After pushing `feat/testing-runner-bootstrap`, the GitHub Actions `ci` job is green and its `npm test` step log shows the seed tests passing
- [x] 2.7 Test-plan §6.1 reads as enough to add a new unit test without opening this plan
