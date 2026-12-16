/**
 * Builds docs/screenshots/task-3c/INDEX.md and STATUS.json from the PNG files the
 * screenshot spec wrote.
 *
 * `before/` was the frozen pre-3C baseline. It was removed from the public repo
 * because one baseline error screenshot contained a local absolute path; the
 * current `after/` set is complete on its own. A handful of states were renamed
 * when the after set was restructured, so BEFORE_ALIAS maps an after state to
 * its baseline file name when a local baseline is present.
 *
 * Usage: node scripts/build-screenshot-index.mjs
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..', '..', '..');
const SHOT_ROOT = path.join(REPO_ROOT, 'docs', 'screenshots', 'task-3c');
const INDEX_PATH = path.join(SHOT_ROOT, 'INDEX.md');
const STATUS_PATH = path.join(SHOT_ROOT, 'STATUS.json');

const VIEWPORTS = ['1440x900', '1920x1080'];
const PAGES = [
  'Save Import',
  'Player Database',
  'Player Profile',
  'Comparison',
  'Comparison · 属性差距矩阵与位置评分',
  'Comparison · 雷达图',
  '通用状态',
];

/** after state name -> [page, 中文状态, 说明, 修复记录] */
const META = {
  'import-default': ['Save Import', '默认概览', '真实库单一导入的概览、数据质量口径与导入记录。', ''],
  'import-quality-panel': ['Save Import', '质量概览面板（组件）', '字段注册口径：4 张计数卡 + nation.name 聚合说明。', ''],
  'import-list-panel': ['Save Import', '导入记录面板（组件）', '导入记录列表，含当前选中的 ready 导入。', ''],
  'import-progress': ['Save Import', '导入中', '真实存档导入进行中的进度条、阶段流水线与空状态。', ''],
  'import-progress-panel': ['Save Import', '进度条（组件）', '进度百分比与 9 个阶段节点的流水线。', ''],
  'import-result': ['Save Import', '导入完成', '真实存档导入完成后的概览与记录列表。', ''],
  'database-default': ['Player Database', '默认列表', '42,347 名球员的虚拟化列表，默认按 CA 降序。', ''],
  'database-table': ['Player Database', '球员表（组件）', '表头、排序、列设置与虚拟化行。', ''],
  'database-filters': ['Player Database', '筛选面板（组件）', '关键词/俱乐部/国籍/年龄/CA/PA/位置筛选器。', ''],
  'database-filtered': ['Player Database', '关键词筛选后', '关键词 Haaland 应用筛选后的结果与分页文案。', ''],
  'database-paginated': ['Player Database', '分页', '翻到第 2 页后的分页控件与列表。', ''],
  'database-empty': ['Player Database', '空结果', '关键词无命中时的空状态，文案带上实际查询词。', '3C.3：空态文案按实际查询词生成，此前仍是“这个导入还没有球员”。'],
  'database-loading': ['Player Database', '加载骨架', '限速后暂停在骨架帧，记录统一加载组件。', '3C.3：统一为 PageLoading 组件，此前各页面重复实现骨架。'],
  'profile-verified': ['Player Profile', 'verified 球员', '真实库球员详情：CA/PA verified、52 属性按组展示。', ''],
  'profile-attributes-technical': ['Player Profile', '技术属性（组件）', '技术属性表：数值、分档条与字段状态徽章。', ''],
  'profile-attributes-mental': ['Player Profile', '精神属性（组件）', '精神属性表：数值、分档条与字段状态徽章。', ''],
  'profile-unconfirmed': ['Player Profile', 'unconfirmed CA/PA', '实验性演示导入球员：CA/PA 为 unconfirmed 徽章。', ''],
  'profile-missing': ['Player Profile', 'missing 属性', '演示球员 Demo Prospect：finishing 缺失显示占位符而非 0。', ''],
  'profile-attributes-missing': ['Player Profile', '缺失属性（组件）', '缺失属性在表格中的占位与状态标记。', ''],
  'comparison-empty': ['Comparison', '未选择球员', '比较页空状态：少于 2 人时的明确提示。', ''],
  'comparison-two': ['Comparison', '2 人比较', 'Haaland + Bellingham 的卡片、属性差距矩阵、雷达与位置/角色评分。', ''],
  'comparison-cards-two': ['Comparison', '已选卡片（2 人，组件）', '姓名两行不截断、CA/PA 横排、状态徽章不换行。', '3C.4：卡片改为自适应网格，姓名两行、CA/PA 横排。'],
  'comparison-six': ['Comparison', '6 人比较', '6 名球员满额比较，含已选卡片与图表。', '3C.4：卡片姓名与徽章不再截断/竖排。'],
  'comparison-cards-six': ['Comparison', '已选卡片（6 人，组件）', '6 人时卡片自适应换行，姓名与徽章保持可读。', '3C.4：修复截断与竖排换行。'],
  'comparison-preset-saved': ['Comparison', '方案已保存', '保存比较方案后的方案列表状态。', ''],
  'comparison-preset-bar': ['Comparison', '方案工具条（组件）', '保存/刷新/加载/删除比较方案的工具条。', ''],
  'comparison-missing': ['Comparison', '含缺失值（演示库）', 'Demo Prospect 参与比较：缺失属性显示占位并跳过异常维度。', ''],
  'comparison-unconfirmed': ['Comparison', '含 unconfirmed（演示库）', '实验性导入球员比较：CA/PA 未确认提示与矩阵徽章。', ''],
  'comparison-gapmatrix-light': ['Comparison · 属性差距矩阵与位置评分', '2 人比较 · 亮色', 'Haaland + Bellingham：属性差距矩阵与位置评分面板，旧色块热力图已从比较页移除。', '3B：区间条/哑铃矩阵替代色块热力图，默认展开五个分组。'],
  'comparison-gapmatrix-dark': ['Comparison · 属性差距矩阵与位置评分', '2 人比较 · 暗色', 'Haaland + Bellingham：属性差距矩阵与位置评分面板，旧色块热力图已从比较页移除。', '3B：区间条/哑铃矩阵替代色块热力图，默认展开五个分组。'],
  'gapmatrix-two-light': ['Comparison · 属性差距矩阵与位置评分', '属性差距矩阵 · 2 人 · 亮色', '原始属性 0–20 数值轴、球员形状+色+文字、行内最小/最大/均值/差距与键盘检查器。', '3B：后端返回分组、区间与统计；亮色示例。'],
  'gapmatrix-two-dark': ['Comparison · 属性差距矩阵与位置评分', '属性差距矩阵 · 2 人 · 暗色', '原始属性 0–20 数值轴、球员形状+色+文字、行内最小/最大/均值/差距与键盘检查器。', '3B：后端返回分组、区间与统计；暗色示例。'],
  'gapmatrix-missing-light': ['Comparison · 属性差距矩阵与位置评分', 'missing 不在轴 0 位 · 亮色', 'Demo Prospect 的 finishing 缺失：该球员不绘制标记，也不参与 min/max/mean；值列显示“— / 缺失”。', '3B：缺失与 N/A 独立处理。'],
  'gapmatrix-missing-dark': ['Comparison · 属性差距矩阵与位置评分', 'missing 不在轴 0 位 · 暗色', 'Demo Prospect 的 finishing 缺失：该球员不绘制标记，也不参与 min/max/mean；值列显示“— / 缺失”。', '3B：缺失与 N/A 独立处理。'],
  'gapmatrix-unconfirmed-light': ['Comparison · 属性差距矩阵与位置评分', 'unconfirmed 非颜色标记 · 亮色', '实验性导入球员的未确认属性使用虚线空心标记，并在图形与文字值旁标注“未确认”。', '3B：不依赖颜色区分验证状态。'],
  'gapmatrix-unconfirmed-dark': ['Comparison · 属性差距矩阵与位置评分', 'unconfirmed 非颜色标记 · 暗色', '实验性导入球员的未确认属性使用虚线空心标记，并在图形与文字值旁标注“未确认”。', '3B：不依赖颜色区分验证状态。'],
  'position-scores-light': ['Comparison · 属性差距矩阵与位置评分', '位置评分面板 · 亮色', '15 个位置的自建属性权重评分，显示已验证/未确认/无法计算计数与来源口径。', '3A：位置评分与角色评分语义分开，权重为 PitchLens 自建规则而非官方评分。'],
  'position-scores-dark': ['Comparison · 属性差距矩阵与位置评分', '位置评分面板 · 暗色', '15 个位置的自建属性权重评分，显示已验证/未确认/无法计算计数与来源口径。', '3A：位置评分与角色评分语义分开，权重为 PitchLens 自建规则而非官方评分。'],
  'radar-two-panel': ['Comparison · 雷达图', '雷达面板', '维度说明、跳过维度提示与图例。', ''],
  'radar-two': ['Comparison · 雷达图', '2 人雷达图（组件）', '12 个维度、每名球员一条系列。', ''],
  'radar-six': ['Comparison · 雷达图', '6 人雷达图（组件）', '6 条系列叠加的雷达图。', ''],
  'state-empty-import': ['通用状态', '空库：导入空态', '全新数据库首屏：空状态卡与“导入第一个存档”。', '3C.3：空态统一为 EmptyState 组件。'],
  'state-error': ['通用状态', '侧车启动失败', '数据库文件损坏时后端退出：只显示可读摘要与重试。', '3C.3：不再向用户展示 Python 堆栈与绝对路径，堆栈仅写日志/stderr。'],
  'state-error-panel': ['通用状态', '错误面板（组件）', '错误摘要 + 日志提示 + 重试按钮。', '3C.3：新增 testid 与“详细堆栈不会展示给用户”说明。'],
};

