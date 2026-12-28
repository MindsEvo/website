import { validatePosition } from './liberties-schema.mjs';
import { libertyDirectoryEntries, suicideDirectoryEntries } from './liberties-directory.mjs?v=tiger-04-1';
import { suicidePracticeGroups } from './suicide-practice-groups.mjs?v=tiger-04-1';

const types = ['demos', 'practices', 'quizzes'];
const positionFields = ['stones', 'positions', 'positionRef', 'records', 'explanations', 'anchor', 'corner', 'edge', 'turn'];

export function editorDirectoryEntries(bank, type, course, { includeDeleted = false } = {}) {
  const entries = bank[type] || [];
  const originalCount = entries.findIndex(entry => entry.editorGroup !== undefined);
  const count = originalCount < 0 ? entries.length : originalCount;
  const legacy = { ...bank, [type]: entries.slice(0, count) };
  const groups = suicidePracticeGroups.map((group, groupIndex) => ({
    ...group,
    examples: group.examples.filter((index, number) => index < count || !entries.slice(count).some(entry =>
      entry.editorGroup === `${type}:${groupIndex}` && entry.editorNumber === number + 1 && !entry.steps[0].editorDeleted))
  }));
  const items = course === 'suicide' ? suicideDirectoryEntries(legacy, type, groups)
    : libertyDirectoryEntries(legacy, type, course === 'liberties' || course === 'capture');
  const result = items.map(item => {
    const entry = entries[item.entryIndex];
    const special = course === 'suicide' && type === 'practices';
    const groupIndex = special
      ? suicidePracticeGroups.findIndex(group => group.examples.includes(item.entryIndex))
      : entry.editorLessonIndex ?? item.entryIndex;
    if (!Number.isSafeInteger(groupIndex) || groupIndex < 0) throw new Error('棋局分类与目录不匹配。');
    const groupLabel = special ? suicidePracticeGroups[groupIndex].label : entry.label;
    const number = special ? suicidePracticeGroups[groupIndex].examples.indexOf(item.entryIndex) + 1
      : entry.examples ? item.position.number ?? item.partIndex + 1 : entry.number ?? 1;
    const label = entry.editorLessonIndex === undefined ? item.label
      : `${String(groupIndex + 1).padStart(2, '0')}. ${item.label}`;
    return { ...item, label, group: `${type}:${groupIndex}`, groupLabel, number };
  });
  entries.slice(count).forEach((entry, offset) => {
    if (!entry.editorGroup || !Number.isSafeInteger(entry.editorNumber) || entry.editorNumber < 1
      || typeof entry.editorGroupLabel !== 'string' || !entry.editorGroupLabel.trim()) {
      throw new Error('新增棋局的分类或序号无效。');
    }
    const entryIndex = count + offset;
    const groupIndex = course === 'suicide' && type === 'practices'
      ? suicidePracticeGroups.findIndex((_, index) => entry.editorGroup === `${type}:${index}`) : -1;
    const label = groupIndex < 0 ? entry.label
      : `${String(groupIndex + 1).padStart(2, '0')}. ${entry.editorGroupLabel} · ${String(entry.editorNumber).padStart(2, '0')}. ${entry.label}`;
    const item = { label, entryIndex, partIndex: 0, position: entry.steps[0],
      group: entry.editorGroup, groupLabel: entry.editorGroupLabel, number: entry.editorNumber };
    const last = result.findLastIndex(existing => existing.group === item.group);
    if (last < 0) throw new Error('新增棋局的原分类不存在。');
    result.splice(last + 1, 0, item);
  });
  return result.filter(item => includeDeleted || !item.position.editorDeleted).map(item => {
    if (course !== 'suicide' || !['demos:2', 'practices:2'].includes(item.group)) return item;
    return {
      ...item,
      label: item.label.replace(/提子后可以落(?=$|-\d+(?:$| · )| · )/g, '可吃即可落'),
      groupLabel: item.groupLabel === '提子后可以落' ? '可吃即可落' : item.groupLabel
    };
  });
}

export function validateEditorBank(bank, course) {
  if (!bank || typeof bank !== 'object' || !Number.isSafeInteger(bank.revision) || bank.revision < 0) {
    throw new Error('编辑题库版本无效。');
  }
  for (const type of types) {
    const entries = bank[type] ?? (type === 'quizzes' ? [] : null);
    if (!Array.isArray(entries) || entries.length > 1000) throw new Error('编辑题库题目数量无效。');
    for (const entry of entries) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)
        || typeof entry.label !== 'string' || !entry.label.trim() || entry.label.length > 120) {
        throw new Error('编辑题库的题目名称无效。');
      }
      if (entry.editorLessonIndex !== undefined && (!Number.isSafeInteger(entry.editorLessonIndex)
        || entry.editorLessonIndex < 0 || entry.editorGroup !== undefined)) {
        throw new Error('棋局分类与目录不匹配。');
      }
      const positions = entry.steps || entry.examples || [entry];
      if (!Array.isArray(positions) || !positions.length || positions.length > 50) throw new Error('编辑棋局数量无效。');
      for (const part of positions) {
        if (part.editorDeleted !== undefined && (part.editorDeleted !== true
          || part.records !== undefined || part.explanations !== undefined || part.positionRef !== undefined
          || part.positions !== undefined || !Array.isArray(part.stones) || part.stones.length)) {
          throw new Error('已删除棋局的占位信息无效。');
        }
        const position = {};
        for (const field of positionFields) if (part[field] !== undefined) position[field] = part[field];
        validatePosition(position, '编辑棋局', false, false);
      }
    }
    const numbers = new Set();
    for (const item of editorDirectoryEntries(bank, type, course)) {
      if (!Number.isSafeInteger(item.number) || item.number < 1) throw new Error('棋局序号无效。');
      const key = `${item.group}\0${item.number}`;
      if (numbers.has(key)) throw new Error('同一分类的棋局序号不能重复。');
      numbers.add(key);
    }
  }
  return bank;
}

export function copyEditorPosition(part) {
  const copy = { label: '题目局面' };
  for (const field of ['stones', 'positions', 'anchor', 'corner', 'edge', 'turn']) {
    if (part[field] !== undefined) copy[field] = structuredClone(part[field]);
  }
  return copy;
}
