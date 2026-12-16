import { explicitClassificationMatches } from '../classification-match.mjs';
import { getCoursePuzzleLevel, selectCoursePuzzlesForSection } from '../course-puzzle-levels.mjs';

export const TACTICS_GROUPS = {
  '得子': ['捉双', '串打', '借将得子', '借杀得子', '闪击抽吃'],
  '位控与诱导': ['引离', '吸引', '诱着', '牵制', '堵塞', '拦截', '封锁', '困子', '困毙', '控制要道'],
  '调动与转换': ['弃子', '先弃后取', '战术兑子', '腾挪', '迂回', '顿挫', '解将还将', '解杀还杀']
};

export const TACTICS_CATEGORIES = {
  捉双: ['zhuoshuang', 'shuangchongweixie'],
  闪击抽吃: ['shanji', 'shanjiang'],
  顿挫: ['duncuo'],
  引离: ['yinli'],
  吸引: ['xiyin'],
  牵制: ['qianzhi'],
  拦截: ['lanjie'],
  封锁: ['fengsuo'],
  困子: ['kunzi'],
  弃子: ['qizi'],
  战术兑子: ['duizi'],
  解杀还杀: ['jiesha'],
  腾挪: ['tengnuo'],
  迂回: ['yuhui']
};

export const TACTICS_SOURCE_LABELS = {
  zhuoshuang: '捉双', shanjiang: '闪将', shanji: '闪击', duncuo: '顿挫',
  qianzhi: '牵制', lanjie: '拦截', yinli: '引离', xiyin: '吸引',
  kunzi: '困子', fengsuo: '封锁', jiesha: '解杀', tengnuo: '腾挪', yuhui: '迂回',
  shuangchongweixie: '双重威胁', duizi: '兑子', qizi: '弃子'
};

export function selectTacticsPuzzlesForSection(puzzles, section) {
  const selected = puzzles.filter(puzzle => Array.isArray(puzzle.lessonSections) && puzzle.lessonSections.length
    ? puzzle.lessonSections.includes(section)
    : selectCoursePuzzlesForSection([puzzle], section).length > 0);
  return selected.sort((first, second) => getCoursePuzzleLevel(first).localeCompare(getCoursePuzzleLevel(second)));
}

export function selectTacticsPuzzles(manifest, name, groupName) {
  const items = manifest.categories.flatMap(category => category.items.map(puzzle => ({ puzzle, family: category.family, category })));
  if (name === '待定') return items.filter(({ puzzle, family, category }) => family === 'tactics'
    && (puzzle.classificationPending || (!puzzle.classifications?.some(entry => entry.family === 'tactics')
      && !Object.values(TACTICS_CATEGORIES).flat().includes(category.key.split('/').at(-1)))))
    .map(({ puzzle }) => puzzle);
  const keys = TACTICS_CATEGORIES[name];
  const explicitlyMatches = puzzle => puzzle.classifications?.length
    ? puzzle.classifications.some(entry => entry.family === 'tactics'
      && entry.category === name && (!groupName || entry.group === groupName))
    : null;
  if (!keys) return items.filter(({ puzzle }) => explicitlyMatches(puzzle))
    .map(({ puzzle }) => puzzle);
  return items.filter(({ puzzle, family, category }) => (groupName
    ? explicitlyMatches(puzzle)
    : explicitClassificationMatches(puzzle, 'tactics', name))
    ?? (family === 'tactics' && keys.includes(category.key.split('/').at(-1)) && !puzzle.classificationPending))
    .map(({ puzzle }) => puzzle);
}
