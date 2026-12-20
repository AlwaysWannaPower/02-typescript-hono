import { build } from 'bun';
import { mkdir } from 'node:fs/promises';

await mkdir('workerd', { recursive: true });

const result = await build({
  entrypoints: ['src/worker.ts'],
  outdir: 'workerd',
  target: 'browser',
  format: 'esm',
  naming: 'worker.js',
  sourcemap: 'inline',
});

if (!result.success) {
  for (const log of result.logs) {
    console.error(log);
  }
  process.exit(1);
}

console.log('Built workerd/worker.js');
