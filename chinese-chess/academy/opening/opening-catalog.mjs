import { explicitClassificationMatches } from '../classification-match.mjs';

export const OPENING_GROUPS = {
  炮类: ['中炮', '顺炮', '列炮', '五六炮', '五七炮', '士角炮', '过宫炮', '鸳鸯炮', '龟背炮'],
  马类: ['屏风马', '反宫马', '起马局', '单提马', '边马'],
  象类: ['飞象局'],
  兵类: ['仙人指路', '对兵局', '九尾龟'],
  特色: ['铁滑车'],
  冷门: []
};

export const OPENING_SUBGROUPS = {
  中炮: ['中炮对屏风马', '中炮盘头马', '中炮对反宫马', '中炮对单提马'],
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
  鸳鸯炮: ['鸳鸯炮对中炮'],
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

export const OPENING_ROOTS = [
  { id: 'cc.opening.central.screen', name: '中炮对屏风马', knowledge: '中炮进攻与双马稳健防守；屏风马不是顺炮。', puzzles: ['oc_待定中炮对屏风马棋局_L1-003'] },
  { id: 'cc.opening.central.pantou', name: '中炮盘头马', knowledge: '从实战中观察中兵挺进、双马向中腹集结与车炮争先的联系。', puzzles: [] },
  { id: 'cc.opening.central.palcorner', name: '中炮对反宫马', knowledge: '中炮进攻与反宫马防守反击；反宫马不是列手炮。', puzzles: [] },
  { id: 'cc.opening.central.singlehorse', name: '中炮对单提马', knowledge: '认识单提马阵形与中炮的攻防关系。', puzzles: [] },
  { id: 'cc.opening.first.horse', name: '起马局（正马）', knowledge: '先出正马，观察对方应着再转换阵形。', puzzles: ['oc_qima_orthodox_001', 'oc_qima_orthodox_002', 'oc_qima_orthodox_003'] },
  { id: 'cc.opening.first.edgehorse', name: '边马局（偏马）', knowledge: '从边路出马，比较正马与边马的活动空间。', puzzles: ['oc_bianma_001', 'oc_bianma_002', 'oc_bianma_003'] },
  { id: 'cc.opening.first.fairypawn', name: '仙人指路', knowledge: '兵三进一或兵七进一，试探对方布局。', puzzles: ['oc_仙人指路对飞象_L1-001', 'oc_仙人指路车炮配合经典_L1-002', 'oc_仙人指路侧翼空间经典_L1-003'] },
  { id: 'cc.opening.first.counterpawn', name: '对兵局', knowledge: '双方先挺兵卒试探，再比较马炮出动、兵线交换与车路争夺。', puzzles: ['oc_duibing_wang_shang_001', 'oc_duibing_xie_zhang_002', 'oc_duibing_zhu_tao_003'] },
  { id: 'cc.opening.first.edgepawn', name: '九尾龟', knowledge: '兵一进一或兵九进一，观察边路空间。', puzzles: [] },
  { id: 'cc.opening.first.elephant', name: '飞象局', knowledge: '先飞中相稳固后阵，再根据对方应着协调车马炮和兵线。', puzzles: ['oc_feixiang_001', 'oc_feixiang_002', 'oc_feixiang_003'] },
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
  { id: 'cc.opening.palace.central', name: '过宫炮对中炮', knowledge: '观察过宫炮与中炮的阵形关系。', puzzles: [] },
  { id: 'cc.opening.palace.horse', name: '过宫炮对起马', knowledge: '观察过宫炮与起马局的布局转换。', puzzles: [] },
  { id: 'cc.opening.advisor.central', name: '士角炮对中炮', knowledge: '观察士角炮的支援线路与中炮的中路压力。', puzzles: [] },
  { id: 'cc.opening.advisor.elephant', name: '士角炮对飞相', knowledge: '比较士角炮与飞相的灵活布阵。', puzzles: [] },
  { id: 'cc.opening.duck.central', name: '鸳鸯炮对中炮', knowledge: '观察鸳鸯炮的双炮配置与中路防守。', puzzles: ['oc_yuanyang_central_001', 'oc_yuanyang_central_002', 'oc_yuanyang_central_003'] },
  { id: 'cc.opening.turtle.central', name: '龟背炮对中炮', knowledge: '观察龟背炮的防守配置与中炮进攻。', puzzles: ['oc_guibei_central_001', 'oc_guibei_central_002', 'oc_guibei_central_003'] },
];

export const OPENING_CATEGORIES = Object.fromEntries(OPENING_ROOTS.map(root => [root.name, root.puzzles]));

export function selectOpeningPuzzles(manifest, name, groupName) {
  const items = manifest.categories.flatMap(category => category.items.map(puzzle => ({ puzzle, family: category.family })));
  if (name === '待定') return items.filter(({ puzzle, family }) => explicitClassificationMatches(puzzle, 'opening', name)
    ?? (family === 'opening' && (puzzle.namingPending || puzzle.classificationPending))).map(entry => entry.puzzle);
  const root = OPENING_ROOTS.find(root => root.name === name);
  const explicitlyMatches = puzzle => puzzle.classifications?.some(entry => entry.family === 'opening'
    && entry.category === name && (root || !groupName || entry.group === groupName));
  if (!root) return items.filter(({ puzzle }) => explicitlyMatches(puzzle))
    .map(entry => entry.puzzle);
  for (const id of root.puzzles) {
    if (!items.some(({ puzzle }) => puzzle.id === id || puzzle.previousIds?.includes(id))) throw new Error(`题库缺少开局棋局：${id}`);
  }
  return items.filter(({ puzzle, family }) => explicitlyMatches(puzzle) ||
    (family === 'opening' && root.puzzles.some(id => puzzle.id === id || puzzle.previousIds?.includes(id)))).map(entry => entry.puzzle);
}
