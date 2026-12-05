import { spawn, spawnSync, type ChildProcessWithoutNullStreams } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export interface SidecarConfig {
  command: string;
  args: string[];
  cwd: string;
  env?: NodeJS.ProcessEnv;
  logDirectory: string;
  label: string;
}

export interface SidecarProgress {
  requestId: string;
  stage: string;
  percent: number;
}

export interface RequestOptions {
  timeoutMs?: number;
  onProgress?: (progress: SidecarProgress) => void;
}

export class SidecarError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly detail?: string,
  ) {
    super(message);
    this.name = 'SidecarError';
  }
}

interface PendingRequest {
  method: string;
  resolve: (value: unknown) => void;
  reject: (reason: Error) => void;
  timer: NodeJS.Timeout;
  onProgress?: (progress: SidecarProgress) => void;
}

interface RpcEnvelope {
  id?: unknown;
  method?: unknown;
  params?: unknown;
  success?: unknown;
  data?: unknown;
  error?: { code?: unknown; message?: unknown; data?: unknown };
}

const MAX_LINE_BYTES = 16 * 1024 * 1024;
const STDERR_RING_SIZE = 60;

export class SidecarClient {
  private child: ChildProcessWithoutNullStreams | null = null;
  private readonly pending = new Map<number, PendingRequest>();
  private stdoutBuffer = '';
  private stderrBuffer = '';
  private readonly stderrRing: string[] = [];
  private nextId = 1;
  private stopping = false;
  private startPromise: Promise<void> | null = null;
  private readonly logPath: string;

  constructor(private readonly config: SidecarConfig) {
    fs.mkdirSync(config.logDirectory, { recursive: true });
    this.logPath = path.join(config.logDirectory, 'sidecar.stderr.log');
  }

  get running(): boolean {
    return this.child !== null && !this.child.killed;
  }

  get lastStderr(): string {
    return this.stderrRing.slice(-20).join('\n');
  }

  get logFilePath(): string {
    return this.logPath;
  }

  start(): Promise<void> {
    if (this.child) return Promise.resolve();
    if (this.startPromise) return this.startPromise;
    this.startPromise = new Promise<void>((resolve, reject) => {
      let settled = false;
      let child: ChildProcessWithoutNullStreams;
      try {
        child = spawn(this.config.command, this.config.args, {
          cwd: this.config.cwd,
          env: {
            ...process.env,
            PYTHONUNBUFFERED: '1',
            PYTHONIOENCODING: 'utf-8',
            ...this.config.env,
          },
          stdio: ['pipe', 'pipe', 'pipe'],
          windowsHide: true,
          detached: process.platform !== 'win32',
        });
      } catch (error) {
        this.startPromise = null;
        reject(
          new SidecarError(
            'backend_unavailable',
            `无法启动后端进程：${error instanceof Error ? error.message : String(error)}`,
          ),
        );
        return;
      }

      this.child = child;
      // The NDJSON protocol is UTF-8 on every platform; decode explicitly
      // instead of relying on the default encoding of the pipe.
      child.stdout.setEncoding('utf8');
      child.stderr.setEncoding('utf8');

      child.once('spawn', () => {
        settled = true;
        this.log(`spawned ${this.config.label} pid=${child.pid ?? '?'}`);
        resolve();
      });

      child.once('error', (error) => {
        if (!settled) {
          settled = true;
          this.startPromise = null;
          reject(
            new SidecarError(
              'backend_unavailable',
              `后端进程启动失败：${error.message}`,
            ),
          );
        }
        this.rejectAll(
          new SidecarError('backend_unavailable', `后端进程错误：${error.message}`),
        );
      });

      child.once('exit', (code, signal) => {
        this.log(`exited code=${code ?? 'null'} signal=${signal ?? 'null'}`);
        const wasStopping = this.stopping;
        this.child = null;
        this.startPromise = null;
        if (!settled) {
          settled = true;
          reject(
            new SidecarError(
              'backend_exited',
              this.exitMessage(code, signal),
              this.lastStderr,
            ),
          );
        }
        if (!wasStopping) {
          this.rejectAll(
            new SidecarError('backend_exited', this.exitMessage(code, signal), this.lastStderr),
          );
        }
      });

      child.stdout.on('data', (chunk: string) => this.consumeStdout(chunk));
      child.stderr.on('data', (chunk: string) => this.consumeStderr(chunk));
      child.stdin.on('error', (error) => {
        this.log(`stdin error: ${error.message}`);
      });
    });
    return this.startPromise;
  }

