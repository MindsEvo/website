// Static diagrams explain a tactical idea without inventing a recorded game.
export const TACTICS_ANNOTATIONS = {
  'tac_车捉双_L1-001': {
    staticPreview: true,
    expectedFen: '2b1ka3/4a4/4b4/c7p/9/9/1R6P/4B4/4A4/2BAK4 b - - 0 1',
    title: '捉双观察',
    intro: '先找红车和两个黑方目标：左侧黑炮与右侧黑卒。若轮到红方且局面不变，车八进三可以同时攻击它们。当前轮到黑方走棋，箭头表示可能的计划，不是已经走出的棋。',
    focus: { 0: [[6, 1], [3, 1], [3, 0], [3, 8]] },
    conceptArrows: { 0: [
      { from: [6, 1], to: [3, 1], tone: 'plan' },
      { from: [3, 1], to: [3, 0], tone: 'threat' },
      { from: [3, 1], to: [3, 8], tone: 'threat' }
    ] },
    showMoveArrows: false
  }
};
