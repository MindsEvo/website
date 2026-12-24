import { suicidePracticeGroups } from './suicide-practice-groups.mjs?v=tiger-04-1';

export function libertyExerciseName(label, index, level = 'L2', number = index + 1) {
  return `${label}-${String(number).padStart(2, '0')}-${level}`;
}

export function libertyExplanation(item, size) {
  if (item.explanations?.[size] !== undefined) return item.explanations[size];
  if (item.records?.[size]?.explanation) return item.records[size].explanation;
  return /^例子[^：]*：(.+)$/.exec(item.label || '')?.[1] || '';
}

export function libertyDirectoryEntries(bank, type, numbered = false) {
  if (type === 'demos') {
    return bank.demos.map((entry, entryIndex) => ({
      label: numbered ? libertyExerciseName(entry.label, 0, 'L1') : entry.label,
      entryIndex, partIndex: 0, position: entry.steps[0]
    }));
  }

  if (type === 'practices') {
    return bank.practices.flatMap((entry, entryIndex) => entry.steps
      ? [{
        label: numbered ? libertyExerciseName(entry.label, 0, 'L2')
          : `${entry.label} · ${entry.steps[0].label || '题目局面'}`,
        entryIndex, partIndex: 0, position: entry.steps[0]
      }]
      : entry.examples
      ? entry.examples.map((example, partIndex) => ({
        label: numbered ? libertyExerciseName(entry.label, partIndex, 'L2', example.number) : `${entry.label} · ${example.label}`,
        entryIndex, partIndex, position: example
      }))
      : [{ label: numbered ? libertyExerciseName(entry.label, 0, 'L2', entry.number) : entry.label, entryIndex, partIndex: 0, position: entry }]);
  }
  if (type === 'quizzes') {
    return (bank.quizzes || []).flatMap((quiz, entryIndex) => {
      const position = quiz.steps?.[0] || quiz;
      return [{
        label: numbered ? libertyExerciseName(quiz.label, 0, 'L3')
          : `${quiz.label} · ${position.label || '题目局面'}`,
        entryIndex, partIndex: 0, position, turn: quiz.turn
      }];
    });
  }
  throw new Error('不支持的题库类型。');
}

export function suicideDirectoryEntries(bank, type, groups = suicidePracticeGroups) {
  const entries = libertyDirectoryEntries(bank, type);
  if (type !== 'practices') return entries;
  const byIndex = new Map(entries.map(entry => [entry.entryIndex, entry]));
  return groups.flatMap((group, groupIndex) => group.examples.map((entryIndex, exampleIndex) => {
    const entry = byIndex.get(entryIndex);
    if (!entry) throw new Error('禁入点练习目录与题库不匹配。');
    const number = String(groupIndex + 1).padStart(2, '0');
    const name = bank.practices[entryIndex].label;
    const label = group.examples.length === 1 ? `${number}. ${name}`
      : `${number}. ${group.label} · ${String(exampleIndex + 1).padStart(2, '0')}. ${name}`;
    return { ...entry, label };
  }));
}
