import { explicitClassificationMatches } from '../classification-match.mjs';

export const OPENING_GROUPS = {
  炮类: ['中炮', '顺炮', '列炮'],
  马类: ['屏风马', '反宫马', '起马局', '单提马', '边马'],
  象类: ['飞相对中炮', '飞相对士角炮', '飞相对过宫炮', '飞相对进马', '飞相对挺卒', '飞相对飞象'],
  兵类: ['仙人指路', '对兵局'],
  特色: ['龟背炮', '士角炮', '过宫炮'],
  冷门: ['鸳鸯炮', '铁滑车', '九尾龟']
};

export const OPENING_SUBGROUPS = {
  仙人指路: ['仙人指路对中炮', '仙人指路对卒底炮', '仙人指路对飞象', '仙人指路对进马', '仙人指路对士角炮', '仙人指路对过宫炮'],
  对兵局: ['对兵互进右马', '对兵转兵底炮', '对兵转中炮', '对兵飞相'],
  中炮: ['中炮对屏风马', '中炮盘头马', '中炮对反宫马', '中炮对单提马', '五路炮体系'],
  五路炮体系: ['五六炮', '五七炮', '五八炮', '五九炮'],
  顺炮: ['顺炮直车对横车', '顺炮横车对直车'],
  列炮: ['大列手炮', '小列手炮'],
  五六炮: ['五六炮对屏风马', '五六炮对反宫马'],
  五七炮: ['五七炮对屏风马', '五七炮对屏风马黑右直车'],
  屏风马: ['屏风马对中炮', '屏风马对飞相'],
  反宫马: ['反宫马对中炮', '反宫马对起马'],
  单提马: ['单提马对中炮'],
  起马局: ['起马局（正马）'],
  边马: ['边马局（偏马）'],
  过宫炮: ['过宫炮对中炮', '过宫炮对起马'],
  士角炮: ['士角炮对中炮', '士角炮对飞相'],
  龟背炮: ['龟背炮对中炮']
};

export const OPENING_THINKING_GROUPS = {
  '主动权与先手意识': ['基础思维'],
  '中央控制与空间意识': ['基础思维'],
  '子力发展与协调': ['基础思维'],
  '结构与布局意识': ['基础思维'],
  '安全与风险控制': ['基础思维'],
  '效率与价值判断': ['基础思维']
};

export const OPENING_KNOWLEDGE_CATEGORIES = Object.fromEntries(
  Object.entries(OPENING_GROUPS).map(([group, types]) =>
    [group, types.flatMap(type => OPENING_SUBGROUPS[type] || [type])])
);
OPENING_KNOWLEDGE_CATEGORIES.炮类.push('五六炮对屏风马', '五六炮对反宫马');

