import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const APP_ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
export const REPO_ROOT = path.resolve(APP_ROOT, '../..');
export const DEMO_DB = path.join(APP_ROOT, 'tests', '.tmp', 'e2e-demo.db');
// Real-save tests are opt-in: point PITCHLENS_REAL_SAVE at a local copy.
// The save itself is never committed and its name is not part of the repo.
export const REAL_SAVE =
  process.env.PITCHLENS_REAL_SAVE ??
  path.join(REPO_ROOT, 'backend', 'tests', 'poc_parser', 'tmp_saves', 'real-save.fm');
export const ARTIFACTS = path.join(APP_ROOT, 'tests', 'artifacts');

export interface LaunchedApp {
  app: ElectronApplication;
  page: Page;
  userData: string;
  close: () => Promise<void>;
}

function cleanEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    // The DSH shell exports ELECTRON_RUN_AS_NODE=1; Electron would otherwise
    // start as a plain Node process instead of the desktop app.
    if (value === undefined || key === 'ELECTRON_RUN_AS_NODE') continue;
    env[key] = value;
  }
  return env;
}

export async function launchApp(options: { dbPath?: string } = {}): Promise<LaunchedApp> {
  const dbPath = options.dbPath ?? DEMO_DB;
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'pitchlens-e2e-'));
  const app = await electron.launch({
    args: [APP_ROOT],
    cwd: APP_ROOT,
    env: {
      ...cleanEnv(),
      PITCHLENS_DB: dbPath,
      PITCHLENS_USER_DATA: userData,
    },
  });
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await page.getByTestId('app-shell').waitFor({ timeout: 30_000 });
  await page.getByTestId('nav-import').waitFor({ timeout: 30_000 });
  return {
    app,
    page,
    userData,
    close: async () => {
      try {
        await app.close();
      } finally {
        try {
          fs.rmSync(userData, { recursive: true, force: true });
        } catch {
          // Windows can keep a log handle open briefly; temp dirs are disposable.
        }
      }
    },
  };
}

export async function queueOpenDialog(app: ElectronApplication, filePath: string): Promise<void> {
  await app.evaluate(({ dialog }, selected) => {
    const target = dialog as unknown as {
      showOpenDialog: (...args: unknown[]) => Promise<{ canceled: boolean; filePaths: string[] }>;
    };
    target.showOpenDialog = async () => ({ canceled: false, filePaths: [selected] });
  }, filePath);
}

export async function queueSaveDialog(app: ElectronApplication, filePath: string): Promise<void> {
  await app.evaluate(({ dialog }, selected) => {
    const target = dialog as unknown as {
      showSaveDialog: (...args: unknown[]) => Promise<{ canceled: boolean; filePath: string }>;
    };
    target.showSaveDialog = async () => ({ canceled: false, filePath: selected });
  }, filePath);
}

export async function screenshot(page: Page, name: string): Promise<string> {
  fs.mkdirSync(ARTIFACTS, { recursive: true });
  const target = path.join(ARTIFACTS, `${name}.png`);
  await page.locator('main').evaluate((element) => element.scrollTo({ top: 0 }));
  await page.screenshot({ path: target, fullPage: true });
  return target;
}

export function freshDbPath(name: string): string {
  const dir = path.join(APP_ROOT, 'tests', '.tmp');
  fs.mkdirSync(dir, { recursive: true });
  const dbPath = path.join(dir, `${name}-${Date.now()}.db`);
  for (const suffix of ['', '-wal', '-shm']) {
    fs.rmSync(`${dbPath}${suffix}`, { force: true });
  }
  return dbPath;
}
