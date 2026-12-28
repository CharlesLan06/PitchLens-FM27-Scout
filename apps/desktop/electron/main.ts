import {
  app,
  BrowserWindow,
  dialog,
  Menu,
  nativeTheme,
  session,
} from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { FileLogger } from './logger';
import { registerIpcHandlers } from './ipc';
import { packagedSidecar, pythonExecutable, resolveRuntimePaths } from './paths';
import { SidecarClient } from './sidecar';

const DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL?.trim() || null;
const IS_DEV = !app.isPackaged;
const IS_EXPERIMENTAL = process.env.PITCHLENS_EXPERIMENTAL === '1';

const DEV_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self' ws://127.0.0.1:* http://127.0.0.1:*",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

const PROD_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

let mainWindow: BrowserWindow | null = null;
let sidecar: SidecarClient | null = null;
let logger: FileLogger | null = null;
let shutdownStarted = false;

function userDataOverride(): string | null {
  const value = process.env.PITCHLENS_USER_DATA?.trim();
  return value ? path.resolve(value) : null;
}

const override = userDataOverride();
if (override) {
  fs.mkdirSync(override, { recursive: true });
  app.setPath('userData', override);
}

app.setName('PitchLens');
// Follow the OS theme so renderer `prefers-color-scheme` responds to system
// changes. The renderer still overrides via html[data-theme] for explicit
// light/dark choices.
nativeTheme.themeSource = 'system';

function windowBackgroundColor(): string {
  return nativeTheme.shouldUseDarkColors ? '#0a0e14' : '#ffffff';
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });
}

function createWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1080,
    minHeight: 680,
    show: false,
    backgroundColor: windowBackgroundColor(),
    title: IS_EXPERIMENTAL ? 'PitchLens 实验版' : 'PitchLens',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      nodeIntegrationInSubFrames: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      spellcheck: false,
      devTools: IS_DEV,
    },
  });

  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  if (IS_EXPERIMENTAL) {
    // Keep the experimental label in the window title; the HTML title is "PitchLens".
    window.on('page-title-updated', (event) => event.preventDefault());
  }
  window.webContents.on('will-navigate', (event, url) => {
    const allowed = DEV_SERVER_URL ? url.startsWith(DEV_SERVER_URL) : url.startsWith('file://');
    if (!allowed) event.preventDefault();
  });
  window.webContents.on('will-attach-webview', (event) => {
    event.preventDefault();
  });
  window.webContents.on('render-process-gone', (_event, details) => {
    logger?.error(`renderer gone: ${details.reason} exitCode=${details.exitCode}`);
  });

  window.once('ready-to-show', () => {
    window.show();
  });

  const onNativeThemeUpdated = () => {
    if (!window.isDestroyed()) window.setBackgroundColor(windowBackgroundColor());
  };
  nativeTheme.on('updated', onNativeThemeUpdated);

  if (DEV_SERVER_URL) {
    void window.loadURL(DEV_SERVER_URL).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      logger?.error(`failed to load renderer: ${message}`);
      dialog.showErrorBox('PitchLens 启动失败', `无法加载渲染页面：${message}`);
    });
  } else {
    const indexHtml = path.join(__dirname, '..', 'renderer', 'index.html');
    void window.loadFile(indexHtml).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      logger?.error(`failed to load renderer: ${message}`);
      dialog.showErrorBox('PitchLens 启动失败', `无法加载渲染页面：${message}`);
    });
  }

  window.on('closed', () => {
    nativeTheme.removeListener('updated', onNativeThemeUpdated);
    if (mainWindow === window) mainWindow = null;
  });

  return window;
}

function configureSession(): void {
  const csp = DEV_SERVER_URL ? DEV_CSP : PROD_CSP;
  session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false);
  });
  session.defaultSession.setPermissionCheckHandler(() => false);
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const headers = details.responseHeaders ?? {};
    callback({
      responseHeaders: {
        ...headers,
        'Content-Security-Policy': [csp],
      },
    });
  });
}

function createSidecar(loggerInstance: FileLogger): SidecarClient {
  const runtime = resolveRuntimePaths();
  if (app.isPackaged || process.env.PITCHLENS_SIDECAR) {
    const executable = packagedSidecar();
    loggerInstance.info(`sidecar executable: ${executable}; db=${runtime.dbPath}`);
    return new SidecarClient({
      command: executable,
      args: ['--db', runtime.dbPath, '--workers', '2'],
      cwd: path.dirname(executable),
      logDirectory: runtime.logDir,
      label: 'packaged pitchlens-backend',
    });
  }

  const python = pythonExecutable(runtime.backendDir);
  loggerInstance.info(`sidecar python: ${python}; db=${runtime.dbPath}`);
  return new SidecarClient({
    command: python,
    args: ['-m', 'pitchlens_backend.rpc', '--db', runtime.dbPath, '--workers', '2'],
    cwd: runtime.backendDir,
    logDirectory: runtime.logDir,
    label: 'python pitchlens_backend.rpc',
  });
}

async function start(): Promise<void> {
  const runtime = resolveRuntimePaths();
  logger = new FileLogger(runtime.logDir, 'main.log');
  logger.info(`starting PitchLens dev=${IS_DEV} experimental=${IS_EXPERIMENTAL} userData=${runtime.userData} db=${runtime.dbPath}`);

  configureSession();
  Menu.setApplicationMenu(null);

  sidecar = createSidecar(logger);
  void sidecar.start().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    logger?.error(`sidecar start failed: ${message}`);
  });

  registerIpcHandlers({
    sidecar,
    logger,
    getWindow: () => mainWindow,
    trustedUrlPrefixes: DEV_SERVER_URL ? [DEV_SERVER_URL] : ['file://'],
  });

  mainWindow = createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      mainWindow = createWindow();
    }
  });
}

app.whenReady().then(start).catch((error: unknown) => {
  const message = error instanceof Error ? error.stack ?? error.message : String(error);
  logger?.error(`startup failed: ${message}`);
  dialog.showErrorBox('PitchLens 启动失败', `应用初始化失败：${message}`);
  app.quit();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', (event) => {
  if (shutdownStarted) return;
  if (!sidecar) return;
  event.preventDefault();
  shutdownStarted = true;
  logger?.info('shutting down');
  void sidecar
    .stop()
    .catch((error: unknown) => {
      logger?.warn(`sidecar stop failed: ${String(error)}`);
    })
    .finally(() => {
      app.exit(0);
    });
});

process.on('exit', () => {
  sidecar?.stopSync();
});

process.on('SIGINT', () => {
  void sidecar?.stop().finally(() => app.exit(0));
});

process.on('uncaughtException', (error) => {
  logger?.error(`uncaught exception: ${error.stack ?? error.message}`);
  // Never leave the Python sidecar orphaned if the main process dies.
  sidecar?.stopSync();
  app.exit(1);
});

process.on('unhandledRejection', (reason) => {
  logger?.error(`unhandled rejection: ${String(reason)}`);
});