export const OPENING_ROOTS = [
  { id: 'cc.opening.central.screen', name: '中炮对屏风马', knowledge: '中炮进攻与双马稳健防守；屏风马不是顺炮。', puzzles: ['oc_待定中炮对屏风马棋局_L1-003'] },
  { id: 'cc.opening.central.pantou', name: '中炮盘头马', knowledge: '从实战中观察中兵挺进、双马向中腹集结与车炮争先的联系。', puzzles: [] },
  { id: 'cc.opening.central.palcorner', name: '中炮对反宫马', knowledge: '中炮进攻与反宫马防守反击；反宫马不是列手炮。', puzzles: [] },
  { id: 'cc.opening.central.singlehorse', name: '中炮对单提马', knowledge: '认识单提马阵形与中炮的攻防关系。', puzzles: [] },
  { id: 'cc.opening.first.horse', name: '起马局（正马）', knowledge: '先出正马，观察对方应着再转换阵形。', puzzles: ['oc_qima_orthodox_001', 'oc_qima_orthodox_002', 'oc_qima_orthodox_003'] },
  { id: 'cc.opening.first.edgehorse', name: '边马局（偏马）', knowledge: '从边路出马，比较正马与边马的活动空间。', puzzles: ['oc_bianma_001', 'oc_bianma_002', 'oc_bianma_003'] },
  { id: 'cc.opening.first.fairypawn.central', name: '仙人指路对中炮', knowledge: '先挺兵试探，观察后手架中炮时的中央争夺与攻守转换。', puzzles: ['oc_fairypawn_central_001', 'oc_fairypawn_central_002', 'oc_fairypawn_central_003'] },
  { id: 'cc.opening.first.fairypawn.pawncannon', name: '仙人指路对卒底炮', knowledge: '观察卒底炮针对挺兵的牵制，以及双方子力协调。', puzzles: ['oc_fairypawn_pawncannon_001', 'oc_fairypawn_pawncannon_002', 'oc_fairypawn_pawncannon_003'] },
  { id: 'cc.opening.first.fairypawn.elephant', name: '仙人指路对飞象', knowledge: '先挺兵对飞象守中，比较转中炮、兵卒交换与车马争先。', puzzles: ['oc_仙人指路对飞象_L1-001', 'oc_仙人指路车炮配合经典_L1-002', 'oc_仙人指路侧翼空间经典_L1-003'] },
  { id: 'cc.opening.first.fairypawn.horse', name: '仙人指路对进马', knowledge: '观察后手进马时双方的出子速度与布局主动权。', puzzles: ['oc_fairypawn_horse_001', 'oc_fairypawn_horse_002', 'oc_fairypawn_horse_003'] },
  { id: 'cc.opening.first.fairypawn.advisor', name: '仙人指路对士角炮', knowledge: '比较士角炮应对挺兵时的炮位选择与灵活布阵。', puzzles: [] },
  { id: 'cc.opening.first.fairypawn.palace', name: '仙人指路对过宫炮', knowledge: '观察过宫炮应对挺兵时的横向调动和阵形转换。', puzzles: ['oc_fairypawn_palace_001', 'oc_fairypawn_palace_002', 'oc_fairypawn_palace_003'] },
  { id: 'cc.opening.first.counterpawn.horse', name: '对兵互进右马', knowledge: '双方挺兵后互进右马，观察出子次序与阵形协调。', puzzles: ['oc_duibing_horse_001', 'oc_duibing_horse_002', 'oc_duibing_horse_003'] },
  { id: 'cc.opening.first.counterpawn.pawncannon', name: '对兵转兵底炮', knowledge: '双方挺兵试探后转兵底炮，比较炮兵配合与反击路线。', puzzles: ['oc_duibing_pawncannon_001', 'oc_duibing_pawncannon_002', 'oc_duibing_pawncannon_003'] },
  { id: 'cc.opening.first.counterpawn.central', name: '对兵转中炮', knowledge: '双方先挺兵卒，再架中炮争夺中路，观察车马炮的后续发展。', puzzles: ['oc_duibing_wang_shang_001', 'oc_duibing_xie_zhang_002', 'oc_duibing_zhu_tao_003'] },
  { id: 'cc.opening.first.counterpawn.elephant', name: '对兵飞相', knowledge: '双方挺兵后飞相稳固阵形，比较后续子力部署。', puzzles: ['oc_duibing_elephant_001', 'oc_duibing_elephant_002', 'oc_duibing_elephant_003'] },
  { id: 'cc.opening.first.edgepawn', name: '九尾龟', knowledge: '兵一进一或兵九进一，观察边路空间。', puzzles: [] },
  { id: 'cc.opening.elephant.central', name: '飞相对中炮', knowledge: '先手飞相对后手中炮，观察缓攻布局与中路防守反击。', puzzles: ['oc_feixiang_007', 'oc_feixiang_008', 'oc_feixiang_009'] },
  { id: 'cc.opening.elephant.advisor', name: '飞相对士角炮', knowledge: '飞相对士角炮，比较子力部署与结构选择。', puzzles: ['oc_feixiang_010', 'oc_feixiang_011', 'oc_feixiang_012'] },
  { id: 'cc.opening.elephant.palace', name: '飞相对过宫炮', knowledge: '飞相对过宫炮，不同炮型之间的布局较量。', puzzles: ['oc_feixiang_013', 'oc_feixiang_014', 'oc_feixiang_015'] },
  { id: 'cc.opening.elephant.horse', name: '飞相对进马', knowledge: '飞相对进马，观察子力发展与布局协调。', puzzles: ['oc_feixiang_003', 'oc_feixiang_004', 'oc_feixiang_005'] },
  { id: 'cc.opening.elephant.pawn', name: '飞相对挺卒', knowledge: '飞相对挺卒，空间争夺与主动权的较量。', puzzles: ['oc_feixiang_016', 'oc_feixiang_017', 'oc_feixiang_018'] },
  { id: 'cc.opening.elephant.mirror', name: '飞相对飞象', knowledge: '双方互飞相（象），比较结构与布局选择。', puzzles: ['oc_feixiang_001', 'oc_feixiang_002', 'oc_feixiang_006'] },
  { id: 'cc.opening.screen.central', name: '屏风马对中炮', knowledge: '从后手视角观察双马防守与反击。', puzzles: ['oc_pingfeng_central_001', 'oc_pingfeng_central_002', 'oc_pingfeng_central_003'] },
  { id: 'cc.opening.screen.elephant', name: '屏风马对飞相', knowledge: '比较屏风马与飞相阵形的出子顺序。', puzzles: ['oc_pingfeng_elephant_001', 'oc_pingfeng_elephant_002', 'oc_pingfeng_elephant_003'] },
  { id: 'cc.opening.palcorner.central', name: '反宫马对中炮', knowledge: '从后手视角观察反宫马的防守转换。', puzzles: ['oc_fangong_central_001', 'oc_fangong_central_002', 'oc_fangong_central_003'] },
  { id: 'cc.opening.palcorner.horse', name: '反宫马对起马', knowledge: '观察反宫马与起马局的阵形变化。', puzzles: ['oc_fangong_horse_001', 'oc_fangong_horse_002', 'oc_fangong_horse_003'] },
  { id: 'cc.opening.singlehorse.central', name: '单提马对中炮', knowledge: '从后手视角观察一正一边的单提马布局、横车调度与中炮攻防。', puzzles: ['oc_中炮单提马炮车争先_L1-008', 'oc_中炮单提马横车进退_L1-009', 'oc_中炮单提马横车进攻_L1-011'] },
  { id: 'cc.opening.same.directcross', name: '顺炮直车对横车', knowledge: '双方同向中炮；先手直车与后手横车的争先。', puzzles: [] },
  { id: 'cc.opening.same.crossdirect', name: '顺炮横车对直车', knowledge: '双方同向中炮；先手横车与后手直车的争先。', puzzles: [] },
  { id: 'cc.opening.opposite.large', name: '大列手炮', knowledge: '双方异向中炮，认识大列手炮的阵形特点。', puzzles: [] },
  { id: 'cc.opening.opposite.small', name: '小列手炮', knowledge: '比较小列手炮与大列手炮的出子差异。', puzzles: [] },
  { id: 'cc.opening.fivesix.screen', name: '五六炮对屏风马', knowledge: '五路中炮与六路侧炮协同，对抗屏风马双正马的中央防守。', puzzles: [] },
  { id: 'cc.opening.fivesix.palcorner', name: '五六炮对反宫马', knowledge: '观察五六炮如何与反宫马的双马和过宫炮争夺中路及肋道。', puzzles: [] },
  { id: 'cc.opening.fiveseven.screen', name: '五七炮对屏风马', knowledge: '五路中炮配合七路侧炮，比较边马出动与屏风马的攻防。', puzzles: [] },
  { id: 'cc.opening.fiveseven.directrook', name: '五七炮对屏风马黑右直车', knowledge: '观察屏风马进七卒、黑右直车与红方五七炮的争线转换。', puzzles: [] },
  { id: 'cc.opening.fiveeight.screen', name: '五八炮', knowledge: '红方中炮配八路炮（五八炮）；本课选自对反宫马的实战，观察炮八进四过河与叠中炮的攻守。', puzzles: ['oc_五八炮对反宫马景学义_L1-001', 'oc_五八炮对反宫马章文彤_L1-002', 'oc_五八炮对反宫马李首谦_L1-003'] },
  { id: 'cc.opening.fivenine.screen', name: '五九炮', knowledge: '红方中炮配九路炮（五九炮）；本课选自对屏风马的实战，观察过河车与平炮兑车的攻守。', puzzles: ['oc_五九炮对屏风马朱琮思_L1-001', 'oc_五九炮对屏风马许文学_L1-002', 'oc_五九炮对屏风马喻之生_L1-003'] },
  { id: 'cc.opening.palace.central', name: '过宫炮对中炮', knowledge: '观察过宫炮与中炮的阵形关系。', puzzles: [] },
  { id: 'cc.opening.palace.horse', name: '过宫炮对起马', knowledge: '观察过宫炮与起马局的布局转换。', puzzles: [] },
  { id: 'cc.opening.advisor.central', name: '士角炮对中炮', knowledge: '观察士角炮的支援线路与中炮的中路压力。', puzzles: [] },
  { id: 'cc.opening.advisor.elephant', name: '士角炮对飞相', knowledge: '比较士角炮与飞相的灵活布阵。', puzzles: [] },
  { id: 'cc.opening.duck.central', name: '鸳鸯炮对中炮', knowledge: '观察鸳鸯炮的双炮配置与中路防守。', puzzles: ['oc_yuanyang_central_001', 'oc_yuanyang_central_002', 'oc_yuanyang_central_003'] },
  { id: 'cc.opening.turtle.central', name: '龟背炮对中炮', knowledge: '观察龟背炮的防守配置与中炮进攻。', puzzles: ['oc_guibei_central_001', 'oc_guibei_central_002', 'oc_guibei_central_003'] },
  { id: 'cc.opening.rare.duck', name: '鸳鸯炮', knowledge: '黑方双炮集结一翼防守反击的冷门后手布局；按子分类匹配，观察鸳鸯炮对中炮的攻守转换。', puzzles: [] },
  { id: 'cc.opening.rare.ironcar', name: '铁滑车', knowledge: '弃右马抢出直车的冷门开局；按子分类匹配，观察弃子抢先后的车炮调度与攻守代价。', puzzles: [] },
];

