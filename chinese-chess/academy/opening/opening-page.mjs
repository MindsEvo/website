import { initEndgamePage } from '../endgame/endgame-page.mjs';
import { OPENING_ANNOTATIONS } from './opening-annotations.mjs';
import { OPENING_QUESTIONS } from './opening-questions.mjs';
import {
  OPENING_GROUPS, OPENING_SUBGROUPS, OPENING_THINKING_GROUPS, OPENING_ROOTS, OPENING_CATEGORIES,
  selectOpeningPuzzles
} from './opening-catalog.mjs';

initEndgamePage({
  classificationFamily: 'opening',
  groups: OPENING_GROUPS,
  subgroups: OPENING_SUBGROUPS,
  sectionGroups: { observation: OPENING_GROUPS, practice: OPENING_THINKING_GROUPS, quiz: OPENING_THINKING_GROUPS },
  quizQuestions: OPENING_QUESTIONS,
  sectionSubgroups: { observation: OPENING_SUBGROUPS },
  filterSectionPuzzles: (items, section) => items.filter(item => {
    const thinking = item.classifications?.some(entry => entry.family === 'opening' && entry.group in OPENING_THINKING_GROUPS);
    return section === 'practice' ? thinking : section === 'observation' && !thinking;
  }),
  categories: OPENING_CATEGORIES,
  roots: Object.fromEntries(OPENING_ROOTS.map(root => [root.name, root.id])),
  selectPuzzles: selectOpeningPuzzles,
  annotations: OPENING_ANNOTATIONS,
  label: '开局',
  audience: {
    student: '开局知识按炮、马、相、兵认识经典布局；开局思维围绕六大维度练习选择和判断，重在理解每一步的目的。',
    parent: '开局知识库沿用传统分类，开局思维与问答练习按照六大思维维度组织。课程不以棋谱步数衡量学习难度，强调思考而非记忆。'
  }
});