/** after state -> before baseline file base name (only where renamed) */
const BEFORE_ALIAS = {
  'radar-two': 'comparison-radar-two',
  'state-error': 'global-error',
  'state-empty-import': 'import-empty',
};

function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function parseName(file) {
  const match = /^(.+)-(1440x900|1920x1080)\.png$/.exec(file);
  return match ? { base: match[1], viewport: match[2] } : null;
}

function collect(phase) {
  const dir = path.join(SHOT_ROOT, phase);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((file) => file.endsWith('.png'))
    .sort()
    .map((file) => {
      const parsed = parseName(file);
      const buffer = fs.readFileSync(path.join(dir, file));
      return {
        file,
        phase,
        base: parsed?.base ?? file,
        viewport: parsed?.viewport ?? null,
        bytes: buffer.length,
        sha256: sha256(buffer),
      };
    });
}

function byViewport(entries) {
  return {
    '1440x900': entries.find((entry) => entry.viewport === '1440x900') ?? null,
    '1920x1080': entries.find((entry) => entry.viewport === '1920x1080') ?? null,
  };
}

function link(entry, phase) {
  return entry ? `[${entry.file}](${phase}/${encodeURIComponent(entry.file)})` : '—';
}

function main() {
  const before = collect('before');
  const after = collect('after');
  const afterBases = [...new Set(after.map((entry) => entry.base))].sort((a, b) => {
    const pa = PAGES.indexOf(META[a]?.[0] ?? '');
    const pb = PAGES.indexOf(META[b]?.[0] ?? '');
    return pa === pb ? a.localeCompare(b) : pa - pb;
  });

  const rows = afterBases.map((base) => {
    const meta = META[base] ?? ['未分类', base, '', ''];
    const beforeBase = BEFORE_ALIAS[base] ?? base;
    const beforeShots = byViewport(before.filter((entry) => entry.base === beforeBase));
    const afterShots = byViewport(after.filter((entry) => entry.base === base));
    const paired = Boolean(beforeShots['1440x900'] || beforeShots['1920x1080']);
    const status = paired ? 'fixed' : before.length > 0 ? 'new' : 'after';
    return {
      base,
      page: meta[0],
      state: meta[1],
      description: meta[2],
      note: meta[3],
      status,
      before: beforeShots,
      after: afterShots,
    };
  });

  const fixed = rows.filter((row) => row.status === 'fixed').length;
  const added = rows.filter((row) => row.status === 'new').length;
  const afterOnly = rows.filter((row) => row.status === 'after').length;

  const lines = [];
  lines.push('# Task 3C 截图索引');
  lines.push('');
  lines.push(
    '由 `apps/desktop/scripts/build-screenshot-index.mjs` 从 `after/` 的 PNG 自动生成（含每张图的 sha256，见 `STATUS.json`）。',
  );
  lines.push('');
  lines.push(
    '> 历史 `before/` 基线因其中一张错误截图包含本机绝对路径，已从公开仓库移除（本地备份保留）；本索引只列 `after/` 当前构建截图。',
  );
  lines.push('');
  lines.push('## 固定条件');
  lines.push('');
  lines.push('| 项 | 固定值 |');
  lines.push('| --- | --- |');
  lines.push(
    '| 数据源 | `backend/var/real.db`（导入 `9bf0b126-e706-49e9-b4b4-28be7d0eca1c`，42,347 球员）；演示库 `backend/var/demo-desktop.db`（`demo-experimental-import` / `demo-known-import`） |',
  );
  lines.push('| viewport | `1440x900` 与 `1920x1080`，CDP 设备指标覆盖、CSS 像素截图，逐张校验尺寸 |');
  lines.push(
    '| 生成命令 | `SHOT_PHASE=after pnpm exec playwright test --project=screenshots`；分块用 `SHOT_PAGES=gapmatrix,radar` |',
  );
  lines.push('| 冻结规则 | `before/` 已因隐私原因移除；`after/` 每次重跑按页面前缀裁剪 |');
  lines.push(
    `| 文件数 | after ${afterBases.length} 个状态 × 2 viewport = ${after.length} 张 |`,
  );
  lines.push('');
  lines.push('## 状态标记');
  lines.push('');
  lines.push('- `fixed`：before 中记录的视觉/交互问题已在 after 修复，成对给出。');
  lines.push('- `new`：after 新增的组件级或状态级截图，改造前未单独截取。');
  lines.push('- `after`：历史 before 基线已移除，仅保留当前构建截图。');
  lines.push('- 备注列写明 3C.1–3C.4 中对应的改动；未标注的为“外观统一，无结构变化”。');
  lines.push('');

  for (const page of PAGES) {
    const pageRows = rows.filter((row) => row.page === page);
    if (pageRows.length === 0) continue;
    lines.push(`## ${page}`);
    lines.push('');
    lines.push('| 状态 | viewport | before | after | 说明 | 状态 · 备注 |');
    lines.push('| --- | --- | --- | --- | --- | --- |');
    for (const row of pageRows) {
      for (const viewport of VIEWPORTS) {
        lines.push(
          `| ${row.state} | ${viewport} | ${link(row.before[viewport], 'before')} | ${link(
            row.after[viewport],
            'after',
          )} | ${row.description} | ${row.status}${row.note ? ` · ${row.note}` : ''} |`,
        );
      }
    }
    lines.push('');
  }

  lines.push('## 已知限制');
  lines.push('');
  lines.push(
    '- 空库时侧边栏的“球员库/球员比较”入口为禁用状态，因此这两页没有“无导入”的空态截图；其空态分别由关键词无命中（`database-empty`）与未选择球员（`comparison-empty`）覆盖。',
  );
  lines.push(
    '- 未确认属性只在演示库的 800001（`Aaron Anchor`）上构造（`finishing` / `passing`），用于验证哑铃矩阵的虚线空心标记与图例/检查器文字。',
  );
  lines.push(
    '- 旧色块热力图的组件与截图已移除；本索引只列出当前属性差距矩阵、位置评分与其余界面截图。',
  );
  lines.push('');

  fs.writeFileSync(INDEX_PATH, `${lines.join('\n')}\n`, 'utf8');

  const status = {
    version: 3,
    task: '3C',
    generatedAt: new Date().toISOString(),
    spec: 'apps/desktop/tests/screenshots.spec.ts',
    command: {
      before: 'SHOT_PHASE=before pnpm exec playwright test --project=screenshots',
      after: 'SHOT_PHASE=after pnpm exec playwright test --project=screenshots',
      chunked: 'SHOT_PHASE=after SHOT_PAGES=gapmatrix,radar pnpm exec playwright test --project=screenshots',
    },
    dataSources: {
      real: 'backend/var/real.db (import 9bf0b126-e706-49e9-b4b4-28be7d0eca1c)',
      demo: 'backend/var/demo-desktop.db (demo-experimental-import, demo-known-import)',
    },
    viewports: VIEWPORTS,
    summary: {
      beforeStates: new Set(before.map((entry) => entry.base)).size,
      afterStates: afterBases.length,
      beforeFiles: before.length,
      afterFiles: after.length,
      fixed,
      new: added,
      afterOnly,
    },
    pairs: rows.map((row) => ({
      base: row.base,
      page: row.page,
      state: row.state,
      status: row.status,
      before: [row.before['1440x900']?.file, row.before['1920x1080']?.file].filter(Boolean),
      after: [row.after['1440x900']?.file, row.after['1920x1080']?.file].filter(Boolean),
      note: row.note,
    })),
    files: [...before, ...after].map((entry) => ({
      file: entry.file,
      phase: entry.phase,
      viewport: entry.viewport,
      bytes: entry.bytes,
      sha256: entry.sha256,
    })),
  };
  fs.writeFileSync(STATUS_PATH, `${JSON.stringify(status, null, 2)}\n`, 'utf8');

  console.log(
    `index: ${INDEX_PATH}\nstatus: ${STATUS_PATH}\nbefore=${before.length} after=${after.length} fixed=${fixed} new=${added} afterOnly=${afterOnly}`,
  );
}

main();
