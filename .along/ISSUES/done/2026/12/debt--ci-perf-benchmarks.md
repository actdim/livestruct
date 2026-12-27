---
protocol: along
protocol_version: "4.9.1"
slug: ci-perf-benchmarks
type: debt
status: done
completed: 2026-12-08
priority: medium
created: 2026-12-05
updated: 2026-12-08
agent: antigravity
tags: [testing, perf, ci]
blocked_by: []
related:
  - mempart:debt--livestruct-ci-perf-benchmarks
  - debt--patch-allocation-and-perf-check
plan_status: approved
---

# Isolate wall-clock perf micro-benchmarks and 3s spike tests from default pnpm test

## Problem Statement

`@actdim/livestruct`'s default `pnpm test` (`vitest.node.config.ts`) runs BOTH functional tests (`tests/**/*.{test,spec}.ts`) and experimental spike tests (`spikes/**/*.{test,spec}.ts`). Two suites assert strict real-time wall-clock budgets:
1. `tests/lazyCommit.test.ts:458-509` (`Micro-Benchmark: doc.patch Call Duration`) asserts `p99 <= 0.3ms` and `max <= 1.0ms` over 2000 iterations.
2. `spikes/livestore/commit-perf.test.ts:58-212` runs 500-iteration latency measurements and a 3-second 60fps loop (`180` frames) asserting `longTasksCount === 0` (`duration > 16.6ms`), adding ~4s of wall-clock work and OS scheduling sensitivity.

Because root `ci:test:unit` runs `pnpm -r --filter "./packages/*" ... run test` concurrently across the monorepo, CPU contention on developer workstations and CI virtual runners causes intermittent failures on these timing assertions even when Livestruct semantics are completely healthy.

## Requirements
- REQ-1: Default `pnpm test` (`vitest.node.config.ts`) MUST execute functional correctness tests ONLY and MUST exclude wall-clock timing micro-benchmarks (`*.bench.test.ts` / isolated perf file) and `spikes/**`.
- REQ-2: Extracted `doc.patch` micro-benchmark tests and `spikes/livestore/**/*.test.ts` MUST remain runnable via dedicated scripts (`pnpm test:perf` using `vitest.perf.config.ts` and `pnpm test:spikes` using `vitest.spikes.config.ts`) so manual performance evaluation is preserved.
- REQ-3: Functional coverage of deferred commit batching and rollback in `tests/lazyCommit.test.ts` MUST remain in `pnpm test` with zero loss of behavioral assertions.

## Findings (Isolated `test:perf` Execution)
- Preserving the original 500-iteration warm-up and `p99 <= 0.3 ms` / `max <= 1.0 ms` thresholds in `tests/lazyCommit.perf.test.ts` confirms why the micro-benchmark cannot gate CI `pnpm test`: while `median` (`0.007-0.012 ms`) and `p99` (`0.016-0.031 ms <= 0.3 ms`) pass comfortably, `~16 KB/call` (`30.66 MB` over 2000 calls) triggers a single V8 `Scavenge` / `Mark-Compact` GC pause (`1.37-7.67 ms` across runs; `0.1543 ms` with prior `gc()`).
- Follow-up optimization and GC-resilient benchmark work is tracked in `debt--patch-allocation-and-perf-check`.

## Acceptance Criteria
- [x] `pnpm --filter @actdim/livestruct test` excludes timing assertions and `spikes/**` and finishes cleanly under parallel `ci:test:unit` load.
- [x] `pnpm --filter @actdim/livestruct test:perf` runs the extracted micro-benchmark suite on demand.
- [x] `pnpm --filter @actdim/livestruct test:spikes` runs `spikes/**/*.test.ts` on demand.
- [x] `docs/` or package `README` / `AGENTS` mentions `test:perf` / `test:spikes` if test commands are documented there.
