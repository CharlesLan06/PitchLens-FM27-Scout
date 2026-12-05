import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const appRoot = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const repoRoot = path.resolve(appRoot, '../..');
const dbPath = path.join(appRoot, 'tests', '.tmp', 'e2e-demo.db');

export default function globalSetup(): void {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const python = path.join(repoRoot, 'backend', '.venv', 'Scripts', 'python.exe');
  const seed = path.join(appRoot, 'scripts', 'seed_demo_db.py');
  execFileSync(python, [seed, '--db', dbPath], {
    cwd: repoRoot,
    stdio: 'inherit',
    env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
  });
}
