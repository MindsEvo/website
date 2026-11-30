// One-based half-moves. Arrows describe the displayed position, never a suggested game move.
const threat = (from, to) => ({ from, to, tone: 'threat' });
const defense = (from, to) => ({ from, to, tone: 'defense' });
const control = (from, to) => ({ from, to, tone: 'control' });

export const OPENING_THINKING_CONCEPTS = {
  // Initiative: central pressure, timely development, and rook activity.
  'oc_顺炮巡河车争先_L1-004': { 1: [threat([7, 4], [3, 4])], 3: [defense([7, 6], [6, 4])], 9: [control([5, 7], [2, 7])] },
  'oc_顺炮过河车争先_L1-005': { 1: [threat([7, 4], [3, 4])], 3: [defense([7, 6], [6, 4])], 9: [threat([3, 7], [3, 6])] },
  'oc_顺炮进七兵争先_L1-006': { 1: [threat([7, 4], [3, 4])], 3: [defense([7, 6], [6, 4])], 5: [control([9, 7], [5, 7])] },
  'oc_顺炮先仕稳先_L1-007': { 1: [threat([7, 4], [3, 4])], 3: [defense([7, 6], [6, 4])], 5: [control([9, 7], [5, 7])] },
  'oc_顺炮左边马争先_L1-008': { 1: [threat([7, 4], [3, 4])], 9: [defense([7, 0], [6, 2])], 13: [threat([3, 7], [3, 6])] },

  // Space: central points, occupied files, and opposing rook/cannon pressure.
  'oc_中炮巡河炮控点_L1-001': { 1: [threat([7, 4], [3, 4])], 2: [defense([2, 6], [3, 4])], 11: [control([8, 5], [5, 5])] },
  'oc_屏风马两头蛇争地_L1-002': { 1: [threat([7, 4], [3, 4])], 2: [defense([2, 6], [3, 4])], 7: [threat([3, 7], [2, 7])] },
  'oc_仙人指路侧翼空间_L1-003': { 6: [defense([2, 2], [3, 4])], 7: [control([9, 1], [5, 1])] },
  'oc_飞相过宫炮控线_L1-004': { 4: [defense([2, 6], [3, 4])], 9: [control([9, 7], [5, 7])] },
  'oc_中炮平炮兑车控线_L1-005': { 1: [threat([7, 4], [3, 4])], 2: [defense([2, 2], [3, 4])], 9: [threat([3, 7], [2, 7])] },

  // Coordination: horses protect central pawns while rooks and cannons share lines.
  'oc_巡河炮双马协同_L1-001': { 1: [threat([7, 4], [3, 4])], 7: [defense([7, 2], [6, 4])], 11: [control([8, 5], [5, 5])] },
  'oc_屏风马联动_L1-002': { 1: [threat([7, 4], [3, 4])], 2: [defense([2, 6], [3, 4])], 7: [threat([3, 7], [2, 7])] },
  'oc_仙人指路车炮配合_L1-003': { 10: [defense([2, 2], [3, 4])], 11: [defense([7, 2], [6, 4])], 15: [control([9, 1], [5, 1])] },
  'oc_飞相双马调度_L1-004': { 4: [defense([2, 6], [3, 4])], 7: [defense([7, 2], [6, 4])], 13: [control([9, 7], [5, 7])] },
  'oc_顺炮出子协同_L1-005': { 1: [threat([7, 4], [3, 4])], 3: [defense([7, 6], [6, 4])], 5: [control([9, 7], [5, 7])] },

  // Structure: compare defensive horse formations and the open rook files they support.
  'oc_左三步虎阵形_L1-001': { 1: [threat([7, 4], [3, 4])], 2: [defense([2, 6], [3, 4])], 7: [defense([7, 2], [6, 4])] },
  'oc_反宫马五六炮阵形_L1-002': { 1: [threat([7, 4], [3, 4])], 2: [defense([2, 2], [3, 4])], 3: [defense([7, 6], [6, 4])] },
  'oc_屏风马五六炮阵形_L1-003': { 1: [threat([7, 4], [3, 4])], 2: [defense([2, 6], [3, 4])], 13: [threat([3, 7], [2, 7])] },
  'oc_飞相过宫炮阵形_L1-004': { 3: [defense([7, 2], [6, 4])], 4: [defense([2, 6], [3, 4])], 11: [control([9, 7], [5, 7])] },
  'oc_仙人指路飞象阵形_L1-005': { 3: [threat([7, 4], [3, 4])], 5: [defense([7, 6], [6, 4])], 8: [defense([2, 2], [3, 4])] },

  // Safety: visible threats, pieces guarding the center, and exposed approach lines.
  'oc_巡河炮攻守风险_L1-001': { 1: [threat([7, 4], [3, 4])], 2: [defense([2, 6], [3, 4])], 11: [control([8, 5], [5, 5])] },
  'oc_反宫马防守风险_L1-002': { 1: [threat([7, 4], [3, 4])], 2: [defense([2, 2], [3, 4])], 7: [control([9, 7], [5, 7])] },
  'oc_顺炮横车侵入风险_L1-003': { 1: [threat([7, 4], [3, 4])], 3: [defense([7, 6], [6, 4])], 8: [control([1, 3], [4, 3])] },
  'oc_飞相车马风险_L1-004': { 4: [defense([2, 6], [3, 4])], 9: [defense([7, 2], [6, 4])], 10: [control([4, 7], [7, 7])] },
  'oc_仙人指路中兵风险_L1-005': { 3: [threat([7, 4], [3, 4])], 4: [defense([2, 2], [3, 4])], 5: [defense([7, 2], [6, 4])] },

  // Efficiency: the concrete return from developing a horse, cannon, or rook.
  'oc_顺炮边炮价值_L1-002': { 1: [threat([7, 4], [3, 4])], 3: [defense([7, 6], [6, 4])], 5: [control([9, 7], [5, 7])] },
  'oc_仙人指路兵车效率_L1-003': { 3: [threat([7, 4], [3, 4])], 5: [defense([7, 2], [6, 4])], 6: [control([0, 2], [2, 2])] },
  'oc_中炮兑子取舍_L1-004': { 1: [threat([7, 4], [3, 4])], 2: [defense([2, 2], [3, 4])], 9: [threat([3, 7], [2, 7])] },
  'oc_顺炮过河车代价_L1-005': { 1: [threat([7, 4], [3, 4])], 3: [defense([7, 6], [6, 4])], 9: [threat([3, 7], [3, 6])] }
};