  async request<T>(
    method: string,
    params: Record<string, unknown>,
    options: RequestOptions = {},
  ): Promise<T> {
    await this.start();
    const child = this.child;
    if (!child) {
      throw new SidecarError(
        'backend_exited',
        '后端进程未运行，请检查日志后重试。',
        this.lastStderr,
      );
    }

    const id = this.nextId;
    this.nextId += 1;
    const timeoutMs = options.timeoutMs ?? 30_000;

    const promise = new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(
          new SidecarError(
            'timeout',
            `后端请求超时（${method}，${Math.round(timeoutMs / 1000)} 秒）。`,
            this.lastStderr,
          ),
        );
      }, timeoutMs);
      timer.unref?.();

      this.pending.set(id, {
        method,
        resolve: (value) => resolve(value as T),
        reject,
        timer,
        onProgress: options.onProgress,
      });

      const frame = Buffer.from(`${JSON.stringify({ id, method, params })}\n`, 'utf8');
      child.stdin.write(frame, (error) => {
        if (!error) return;
        const pending = this.pending.get(id);
        if (!pending) return;
        this.pending.delete(id);
        clearTimeout(pending.timer);
        pending.reject(
          new SidecarError('backend_unavailable', `无法写入后端进程：${error.message}`),
        );
      });
    });

    return promise;
  }

  async stop(): Promise<void> {
    this.stopping = true;
    const child = this.child;
    if (!child) return;
    const pid = child.pid;
    this.log('stopping sidecar');
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(new SidecarError('backend_exited', '应用正在退出，请求已取消。'));
    }
    this.pending.clear();

    const exited = new Promise<void>((resolve) => {
      if (!this.child) {
        resolve();
        return;
      }
      child.once('exit', () => resolve());
      setTimeout(resolve, 3_000).unref?.();
    });

    try {
      child.stdin.end();
      child.kill();
    } catch {
      /* already gone */
    }

    await exited;
    if (this.child && this.child.pid) {
      killTree(this.child.pid);
    }
    this.child = null;
  }

  stopSync(): void {
    this.stopping = true;
    const pid = this.child?.pid;
    if (!pid) return;
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(new SidecarError('backend_exited', '应用已退出。'));
    }
    this.pending.clear();
    killTree(pid);
    this.child = null;
  }

  private consumeStdout(chunk: string): void {
    this.stdoutBuffer += chunk;
    if (this.stdoutBuffer.length > MAX_LINE_BYTES) {
      this.log('stdout buffer exceeded limit; dropping buffered protocol data');
      this.stdoutBuffer = '';
      return;
    }
    let index = this.stdoutBuffer.indexOf('\n');
    while (index >= 0) {
      const line = this.stdoutBuffer.slice(0, index).replace(/\r$/, '').trim();
      this.stdoutBuffer = this.stdoutBuffer.slice(index + 1);
      if (line) this.handleLine(line);
      index = this.stdoutBuffer.indexOf('\n');
    }
  }

  private consumeStderr(chunk: string): void {
    this.stderrBuffer += chunk;
    let index = this.stderrBuffer.indexOf('\n');
    while (index >= 0) {
      const line = this.stderrBuffer.slice(0, index).replace(/\r$/, '');
      this.stderrBuffer = this.stderrBuffer.slice(index + 1);
      if (line) this.recordStderr(line);
      index = this.stderrBuffer.indexOf('\n');
    }
  }

  private recordStderr(line: string): void {
    this.stderrRing.push(line);
    if (this.stderrRing.length > STDERR_RING_SIZE) this.stderrRing.shift();
    try {
      fs.appendFileSync(this.logPath, `${new Date().toISOString()} ${line}\n`, 'utf8');
    } catch {
      /* logging must not break the protocol */
    }
  }

  private handleLine(line: string): void {
    let message: RpcEnvelope;
    try {
      message = JSON.parse(line) as RpcEnvelope;
    } catch {
      this.log(`non-JSON stdout line ignored: ${line.slice(0, 200)}`);
      return;
    }

    if (message.method === 'progress') {
      const params = (message as { params?: Record<string, unknown> }).params;
      if (!params) return;
      const requestId = Number(params.request_id);
      const pending = this.pending.get(requestId);
      if (!pending?.onProgress) return;
      const stage = typeof params.stage === 'string' ? params.stage : 'working';
      const percent = Number(params.percent);
      if (!Number.isFinite(percent)) return;
      pending.onProgress({
        requestId: String(params.request_id),
        stage,
        percent: Math.max(0, Math.min(100, percent)),
      });
      return;
    }

    const id = Number(message.id);
    if (!Number.isInteger(id)) {
      this.log(`response without usable id ignored: ${line.slice(0, 200)}`);
      return;
    }
    const pending = this.pending.get(id);
    if (!pending) {
      this.log(`response for unknown request id=${id} ignored`);
      return;
    }
    this.pending.delete(id);
    clearTimeout(pending.timer);

    if (message.success === true) {
      pending.resolve(message.data);
      return;
    }
    const error = message.error;
    const code = typeof error?.code === 'string' ? error.code : 'internal_error';
    const text = typeof error?.message === 'string' ? error.message : '后端请求失败。';
    const detail = typeof error?.data === 'string' ? error.data : undefined;
    pending.reject(new SidecarError(code, text, detail));
  }

  private rejectAll(error: SidecarError): void {
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(error);
    }
    this.pending.clear();
  }

  private exitMessage(code: number | null, signal: NodeJS.Signals | null): string {
    const status = code === null ? `信号 ${signal ?? '未知'}` : `退出码 ${code}`;
    const tail = this.lastStderr;
    return `后端进程已退出（${status}）。${tail ? `\n最近日志：\n${tail}` : ''}`;
  }

  private log(message: string): void {
    try {
      fs.appendFileSync(
        path.join(this.config.logDirectory, 'sidecar.log'),
        `${new Date().toISOString()} ${message}\n`,
        'utf8',
      );
    } catch {
      /* ignore */
    }
  }
}

function killTree(pid: number): void {
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(pid), '/T', '/F'], {
      windowsHide: true,
      stdio: 'ignore',
    });
    return;
  }
  try {
    process.kill(-pid, 'SIGKILL');
  } catch {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      /* already gone */
    }
  }
}
