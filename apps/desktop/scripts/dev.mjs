import { createServer } from 'vite';
import { build } from 'esbuild';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const electronPath = require('electron');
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
    'process.env.NODE_ENV': JSON.stringify('development'),
  },
};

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

const server = await createServer({ configFile: path.join(appRoot, 'vite.config.ts') });
await server.listen();
const url = server.resolvedUrls?.local?.[0];
if (!url) {
  throw new Error('Vite dev server did not expose a local URL');
}
console.log(`[dev] renderer at ${url}`);

const child = spawn(electronPath, ['.'], {
  cwd: appRoot,
  stdio: 'inherit',
  env: { ...process.env, VITE_DEV_SERVER_URL: url },
});

let closing = false;
async function shutdown(code = 0) {
  if (closing) return;
  closing = true;
  try {
    await server.close();
  } catch {
    /* best effort */
  }
  process.exit(code);
}

child.on('exit', (code) => shutdown(code ?? 0));
process.on('SIGINT', () => {
  child.kill();
  shutdown(0);
});
process.on('SIGTERM', () => {
  child.kill();
  shutdown(0);
});