export const OPENING_CATEGORIES = Object.fromEntries(OPENING_ROOTS.map(root => [root.name, root.puzzles]));

export function selectOpeningPuzzlesForSection(items, section) {
  return items.filter(item => {
    const thinking = item.classifications?.some(entry => entry.family === 'opening' && entry.group in OPENING_THINKING_GROUPS);
    return item.lessonSections?.length
      ? item.lessonSections.includes(section)
      : section === 'practice' ? thinking : section === 'observation' && !thinking;
  });
}

export function selectOpeningPuzzles(manifest, name, groupName) {
  const items = manifest.categories.flatMap(category => category.items.map(puzzle => ({ puzzle, family: category.family })));
  if (name === '待定') return items.filter(({ puzzle, family }) => explicitClassificationMatches(puzzle, 'opening', name)
    ?? (family === 'opening' && (puzzle.namingPending || puzzle.classificationPending))).map(entry => entry.puzzle);
  const root = OPENING_ROOTS.find(root => root.name === name);
  const explicitlyMatches = puzzle => puzzle.classifications?.some(entry => entry.family === 'opening'
    && entry.category === name && (root || !groupName || entry.group === groupName));
  if (!root) return items.filter(({ puzzle }) => explicitlyMatches(puzzle))
    .map(entry => entry.puzzle);
  return items.filter(({ puzzle, family }) => explicitlyMatches(puzzle) ||
    (family === 'opening' && !puzzle.classifications?.length
      && root.puzzles.some(id => puzzle.id === id || puzzle.previousIds?.includes(id)))).map(entry => entry.puzzle);
}
