/**
 * Error text hygiene.
 *
 * Sidecar failures arrive as raw Python tracebacks with absolute paths. Users
 * never see those: the UI renders `summary` only, while the full text goes to
 * the renderer log (and the sidecar already writes it to stderr).
 */

const TRACEBACK_MARKERS = ['Traceback (most recent call last)', 'File "', 'sqlalchemy.exc.', 'pysqlite2'];

/** Known backend failure modes worth translating instead of echoing a class name. */
const KNOWN_FAILURES: Array<[RegExp, string]> = [
  [/file is not a database/i, '数据库文件无法读取：文件不是有效的 SQLite 数据库。'],
  [/unable to open database file/i, '无法打开数据库文件，请确认路径存在且有写权限。'],
  [/database is locked/i, '数据库被其他进程占用，请关闭后重试。'],
  [/no such table/i, '数据库结构缺失，请重新初始化或重新导入。'],
  [/ModuleNotFoundError|ImportError/i, '后端依赖缺失，请查看日志确认运行环境。'],
];

export interface SanitizedError {
  /** Short, path-free sentence safe to render. */
  summary: string;
  /** Original text, for console.error only — never rendered. */
  technical: string;
}

function stripPaths(text: string): string {
  return text
    .replace(/[A-Za-z]:\\[^\s"',)]+/g, '<本地路径>')
    .replace(/(?:^|\s)\/(?:[\w.-]+\/)+[\w.-]+/g, ' <本地路径>')
    .replace(/\s{2,}/g, ' ');
}

export function sanitizeErrorMessage(raw: string, fallback = '操作失败，请重试；若持续出现，请查看日志。'): SanitizedError {
  const text = (raw ?? '').trim();
  if (!text) return { summary: fallback, technical: '' };

  if (TRACEBACK_MARKERS.some((marker) => text.includes(marker))) {
    for (const [pattern, friendly] of KNOWN_FAILURES) {
      if (pattern.test(text)) return { summary: friendly, technical: text };
    }

    const lastLine = text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .pop();
    const known = lastLine && /^(?:[\w.]+(?:Error|Exception))(?::\s*)?/.test(lastLine);
    // Drop module prefixes such as "sqlalchemy.exc." but keep the class name.
    const cleaned = known
      ? (lastLine as string).replace(/^[a-z_][\w.]*\.(?=[A-Z]\w*(?:Error|Exception))/, '')
      : '';
    return {
      summary: cleaned ? stripPaths(cleaned).slice(0, 220) : fallback,
      technical: text,
    };
  }

  const firstLine = text.split(/\r?\n/).find((line) => line.trim().length > 0) ?? fallback;
  return {
    summary: stripPaths(firstLine).trim().slice(0, 220) || fallback,
    technical: text,
  };
}
