import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const appRoot = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const repoRoot = path.resolve(appRoot, '../..');
const dbPath = process.argv[2] ?? path.join(repoRoot, 'backend/var/demo-desktop.db');
const python = process.argv[3] ?? path.join(repoRoot, 'backend/.venv/Scripts/python.exe');
const script = path.join(appRoot, 'scripts/seed_demo_db.py');

const result = spawnSync(python, [script, '--db', dbPath], { stdio: 'inherit' });
if (result.error) {
  console.error(`[seed] failed to start ${python}: ${result.error.message}`);
  process.exit(1);
}
process.exit(result.status ?? 1);
