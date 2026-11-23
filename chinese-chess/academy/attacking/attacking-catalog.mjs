import { explicitClassificationMatches } from '../classification-match.mjs';

export const ATTACKING_GROUPS = {
  将帅类: ['白脸将'],
  车类: ['双车错', '双车胁士', '三车闹士', '大刀剜心', '海底捞月', '车马冷着', '车炮抽杀'],
  马类: ['卧槽马', '挂角马', '钓鱼马', '高钓马', '八角马', '拔簧马', '侧面虎', '白马现蹄', '双马饮泉', '金钩钓玉'],
  炮类: ['重炮', '闷宫杀', '马后炮', '夹车炮', '天地炮', '空头炮', '平顶冠', '铁门栓', '炮碾丹砂', '双杯献酒'],
  兵卒类: ['二鬼拍门', '送佛归殿', '三进兵', '小鬼坐龙庭', '老兵搜山'],
  综合与特殊类: ['三子归边', '臣压君', '双照将', '闷杀', '困毙', '车马炮帅组合', '独特的位置结构', '车马帅协同']
};

export const ATTACKING_UNITS = {
  将帅类: '认识将帅照面的限制和利用。',
  车类: '观察车的线路控制与其他棋子的配合。',
  马类: '认识关键马位、马腿和协同攻杀。',
  炮类: '理解炮架、炮线和多子配合。',
  兵卒类: '学习兵卒推进、控制将门和配合攻杀。',
  综合与特殊类: '认识多子协同及困毙等特殊终局。'
};

export const ATTACKING_ROOTS = [
  { id: 'cc.mate.bailianjiang', name: '白脸将', knowledge: '将帅中路控制', aliases: ['白脸将', '对面笑'] },
  { id: 'cc.mate.bajiaoma', name: '八角马', knowledge: '马控制将帅的关键出口', aliases: ['八角马'] },
  { id: 'cc.mate.kongtoupao', name: '空头炮', knowledge: '利用中路炮线形成威胁', aliases: ['空头炮', '空头跑'] },
  { id: 'cc.mate.mengongsha', name: '闷宫杀', knowledge: '限制将帅活动空间', aliases: ['闷宫'] },
  { id: 'cc.mate.wocaoma', name: '卧槽马', knowledge: '马占据关键攻击位置', aliases: ['卧槽马'] },
  { id: 'cc.mate.guajiaoma', name: '挂角马', knowledge: '马控制九宫角位', aliases: ['挂角马'] },
  { id: 'cc.mate.diaoyuma', name: '钓鱼马', knowledge: '利用特殊马位封锁将门', aliases: ['钓鱼马'] },
  { id: 'cc.mate.gaodiaoma', name: '高钓马', knowledge: '高位马控制与侧翼攻击', aliases: ['高钓马', '高掉马'] },
  { id: 'cc.mate.bahuangma', name: '拔簧马', knowledge: '利用马的特殊位置和战术配合', aliases: ['拔簧马'] },
  { id: 'cc.mate.tiemenshuan', name: '铁门栓', knowledge: '封锁关键线路，形成杀势', aliases: ['铁门栓'] },
  { id: 'cc.mate.shuangchecuo', name: '双车错', knowledge: '双车交替攻击', aliases: ['双车错'] },
  { id: 'cc.mate.chemalengzhao', name: '车马冷着', knowledge: '车马配合与意外攻击', aliases: ['车马冷着'] },
  { id: 'cc.mate.chepaochousha', name: '车炮抽杀', knowledge: '车炮配合与抽将战术', aliases: ['车炮抽杀'] },
  { id: 'cc.mate.mahoupao', name: '马后炮', knowledge: '马控制、炮借架', aliases: ['马后炮'] },
  { id: 'cc.mate.shuangmayinquan', name: '双马饮泉', knowledge: '双马连续协同', aliases: ['双马饮泉'] },
  { id: 'cc.mate.chongpaosha', name: '重炮', knowledge: '双炮叠加攻击', aliases: ['重炮', '重跑'] },
  { id: 'cc.mate.jiachepao', name: '夹车炮', knowledge: '车炮位置配合', aliases: ['夹车炮'] },
  { id: 'cc.mate.paoniandansha', name: '炮碾丹砂', knowledge: '车炮连续攻击', aliases: ['炮碾丹砂', '炮辗丹砂'] },
  { id: 'cc.mate.haidilaoyue', name: '海底捞月', knowledge: '底线车炮配合', aliases: ['海底捞月'] },
  { id: 'cc.mate.tiandipao', name: '天地炮', knowledge: '双炮上下呼应', aliases: ['天地炮'] },
  { id: 'cc.mate.dadaowanxin', name: '大刀剜心', knowledge: '突破中路防线', aliases: ['大刀剜心'] },
  { id: 'cc.mate.erguipaimen', name: '二鬼拍门', knowledge: '双兵同时威胁将门', aliases: ['二鬼拍门'] },
  { id: 'cc.mate.sanjinbing', name: '三进兵', knowledge: '兵的连续推进与攻杀', aliases: ['三进兵'] },
  { id: 'cc.mate.songfoguidian', name: '送佛归殿', knowledge: '兵卒推进、限制与最终将杀', aliases: ['送佛归殿'] },
  ...[
    ['shuangchexieshi', '双车胁士'], ['sanchechaoshi', '三车闹士'],
    ['cemianhu', '侧面虎'], ['baimaxianti', '白马现蹄'],
    ['jingoudiaoyu', '金钩钓玉'], ['pingdingguan', '平顶冠'],
    ['shuangbeixianjiu', '双杯献酒'], ['xiaoguizuolongting', '小鬼坐龙庭'],
    ['laobingsoushan', '老兵搜山'], ['sanziguibian', '三子归边'],
    ['chenyajun', '臣压君'], ['shuangzhaojiang', '双照将'],
    ['mensha', '闷杀'], ['kunbi', '困毙'],
    ['chemapaoshuaizuhe', '车马炮帅组合'], ['duteweizhijiegou', '独特的位置结构'],
    ['chemashuaixietong', '车马帅协同']
  ].map(([id, name]) => ({ id: `cc.mate.${id}`, name, knowledge: name, aliases: [name] }))
];

