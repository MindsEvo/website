import { initEndgamePage } from '../endgame/endgame-page.mjs';
import { ATTACKING_QUESTIONS } from './attacking-questions.mjs';
import {
  ATTACKING_GROUPS, ATTACKING_CATEGORIES, ATTACKING_ROOTS,
  selectAttackingPuzzles
} from './attacking-catalog.mjs';

initEndgamePage({
  classificationFamily: 'attacking',
  groups: ATTACKING_GROUPS,
  sectionGroups: { quiz: Object.fromEntries(Object.keys(ATTACKING_QUESTIONS).map(group => [group, []])) },
  quizQuestions: ATTACKING_QUESTIONS,
  categories: ATTACKING_CATEGORIES,
  roots: Object.fromEntries(ATTACKING_ROOTS.map(root => [root.name, root.id])),
  selectPuzzles: selectAttackingPuzzles,
  label: '杀法',
  audience: {
    student: '按将帅、车、马、炮、兵卒和综合杀法学习，观察典型局面与子力配合，再尝试走棋。',
    parent: '六类按主要子力和综合特点组织，部分杀法需要多子配合。鼓励孩子观察关键位置、说明棋子之间的关系，并比较不同变化。'
  }
});
