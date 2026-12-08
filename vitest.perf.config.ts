import { defineConfig, mergeConfig } from 'vitest/config';
import { baseNodeConfig } from './vitest.node.config';

export default mergeConfig(
    baseNodeConfig,
    defineConfig({
        test: {
            name: 'perf',
            include: ['tests/**/*.perf.{test,spec}.ts'],
            exclude: ['node_modules/**', 'dist/**'],
        },
    })
);
