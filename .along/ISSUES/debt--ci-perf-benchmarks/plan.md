# Living Plan: ci-perf-benchmarks

## Revision 1 (2026-12-05T16:26:20Z, along plan draft --plan-file)

# Implementation Plan (livestruct): Isolate Wall-Clock Perf & 3s Spike Tests From Default pnpm test

Execution Mode: Direct
Subproject: `src/packages/livestruct`
Issue: `livestruct:debt--ci-perf-benchmarks`
Partner: root `mempart:debt--livestruct-ci-perf-benchmarks`

## Verified Root Cause & Facts
1. `src/packages/livestruct/vitest.node.config.ts:19` includes `['tests/**/*.{test,spec}.ts', 'spikes/**/*.{test,spec}.ts']`.
2. `src/packages/livestruct/tests/lazyCommit.test.ts:458-509` (`Micro-Benchmark: doc.patch Call Duration`) measures 2000 `doc.patch` calls and asserts `stats.p99 <= 0.3` (`:503`) and `stats.max <= 1.0` (`:504`).
3. `src/packages/livestruct/spikes/livestore/commit-perf.test.ts:58-212` runs a 500-commit benchmark loop and a 3-second (`180`-frame @ 60fps) wall-clock loop asserting `longTasksCount === 0` (`duration > 16.6ms`, `:188-208`).
4. Root `src/package.json:34` (`ci:test:unit`) executes `pnpm -r --filter "./packages/*" ... run test` concurrently across all monorepo packages, causing virtual runner / multi-process CPU scheduling jitter to spuriously fail `:503-504` and `:208`.

## Requirements Mapping
- `REQ-1` -> Step 1 & Step 2: move timing micro-benchmark to `tests/lazyCommit.perf.test.ts` and exclude `**/*.perf.test.ts` and `spikes/**` from `vitest.node.config.ts`.
- `REQ-2` -> Step 3: add `vitest.perf.config.ts`, `vitest.spikes.config.ts`, and `test:perf` / `test:spikes` scripts in `package.json`.
- `REQ-3` -> Step 1 & Step 4: keep all functional assertions in `tests/lazyCommit.test.ts` (`REQ-1` through `REQ-8`) in default `pnpm test`.

## Step 1 - Split Timing Micro-Benchmark Out of `tests/lazyCommit.test.ts`
1. Create `src/packages/livestruct/tests/lazyCommit.perf.test.ts`:
   - Move `calculatePercentiles` and `describe('Micro-Benchmark: doc.patch Call Duration (50-shape doc, 3 subscribers)', ...)` (`tests/lazyCommit.test.ts:458-509`, plus helper imports `setupLazyTestStore` / schema used by that block) into `tests/lazyCommit.perf.test.ts`.
   - Preserve exact benchmark logic and `p99 <= 0.3` / `max <= 1.0` thresholds so manual perf runs (`test:perf`) measure the exact same workload.
2. Delete only that micro-benchmark `describe` block (and unused `calculatePercentiles` helper if unused elsewhere in `lazyCommit.test.ts`) from `tests/lazyCommit.test.ts`, keeping every functional `REQ-1`..`REQ-8` test untouched.

## Step 2 - Narrow `vitest.node.config.ts` to Deterministic Functional Tests
File: `src/packages/livestruct/vitest.node.config.ts:19-20`.
- BEFORE:
  ```ts
        include: ['tests/**/*.{test,spec}.ts', 'spikes/**/*.{test,spec}.ts'],
        exclude: ['tests/browser/**', 'node_modules/**', 'dist/**'],
  ```
- AFTER:
  ```ts
        include: ['tests/**/*.{test,spec}.ts'],
        exclude: ['tests/**/*.perf.{test,spec}.ts', 'tests/browser/**', 'spikes/**', 'node_modules/**', 'dist/**'],
  ```

## Step 3 - Dedicated `vitest.perf.config.ts`, `vitest.spikes.config.ts`, and Scripts
1. Create `src/packages/livestruct/vitest.perf.config.ts` extending/mirroring `vitest.node.config.ts` with:
   - `include: ['tests/**/*.perf.{test,spec}.ts']`
2. Create `src/packages/livestruct/vitest.spikes.config.ts` extending/mirroring `vitest.node.config.ts` with:
   - `include: ['spikes/**/*.{test,spec}.ts']`
3. Edit `src/packages/livestruct/package.json` (`scripts:` around `:94-96`):
   Add after `"test:w"`:
   ```json
        "test:perf": "npx vitest --config=vitest.perf.config.ts --no-cache",
        "test:spikes": "npx vitest --config=vitest.spikes.config.ts --no-cache",
   ```
4. Check `src/packages/livestruct/tsconfig.dev.json` and `eslint` config to confirm `tests/lazyCommit.perf.test.ts`, `vitest.perf.config.ts`, and `vitest.spikes.config.ts` typecheck and lint cleanly without warnings.

## Verification
```powershell
pnpm --dir src --filter @actdim/livestruct test
pnpm --dir src --filter @actdim/livestruct run test:perf
pnpm --dir src --filter @actdim/livestruct run test:spikes
pnpm --dir src --filter @actdim/livestruct run typecheck
pnpm --dir src --filter @actdim/livestruct run lint
pnpm --dir src --filter @actdim/livestruct build
```

## Revision 2 (2026-12-06T19:37:32Z, along plan revise)

Reason: Audit: preserve watch:false and wa-sqlite Node alias via mergeConfig in perf/spikes Vitest configs

# Architectural & Codebase Audit Refinements (Wave 2, Step 8)

Execution Mode: Direct

## Mandatory Implementation Corrections for `hydrogen high`

1. **Preserve `watch: false` and `@livestore/wa-sqlite` Alias in New Vitest Configs (`Step 3`)**:
   - Notice `src/packages/livestruct/package.json:94` runs `"npx vitest --config=... --no-cache"` WITHOUT `run` ONLY because `vitest.node.config.ts:11` sets `watch: false`, and `:30` maps `'@livestore/wa-sqlite/dist/wa-sqlite.mjs': waSqliteNodePath`!
   - Build `vitest.perf.config.ts` and `vitest.spikes.config.ts` with `mergeConfig(nodeConfig, defineConfig({ test: { name: 'perf', include: ['tests/**/*.perf.{test,spec}.ts'], exclude: ['node_modules/**', 'dist/**'] } }))` (and `'spikes'` with `include: ['spikes/**/*.{test,spec}.ts']`, `exclude: ['node_modules/**', 'dist/**']`), or explicitly include `watch: false` AND the `wa-sqlite` alias + `setupFiles` so neither `test:perf` nor `test:spikes` hangs in watch mode or fails WASM SQLite resolution.
   - Check `src/packages/livestruct/package.json:99` (`"lint": "npx eslint src"`) and `tsconfig.dev.json` to ensure `tests/lazyCommit.perf.test.ts` is included in `tsconfig.dev.json` `include` array so `pnpm --dir src --filter @actdim/livestruct run typecheck` checks it cleanly.
