import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

export interface RuntimePaths {
  repoRoot: string;
  backendDir: string;
  dbPath: string;
  logDir: string;
  userData: string;
}

export function resolveRuntimePaths(): RuntimePaths {
  const userData = app.getPath('userData');
  const logDir = path.join(userData, 'logs');
  fs.mkdirSync(logDir, { recursive: true });

  const envDb = process.env.PITCHLENS_DB?.trim();
  const packaged = app.isPackaged;
  const repoRoot = packaged
    ? process.resourcesPath
    : path.resolve(app.getAppPath(), '..', '..');
  const backendDir = path.join(repoRoot, 'backend');

  // Dev builds open the canonical real database (the imported FM27 save) when it
  // exists, so the UI shows the real 42,347-player dataset instead of silently
  // creating an empty `desktop-dev.db`. `PITCHLENS_DB` always wins, and the
  // fallback keeps an empty checkout usable.
  const devDb = fs.existsSync(path.join(backendDir, 'var', 'real.db'))
    ? path.join(backendDir, 'var', 'real.db')
    : path.join(backendDir, 'var', 'desktop-dev.db');

  const dbPath = envDb
    ? path.resolve(envDb)
    : packaged
      ? path.join(userData, 'pitchlens.db')
      : devDb;

  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  return { repoRoot, backendDir, dbPath, logDir, userData };
}

export function pythonExecutable(backendDir: string): string {
  const explicit = process.env.PITCHLENS_PYTHON?.trim();
  if (explicit) return explicit;
  const candidates =
    process.platform === 'win32'
      ? [path.join(backendDir, '.venv', 'Scripts', 'python.exe')]
      : [path.join(backendDir, '.venv', 'bin', 'python')];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return process.platform === 'win32' ? 'python' : 'python3';
}

export function packagedSidecar(): string {
  const explicit = process.env.PITCHLENS_SIDECAR?.trim();
  if (explicit) return explicit;
  const executable = process.platform === 'win32' ? 'pitchlens-backend.exe' : 'pitchlens-backend';
  // PyInstaller onedir puts the executable inside a directory named after the
  // bundle; allow a flat layout as well for custom resource assembly.
  const candidates = [
    path.join(process.resourcesPath, 'sidecar', 'pitchlens-backend', executable),
    path.join(process.resourcesPath, 'sidecar', executable),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return path.join(process.resourcesPath, 'sidecar', 'pitchlens-backend', executable);
}
