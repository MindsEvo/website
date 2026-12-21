export function libertyExerciseName(label, index, level = 'L2', number = index + 1) {
  return `${label}-${String(number).padStart(2, '0')}-${level}`;
}

export function libertyExplanation(item, size) {
  if (item.explanations?.[size] !== undefined) return item.explanations[size];
  if (item.records?.[size]?.explanation) return item.records[size].explanation;
  return /^例子[^：]*：(.+)$/.exec(item.label || '')?.[1] || '';
}

export function libertyDirectoryEntries(bank, type, numbered = false, demoSteps = false) {
  if (type === 'demos') {
    if (demoSteps) {
      return bank.demos.flatMap((entry, entryIndex) => entry.steps.map((position, partIndex) => ({
        label: libertyExerciseName(entry.label, partIndex, 'L1'),
        entryIndex, partIndex, position
      })));
    }
    return bank.demos.map((entry, entryIndex) => ({
      label: numbered ? libertyExerciseName(entry.label, 0, 'L1') : entry.label,
      entryIndex, partIndex: 0, position: entry.steps[0]
    }));
  }
  if (type === 'practices') {
    return bank.practices.flatMap((entry, entryIndex) => entry.examples
      ? entry.examples.map((example, partIndex) => ({
        label: numbered ? libertyExerciseName(entry.label, partIndex, 'L2', example.number) : `${entry.label} · ${example.label}`,
        entryIndex, partIndex, position: example
      }))
      : [{ label: numbered ? libertyExerciseName(entry.label, 0, 'L2', entry.number) : entry.label, entryIndex, partIndex: 0, position: entry }]);
  }
  throw new Error('不支持的题库类型。');
}
