---
protocol: along
protocol_version: "4.9.1"
slug: patch-allocation-and-perf-check
type: debt
status: open
priority: medium
created: 2026-12-08
updated: 2026-12-08
agent: antigravity
tags: [perf, livestruct, testing]
blocked_by: []
related:
  - debt--ci-perf-benchmarks
---

# Reduce doc.patch allocations and make perf benchmark CPU/GC-resilient

## Problem

Isolated profiling of `tests/lazyCommit.perf.test.ts` (`pnpm --filter @actdim/livestruct run test:perf`) revealed why `Micro-Benchmark: doc.patch Call Duration (50-shape doc, 3 subscribers)` fails its single-sample `max <= 1.0 ms` assertion in a fresh Node process despite very low steady-state latency (`median = 0.007-0.012 ms`, `p99 = 0.016-0.031 ms <= 0.3 ms`, and `max = 0.1543 ms` with prior `gc()`):

Over 2000 `doc.patch` calls on a 50-shape document, the hot path allocates `~16 KB` of heap per call (`30.66 MB` total), triggering V8 `Scavenge` / `Mark-Compact` GC pauses of `1.58-7.67 ms` on an individual iteration:
- `deepEquals`: `6.97 MB`
- `assertJsonSafe`: `4.37 MB`
- `jsonMergePatch`: `4.19 MB`
- `mergePatches`: `3.70 MB`
- `deepFreeze`: `3.09 MB`
- `structuredClone`: `2.62 MB`
- `clearTimeout+setTimeout`: `1.23 MB`

In addition, `tests/lazyCommit.perf.test.ts` relies on a brittle single-sample `max <= 1.0 ms` wall-clock threshold that conflates V8 GC / OS scheduling outliers and CPU speed differences with steady-state algorithmic performance.

## Requirements
- REQ-1: `LiveDocumentImpl.patch`, `recomputeView`, `deepEquals`, `deepFreeze`, and `CommitScheduler` MUST reduce per-patch heap allocations on the hot update path (targeting significant reduction below `~16 KB/call` by avoiding redundant recursive clones, temporary `Object.keys`/array allocations, and repeated `clearTimeout`/`setTimeout` churn during coalesced burst windows).
- REQ-2: `tests/lazyCommit.perf.test.ts` MUST be updated to measure CPU/GC-resilient performance signals across heterogeneous hardware (such as heap allocation budget / bytes-per-call plus warmed `p95`/`p99` percentiles, pre-loop GC, or outlier-tolerant statistics) rather than failing on a single unwarmed GC pause (`max <= 1.0 ms`).
- REQ-3: Functional semantics of `LiveDocumentImpl` (`REQ-1`..`REQ-8` in `tests/lazyCommit.test.ts`), immutability/deep-freeze guarantees on exposed snapshots, and all existing node/browser tests MUST remain green with zero regression.

## Acceptance Criteria
- [ ] Measured per-call heap allocation across 2000 `doc.patch` calls (50-shape document, 3 subscribers) is reduced substantially from the `~16 KB/call` (`30.66 MB`) baseline and recorded in the issue/PR verification output.
- [ ] `tests/lazyCommit.perf.test.ts` evaluates allocation budget and warmed percentile / outlier-tolerant latency metrics deterministically without failing due to a single GC pause or host CPU variance.
- [ ] `pnpm --filter @actdim/livestruct run test:perf`, `pnpm --filter @actdim/livestruct test`, `typecheck`, `lint`, and `build` all pass cleanly.
