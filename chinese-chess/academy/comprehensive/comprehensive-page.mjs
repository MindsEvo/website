import { initEndgamePage } from '../endgame/endgame-page.mjs';
import { COMPREHENSIVE_GROUPS, selectComprehensivePuzzles, selectComprehensivePuzzlesForSection } from './comprehensive-catalog.mjs';

const phases = { 开局: [], 中局: [], 残局: [] };
const questions = {
  开局: [{ id: 'opening-1', text: '开局中发现一次战术机会，首先还应检查什么？', options: ['只看能否得子', '检查出子、将帅安全和对方的应对', '不必考虑后续发展', '只计算第一步'], answer: 1, explanation: '战术收益需要结合双方发展、将帅安全和对方的应对一起判断。' }],
  中局: [{ id: 'middlegame-1', text: '一个组合先引离守子，再攻击目标。计算时应该注意什么？', options: ['只看目标价值', '假定对方一定接受诱着', '检查每一步的目的和对方可能的应对', '忽略自己的防守'], answer: 2, explanation: '组合的每一步都需要成立，也要考虑对方拒绝诱着或寻找反击。' }],
  残局: [{ id: 'endgame-1', text: '残局中准备弃子争取进兵，如何判断组合是否可行？', options: ['只看能否弃子', '计算双方应对及兵能否安全推进', '兵一过河就一定能获胜', '不必考虑对方将帅'], answer: 1, explanation: '需要计算子力配合、双方将帅位置和对方防守，确认后续收益。' }]
};

initEndgamePage({
  classificationFamily: 'comprehensive',
  flatGroups: true,
  groups: COMPREHENSIVE_GROUPS,
  sectionGroups: { observation: phases, practice: phases, quiz: { 开局: [], 中局: [], 残局: [] } },
  quizQuestions: questions,
  categories: {},
  selectPuzzles: selectComprehensivePuzzles,
  filterSectionPuzzles: selectComprehensivePuzzlesForSection,
  label: '综合',
  audience: {
    student: '观察开局、中局和残局中的组合，想一想每一步怎样为下一步创造条件。',
    parent: '鼓励孩子说明每一步的目的，并考虑对方不同的应对；综合案例可由编辑者逐步整理。'
  }
});
