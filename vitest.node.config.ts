import { defineConfig, mergeConfig } from 'vitest/config';
import { resolve } from 'path';
import { createRequire } from 'module';
import config from './packageConfig';

const require = createRequire(import.meta.url);
const waSqliteNodePath = require.resolve('@livestore/wa-sqlite/dist/wa-sqlite.node.mjs');

export const baseNodeConfig = defineConfig({
    test: {
        watch: false,
        reporters: 'verbose',
        globals: true,
        setupFiles: [resolve('./vitest.setup.ts')],
        isolate: false,
        pool: 'forks',
        environment: 'node',
        typecheck: {
            tsconfig: 'tsconfig.dev.json',
        },
        root: resolve('.'),
    },
    resolve: {
        alias: {
            ...config.resolveAliases(),
            '@livestore/wa-sqlite/dist/wa-sqlite.mjs': waSqliteNodePath,
        },
    },
    base: './',
});

export default mergeConfig(
    baseNodeConfig,
    defineConfig({
        test: {
            name: 'node',
            include: ['tests/**/*.{test,spec}.ts'],
            exclude: [
                'tests/**/*.perf.{test,spec}.ts',
                'tests/browser/**',
                'spikes/**',
                'node_modules/**',
                'dist/**',
            ],
            includeSource: ['src/**/*.ts'],
        },
    })
);
