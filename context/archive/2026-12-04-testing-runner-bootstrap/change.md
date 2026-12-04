---
change_id: testing-runner-bootstrap
title: Bootstrap Vitest test runner with CI gate and one seed unit test
status: archived
created: 2026-12-04
updated: 2026-12-04
archived_at: 2026-12-04T10:42:29Z
---

## Notes

Open a change folder for rollout Phase 1 of context/foundation/test-plan.md: "Test runner bootstrap".
Risks covered: enables #1 (wrong date/time or upcoming cut-off) and #3 (wrong place / server accepts bad input); no risk is fully closed here. Test types planned: unit (seed), CI gate.
Risk response intent: put Vitest in place for the Astro 7 + Cloudflare Workers stack so S-03 (post-event-on-map) can be built test-first with /10x-tdd; add `npm test`, run it in CI next to lint/astro check, ship one seed test on existing pure code whose expected values come from an independent source (not copied from the implementation), and fill test-plan §6.1 with location, naming and run command.
Must land and merge before S-03 implementation starts.
