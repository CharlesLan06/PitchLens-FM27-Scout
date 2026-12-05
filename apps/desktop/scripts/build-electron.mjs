import { build } from 'esbuild';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const appRoot = path.resolve(fileURLToPath(new URL('..', import.meta.url)));

const shared = {
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  external: ['electron'],
  sourcemap: true,
  logLevel: 'info',
  define: {
    'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV ?? 'production'),
  },
};

await rm(path.join(appRoot, 'dist/main'), { recursive: true, force: true });
await rm(path.join(appRoot, 'dist/preload'), { recursive: true, force: true });

await build({
  ...shared,
  entryPoints: [path.join(appRoot, 'electron/main.ts')],
  outfile: path.join(appRoot, 'dist/main/main.cjs'),
});

await build({
  ...shared,
  entryPoints: [path.join(appRoot, 'electron/preload.ts')],
  outfile: path.join(appRoot, 'dist/preload/preload.cjs'),
});

console.log('[build] electron main + preload built');
