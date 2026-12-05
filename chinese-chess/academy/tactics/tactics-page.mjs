import { initEndgamePage } from '../endgame/endgame-page.mjs';
import { TACTICS_GROUPS, TACTICS_CATEGORIES, selectTacticsPuzzles } from './tactics-catalog.mjs';
import { TACTICS_QUESTIONS } from './tactics-questions.mjs';

initEndgamePage({
  classificationFamily: 'tactics',
  groups: TACTICS_GROUPS,
  sectionGroups: { quiz: Object.fromEntries(Object.keys(TACTICS_QUESTIONS).map(group => [group, []])) },
  quizQuestions: TACTICS_QUESTIONS,
  categories: TACTICS_CATEGORIES,
  selectPuzzles: selectTacticsPuzzles
});
