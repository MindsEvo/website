import { initEndgamePage } from '../endgame/endgame-page.mjs';
import { OPENING_ANNOTATIONS } from './opening-annotations.mjs';
import { OPENING_QUESTIONS } from './opening-questions.mjs';
import {
  OPENING_GROUPS, OPENING_SUBGROUPS, OPENING_THINKING_GROUPS, OPENING_ROOTS, OPENING_CATEGORIES,
  selectOpeningPuzzles, selectOpeningPuzzlesForSection
} from './opening-catalog.mjs';

initEndgamePage({
  classificationFamily: 'opening',
  groups: OPENING_GROUPS,
  subgroups: OPENING_SUBGROUPS,
  sectionGroups: {
    observation: OPENING_GROUPS,
    practice: OPENING_THINKING_GROUPS,
    quiz: OPENING_THINKING_GROUPS
  },
  quizQuestions: OPENING_QUESTIONS,
  sectionSubgroups: { observation: OPENING_SUBGROUPS },
  sectionLabels: { practice: '开局思维' },
  filterSectionPuzzles: selectOpeningPuzzlesForSection,
  categories: OPENING_CATEGORIES,
  roots: Object.fromEntries(OPENING_ROOTS.map(root => [root.name, root.id])),
  selectPuzzles: selectOpeningPuzzles,
  annotations: OPENING_ANNOTATIONS,
  label: '开局',
  audience: {
    student: '在知识库认识经典布局，在开局思维中观察六个主题的棋局示范，理解关键选择及其原因，并在实战中尝试。',
    parent: '开局知识库按布局体系组织，开局思维和问答按六个主题组织。课程以示范思路和注意点为主，鼓励在实战中灵活运用，而非记忆固定棋谱。'
  }
});
