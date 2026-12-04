# Test Runner Bootstrap — Plan Brief

> Full plan: `context/changes/testing-runner-bootstrap/plan.md`
> Research: `context/changes/testing-runner-bootstrap/research.md`

## What & Why

Rollout Phase 1 of `context/foundation/test-plan.md`. The repo has no unit-test runner, so
S-03 (`post-event-on-map`) cannot be built test-first with `/10x-tdd`. The S-03 tests are
the ones that protect against wrong event time (#1) and wrong place or bad input (#3). This
change installs Vitest, makes `npm test` a required CI gate, and ships one seed test that
shows the pattern.

## Starting Point

There is no `test` script and no Vitest. CI runs lint, `astro check` and build, plus a smoke
job (auth flow and RLS against a local Supabase). The research probe showed two things:

- Astro's `getViteConfig()` crashes under Vitest because of the Cloudflare Vite plugin.
- A plain config with `resolve.tsconfigPaths` works.

## Desired End State

`npm test` runs a co-located seed test for `readCredentials` and passes, locally and in the
CI `ci` job. A regression in that function turns CI red. Test-plan §6.1 tells the next agent
where tests go, how to name and run them, what cannot be unit-loaded, and where expected
values must come from.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Runner/version | Vitest 5, Node runtime | Current major, verified green here; risks #1/#3 are pure logic, so workerd fidelity isn't needed yet | Research + Plan |
| Config | Standalone `vitest.config.ts`, no `getViteConfig` | The Cloudflare plugin crashes under Vitest; Vite 8's `resolve.tsconfigPaths` handles `@/` | Research |
| Test location | Co-located `src/**/<module>.test.ts` | Sits beside the code `/10x-tdd` edits; matches the flat `src/lib` layout | Plan |
| Seed target | `readCredentials` (`src/lib/auth-form.ts`) | Pure, shared by both auth endpoints, has a written contract | Research |
| Seed scope | Doc-contract cases + email trim (labelled as pinned behaviour) | Every expected value has a stated source; trim guards login matching | Plan |
| Imports | Explicit `from "vitest"`, no globals | No tsconfig type changes needed for lint / `astro check` | Research |
| CI placement | `ci` job, after `astro check`, before build | No secrets or Supabase needed; fails fast | Research |

## Scope

**In scope:**
- `vitest` dev dependency, plus `test` and `test:watch` scripts
- `vitest.config.ts`
- `src/lib/auth-form.test.ts`
- CI step
- Test-plan §6.1 / §4 / §5 / §6.6
- CLAUDE.md and README command lists
- CLAUDE.md unit-test convention bullet pointing to test-plan §6.1 (AGENTS.md only points to CLAUDE.md, so it needs no edit)

**Out of scope:**
- workerd/pool-workers
- Testing `astro:*`-importing modules
- Polish wording assertions
- Coverage
- React component tests
- Supabase integration tests (S-03)
- Test-plan §3 status (`/10x-test-plan` reconciles it)

## Architecture / Approach

Vitest runs in Node with its own config. It never loads Astro's integrations, so the
Cloudflare plugin stays out. Tests import code via the `@/` alias, resolved by Vite 8 from
`tsconfig.json`. The seed test builds real `Request`/`FormData` objects, so it checks the same
web-standard parsing the Worker uses. Runtime-specific behaviour stays covered by the existing
smoke job against the production preview.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Runner and seed test | Vitest installed, config, scripts, seed test; proven to fail on a deliberate `.trim()` removal | Lint/`astro check` objecting to new files (local lint has known CRLF noise on Windows) |
| 2. CI gate and docs | `npm test` in CI `ci` job; test-plan §6.1/§4/§5 filled; CLAUDE.md/README commands + CLAUDE.md test convention | CI Node 22 differs from the local Node 24 used by the probe |

**Prerequisites:** branch `feat/testing-runner-bootstrap`; npm registry access.
**Estimated effort:** ~1 short session across 2 phases.

## Open Risks & Assumptions

- The seed test cases were designed but not executed during research. Phase 1's first run confirms them.
- Assumes S-03 logic can live in `astro:*`-free modules. If it needs workerd-only APIs, revisit Vitest 4 + pool-workers.

## Success Criteria (Summary)

- `npm test` is green locally and in CI, and goes red when `readCredentials` regresses.
- An agent starting S-03 can add a unit test by following test-plan §6.1 alone.
