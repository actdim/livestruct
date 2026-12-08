/**
 * @actdim/livestruct - Transparent Lazy Commits Performance Micro-Benchmarks
 * Extracted from tests/lazyCommit.test.ts so wall-clock timing thresholds run on demand
 * via `pnpm test:perf` without failing under concurrent CI CPU contention.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createLiveStruct, type LiveStoreInstance } from '../src/index';

function calculatePercentiles(latenciesMs: number[]) {
    const sorted = [...latenciesMs].sort((a, b) => a - b);
    const n = sorted.length;
    const median = sorted[Math.floor(n * 0.5)];
    const p95 = sorted[Math.floor(n * 0.95)];
    const p99 = sorted[Math.floor(n * 0.99)];
    const min = sorted[0];
    const max = sorted[n - 1];
    const mean = sorted.reduce((acc, v) => acc + v, 0) / n;
    return { median, p95, p99, min, max, mean };
}

describe('Transparent Lazy Commits Performance Micro-Benchmarks', () => {
    let store: LiveStoreInstance;
    let storeId: string;

    beforeEach(async () => {
        storeId = `test_lazy_perf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        store = await createLiveStruct({
            name: storeId,
            forceMemory: true,
            commitDelayMs: 100,
            maxCommitWaitMs: 500,
            overlayTtlMs: 300,
        });
    });

    afterEach(async () => {
        await store.close();
    });

    describe('Micro-Benchmark: doc.patch Call Duration (50-shape doc, 3 subscribers)', () => {
        it('achieves p99 <= 0.3ms and max <= 1ms across 2000 iterations on a 50-shape document', async () => {
            const col = await store.collection<{ shapes: Record<string, { id: string; x: number; y: number }> }>('cad');

            const shapes: Record<string, { id: string; x: number; y: number }> = {};
            for (let i = 0; i < 50; i++) {
                shapes[`shape-${i}`] = { id: `shape-${i}`, x: i * 10, y: i * 10 };
            }

            const doc = await col.create('cad-doc-bench', { shapes });
            await store.flush();

            // 3 active subscribers on doc.$
            let sub1Hits = 0;
            let sub2Hits = 0;
            let sub3Hits = 0;
            const s1 = doc.$.subscribe(() => { sub1Hits++; });
            const s2 = doc.$.subscribe(() => { sub2Hits++; });
            const s3 = doc.$.subscribe(() => { sub3Hits++; });

            // JIT warm-up (500 iterations)
            for (let i = 0; i < 500; i++) {
                void doc.patch({ shapes: { 'shape-0': { id: 'shape-0', x: i, y: i } } });
            }

            // Measured benchmark (2000 iterations)
            const N = 2000;
            const latenciesMs: number[] = new Array(N);

            for (let i = 0; i < N; i++) {
                const t0 = performance.now();
                void doc.patch({ shapes: { 'shape-0': { id: 'shape-0', x: i + 1000, y: i + 1000 } } });
                const t1 = performance.now();
                latenciesMs[i] = t1 - t0;
            }

            const stats = calculatePercentiles(latenciesMs);
            console.log(`\n[doc.patch Micro-Benchmark Results (50 shapes, 3 subscribers, n=${N})]:`);
            console.log(`  mean:   ${stats.mean.toFixed(4)} ms`);
            console.log(`  median: ${stats.median.toFixed(4)} ms`);
            console.log(`  p95:    ${stats.p95.toFixed(4)} ms`);
            console.log(`  p99:    ${stats.p99.toFixed(4)} ms`);
            console.log(`  max:    ${stats.max.toFixed(4)} ms\n`);

            // Assertions from Acceptance Criteria
            expect(stats.p99).toBeLessThanOrEqual(0.3);
            expect(stats.max).toBeLessThanOrEqual(1.0);

            s1.unsubscribe();
            s2.unsubscribe();
            s3.unsubscribe();
        });
    });
});