export const ATTACKING_CATEGORIES = Object.fromEntries(ATTACKING_ROOTS
  .map(root => [root.name, root.sourceOnly ? ['source-only'] : root.aliases]));

export function selectAttackingPuzzles(manifest, name, groupName) {
  const items = manifest.categories.flatMap(category => category.items.map(puzzle => ({ puzzle, family: category.family })));
  if (name === '待定') {
    const classified = new Set(ATTACKING_ROOTS
      .flatMap(method => items.filter(entry => explicitClassificationMatches(entry.puzzle, 'attacking', method.name)
        ?? (entry.family === 'attacking' && !entry.puzzle.classificationPending
          && (entry.puzzle.attackingMethods?.includes(method.id) || method.aliases.some(alias => entry.puzzle.title.includes(alias)))))
        .map(entry => entry.puzzle.id)));
    return items.filter(entry => explicitClassificationMatches(entry.puzzle, 'attacking', '待定')
      ?? (entry.family === 'attacking' && (entry.puzzle.classificationPending
        || (!entry.puzzle.classifications && !classified.has(entry.puzzle.id)))))
      .map(entry => entry.puzzle);
  }
  const root = ATTACKING_ROOTS.find(root => root.name === name);
  const explicitlyMatches = puzzle => puzzle.classifications?.some(entry => entry.family === 'attacking'
    && entry.category === name && (!groupName || entry.group === groupName));
  if (!root) return items.filter(({ puzzle }) => explicitlyMatches(puzzle))
    .map(entry => entry.puzzle);
  const matches = ({ puzzle, family }, method) => (groupName
    ? explicitlyMatches(puzzle)
    : explicitClassificationMatches(puzzle, 'attacking', method.name))
    ?? (family === 'attacking' && !puzzle.classificationPending
      && (puzzle.attackingMethods?.includes(method.id) || method.aliases.some(alias => puzzle.title.includes(alias))));
  return items.filter(entry => matches(entry, root)).map(entry => entry.puzzle);
}
