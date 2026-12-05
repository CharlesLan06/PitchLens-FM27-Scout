import fs from 'node:fs';
import path from 'node:path';

type Level = 'debug' | 'info' | 'warn' | 'error';

/**
 * Minimal append-only logger.  Writes are synchronous so a crash still leaves
 * the useful lines on disk; the volume is low (IPC + sidecar stderr).
 */
export class FileLogger {
  private readonly filePath: string;

  constructor(private readonly directory: string, fileName = 'main.log') {
    fs.mkdirSync(directory, { recursive: true });
    this.filePath = path.join(directory, fileName);
  }

  get path(): string {
    return this.filePath;
  }

  log(level: Level, message: string): void {
    const line = `${new Date().toISOString()} [${level.toUpperCase()}] ${message}\n`;
    try {
      fs.appendFileSync(this.filePath, line, 'utf8');
    } catch {
      // Logging must never take the application down.
    }
    if (level === 'error') {
      console.error(message);
    } else if (level === 'warn') {
      console.warn(message);
    } else {
      console.log(message);
    }
  }

  debug(message: string): void {
    this.log('debug', message);
  }

  info(message: string): void {
    this.log('info', message);
  }

  warn(message: string): void {
    this.log('warn', message);
  }

  error(message: string): void {
    this.log('error', message);
  }
}
