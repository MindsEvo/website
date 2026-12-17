import { getCoursePuzzleLevel } from '../academy/course-puzzle-levels.mjs';

const LEVELS = new Set(['L1', 'L2', 'L3']);

export async function resolvePuzzleLevels(manifest, base, fetchFile = fetch) {
  const levels = new Map();
  const errors = [];
  await Promise.all(manifest.categories.flatMap(category => category.items.map(async item => {
    let level = getCoursePuzzleLevel(item, category.level);
    if (!LEVELS.has(level)) level = item.difficulty;
    if (!LEVELS.has(level) && item.metadata) {
      try {
        const response = await fetchFile(new URL(item.metadata, base), { cache: 'no-store' });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const metadata = await response.json();
        level = metadata.metadata?.difficulty;
      } catch (error) {
        errors.push(`${item.id}：${error.message}`);
      }
    }
    levels.set(item.id, LEVELS.has(level) ? level : '未分级');
  })));
  return { levels, errors };
}

export function summarizeBank(manifest, entries, levels) {
  const ids = new Set(manifest.categories.flatMap(category => category.items.map(item => item.id)));
  const visible = new Set();
  const families = new Map();
  const rows = new Map();
  for (const { id, family, category } of entries) {
    if (!ids.has(id)) throw new Error(`目录包含未知棋局：${id}`);
    visible.add(id);
    if (!families.has(family)) families.set(family, new Set());
    families.get(family).add(id);
    const level = levels.get(id) || '未分级';
    const key = JSON.stringify([family, category, level]);
    if (!rows.has(key)) rows.set(key, { family, category, level, ids: new Set() });
    rows.get(key).ids.add(id);
  }
  return {
    total: ids.size,
    unlisted: [...ids].filter(id => !visible.has(id)),
    counts: new Map([...families].map(([family, items]) => [family, items.size])),
    rows: [...rows.values()].map(({ ids: items, ...row }) => ({ ...row, count: items.size }))
  };
}
