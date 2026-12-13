import { getCoursePuzzleLevel, selectCoursePuzzlesForSection } from '../course-puzzle-levels.mjs';

export const COMPREHENSIVE_GROUPS = { 综合运用: ['开局', '中局', '残局'] };

export function selectComprehensivePuzzles(manifest, phase) {
  return manifest.categories.flatMap(category => category.items).filter(puzzle =>
    puzzle.classifications?.some(entry => entry.family === 'comprehensive' && entry.category === phase));
}

export function selectComprehensivePuzzlesForSection(puzzles, section) {
  return puzzles.filter(puzzle => Array.isArray(puzzle.comprehensiveSections) && puzzle.comprehensiveSections.length
    ? puzzle.comprehensiveSections.includes(section)
    : selectCoursePuzzlesForSection([puzzle], section).length > 0)
    .sort((a, b) => getCoursePuzzleLevel(a).localeCompare(getCoursePuzzleLevel(b)));
}
