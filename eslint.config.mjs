import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';

export default defineConfig([
  ...nextVitals,
  globalIgnores([
    '.claude/**',
    '.next/**',
    'out/**',
    'build/**',
    'dist/**',
    '.vinext/**',
    '.wrangler/**',
    'next-env.d.ts',
    'scripts/**',
  ]),
]);
