import { quizNarration } from './quiz-narration.mjs';
import { createDirectTopicMenus, createPendingTopicMenus } from './topic-menus.mjs?v=topic-menus-5';
import scoreBank from './score-bank.mjs?v=score-quiz-map-1';
import { libertyPosition } from './liberties-schema.mjs';
import { editorDirectoryEntries, validateEditorBank } from './editor-bank.mjs?v=deleted-entries-1';
import { loadStoredLibertiesBank } from './liberties-storage.mjs?v=deleted-entries-1';
import { createManualCountExercise, isManualCountExerciseBoard } from './manual-count-exercise.mjs?v=manual-count-stages-8';
import { createScoreResultExercise } from './score-result-exercise.mjs?v=score-result-flow-1';
import { BOARD_SIZES, BLACK, WHITE, calculateAreaScore, createEmptyBoard, createGame, finishScoring, getAreaOwnership, getGroupInfo, passTurn, playStone } from '../core.mjs';
import { defaultKomi, KOMI_OPTIONS, loadGoSettings, populateKomiOptions, saveGoSettings } from '../settings.mjs';

const scoreBankUrl = new URL('./score-bank.mjs', import.meta.url);
const loadedScoreBank = await loadStoredLibertiesBank(scoreBank, scoreBankUrl,
  bank => validateEditorBank(bank, 'score'));

export function manualCountBoard(workspace) {
  const find = bank => editorDirectoryEntries(bank, 'practices', 'score')
    .find(entry => entry.group === 'practices:1' && entry.number === 1);
  let item = find(workspace || loadedScoreBank);
  if (!item && workspace && editorDirectoryEntries(workspace, 'practices', 'score', { includeDeleted: true })
    .some(entry => entry.group === 'practices:1' && entry.number === 1 && entry.position.editorDeleted)) {
    item = find(loadedScoreBank);
  }
  if (!item) throw new Error('题库中缺少人工手动数子练习棋局。');
  return libertyPosition(item.position, 9).board;
}

const demos = [
  { label: '胜负示例', stages: ['size9', 'size13', 'size19'] },
  { label: '人工手动数子', stages: [
    'manualStart', 'manualFillRight', 'manualSwapRight', 'manualFillTop', 'manualSwapTop',
    'manualFillRemainder', 'manualRectangle',
    'manualRemoveRectangle', 'manualColumns', 'manualRemoveColumns', 'manualPair',
    'manualRemovePair', 'manualRemainder', 'manualResult'
  ] }
];

const manualPosition = loadedScoreBank.demos[0].steps[0];
const manualRows = libertyPosition(manualPosition, 9).board.map(row => row.map(value => value || '.').join(''));
const manualStages = demos[1].stages;
const manualRectangle = Array.from({ length: 4 }, (_, row) =>
  Array.from({ length: 5 }, (_, col) => [row + 5, col + 4])).flat();
const manualColumns = Array.from({ length: 9 }, (_, row) => [[row, 0], [row, 1]]).flat();
const manualPair = [[4, 2], [5, 2]];
const manualRight = [[4, 5], [4, 6], [7, 7], [6, 7]];
const manualTop = [[2, 2], [1, 2], [6, 8], [5, 8]];
const manualFillRight = [[5, 5]];
const manualFillTop = [[2, 1]];
const manualFillRemainder = [[7, 2], [6, 2], [8, 3]];

function manualBoard(stage) {
  const stageIndex = manualStages.indexOf(stage);
  if (stageIndex < 0) throw new Error('未知的人工数子步骤。');
  const board = manualRows.map(line => [...line].map(color => color === '.' ? null : color));
  const fill = points => {
    for (const [row, col] of points) {
      if (board[row][col]) throw new Error('人工数子填入的位置不是空点。');
      board[row][col] = BLACK;
    }
  };
  const swap = points => {
    for (const [index, [row, col]] of points.entries()) {
      const expected = index < 2 ? BLACK : WHITE;
      if (board[row][col] !== expected) throw new Error('人工数子交换的棋子与示例不符。');
      board[row][col] = expected === BLACK ? WHITE : BLACK;
    }
  };
  if (stageIndex >= manualStages.indexOf('manualFillRight')) fill(manualFillRight);
  if (stageIndex >= manualStages.indexOf('manualSwapRight')) swap(manualRight);
  if (stageIndex >= manualStages.indexOf('manualFillTop')) fill(manualFillTop);
  if (stageIndex >= manualStages.indexOf('manualSwapTop')) swap(manualTop);
  if (stageIndex >= manualStages.indexOf('manualFillRemainder')) fill(manualFillRemainder);
  const remove = (points, allowEmpty = false) => {
    for (const [row, col] of points) {
      if (board[row][col] !== BLACK && !(allowEmpty && board[row][col] === null)) {
        throw new Error('人工数子整理的棋子与示例不符。');
      }
      board[row][col] = null;
    }
  };
  if (stageIndex >= manualStages.indexOf('manualRemoveRectangle')) remove(manualRectangle, true);
  if (stageIndex >= manualStages.indexOf('manualRemoveColumns')) remove(manualColumns, true);
  if (stageIndex >= manualStages.indexOf('manualRemovePair')) remove(manualPair);
  return board;
}

const quizzes = [
  {
    label: '数哪些点', question: '本系统的中国数子法，黑方要数哪些点？',
    answers: ['黑棋和黑方单独包围的空点', '只数黑棋提掉的白棋'], correct: 0,
    stage: 'black', explanation: '黑方棋子和黑方单独包围的空点都计入黑方面积。'
  },
  {
    label: '提子数', question: '本系统按面积数子时，已经提掉的棋子还要另外加分吗？',
    answers: ['不用另加', '需要再加一次'], correct: 0,
    stage: 'result', explanation: '提子会改变棋盘上的棋子和空点，但提子数不再另外加分。'
  },
  {
    label: '贴目与胜负', question: '本题黑方在天元多一颗黑子，白方再加上当前贴目后，结果如何？',
    answers: ['黑方胜', '白方胜', '和棋'],
    stage: 'result'
  },
  {
    label: '死活有争议', question: '双方对一块棋是否为死棋有争议时，应该怎么办？',
    answers: ['可以恢复对弈，继续处理', '不讨论，随意移除棋子'], correct: 0,
    stage: 'deadStart', explanation: '真实对局要先确认死活；有争议时可以恢复对弈，继续处理。'
  }
];
const scorePractices = [
  { label: '胜负示例', action: 'winner', hint: '先提掉两颗确认的黑方死子，再补双活公共点；其余空点由系统自动填写。' },
  { label: '人工手动数子', action: 'manual-count', prompt: '按提示交换棋子、补黑子并整理成 10 点和 20 点，再数剩余黑子。', hint: '先交换 F1 和 H4，在 E4 补黑子，再按 10 点、20 点分区拿子并加上剩余黑子。' }
];
const scoreQuizzes = [
  ...quizzes,
  { label: '如何数子', stage: 'overview', question: '数子时，应该先数哪一方？', answers: ['黑方、白方都可以，数出一方后再用 81 减去它得到另一方', '必须先数黑方，不能先数白方'], correct: 0, explanation: '先数黑方或白方都可以。九路棋盘共有 81 个点，数出一方后，用 81 减去这一方的点数即可得到另一方；贴目在最后比较胜负时处理。' },
  { label: '整理为 10 和 20', stage: 'overview', question: '本题把棋盘整理成左边 10 点、右下 20 点，一共记住多少点？', answers: ['30 点', '20 点'], correct: 0, explanation: '10 点与 20 点两块相加，共先整理出 30 点。' },
  { label: '加上剩余黑子', stage: 'overview', question: '本题整理出 30 点，盘面还剩 12 颗黑子，黑方总共多少点？', answers: ['42 点', '32 点', '39 点'], correct: 0, explanation: '黑方总数为 30＋12＝42 点；不能遗漏尚未纳入分组的黑子。' }
];
const scorePracticeGroups = [[0], [1]];
const scoreQuizGroups = [[4], [0, 1], [2], [3], [5, 6]];
const scoreTopics = [
  { label: '01 胜负示例' },
  { label: '02 人工手动数子' }
];

const neutralDemos = [
  { label: '认识边界和中立点', stages: ['overview', 'black', 'white', 'neutral'] },
  { label: '空区要一起看', stages: ['wide', 'wideLeft', 'wideRight', 'wideNeutral'] },
  { label: '填一个中立点', stages: ['neutral', 'neutralFilled'] }
];

const neutralPractices = [
  { label: '找黑方空点', owner: BLACK, prompt: '点击左边由黑棋和棋盘边界围住的一个空点，不落子。', hint: '看看黑棋墙左边，不要点击棋子。' },
  { label: '找白方空点', owner: WHITE, prompt: '点击右边由白棋和棋盘边界围住的一个空点，不落子。', hint: '看看白棋墙右边，不要点击棋子。' },
  { label: '找中立点', owner: 'neutral', prompt: '点击两道棋墙之间的一个中立空点，不落子。', hint: '中间一列空点与黑白两道棋墙相邻。' },
  { label: '相连的中立空区', owner: 'neutral', board: 'wide', side: 'black', prompt: '在两列空点的示意图中，点击紧邻黑棋墙、但不直接挨着白棋的一个中立点。', hint: '看两列空点中靠黑棋的一列；它与另一列空点连通。' },
  { label: '填一个中立点', owner: 'neutral', action: 'play', prompt: '假设轮到黑方，请在中间的一个中立点落子，比较数子结果。', hint: '选择黑白棋墙之间任一空点；本例只比较这一步。' }
];

const neutralQuizzes = [
  { label: '中立区域', stage: 'neutral', question: '本例中间的空区同时接触黑白棋，数子时归谁？', answers: ['暂不计入双方的空地', '全部算给黑方'], correct: 0, explanation: '在本例假定棋子均存活的前提下，这些空点不属于任何一方的空地。' },
  { label: '棋盘边界', stage: 'black', question: '本例黑棋左侧空区由黑棋和棋盘边界围住，算哪一方的空点？', answers: ['中立点', '黑方空点'], correct: 1, explanation: '边界外没有棋子；这片空区在棋盘内只接触黑棋。' },
  { label: '空区连通', stage: 'wideLeft', question: '圈出的空点只直接挨着黑棋，为什么本例仍是中立点？', answers: ['它与接触白棋的空点连成同一片空区', '任何挨着黑棋的空点都是黑地'], correct: 0, explanation: '要沿上下左右的空点查看整个连通区域，再看它接触哪些颜色。' },
  { label: '填入之后', stage: 'neutralFilled', question: '本例黑方填入一个中立点后，那个交叉点现在是什么？', answers: ['仍是空的中立点', '黑棋，按本系统面积数子计入黑方'], correct: 1, explanation: '这一步在本例合法，填入的黑棋计入黑方面积；其他空点仍要另行判断。' },
  { label: '棋子与空点', stage: 'black', question: '判断棋盘上一个点是否为中立空点，首先要看什么？', answers: ['它是否为空，再看连通空区和边界', '只看这个点离谁更近'], correct: 0, explanation: '已经有棋子的交叉点不是空点；空区归属也不能只凭距离判断。' },
  { label: '实际对局', stage: 'overview', question: '真实对局还没确认双方棋块死活时，能否只凭示意的空区颜色认定最终地盘？', answers: ['可以，忽略棋块死活', '不能，须先处理死活与争议'], correct: 1, explanation: '本课示例假定相关棋子存活；有争议时需要先协商或继续对弈。' }
];

const valueDemos = [
  { label: '单手与分差', stages: ['valueBase', 'valueSmallBlack', 'valueSmallWhite'] },
  { label: '边界的一手', stages: ['valueBase', 'valueKeyBlack', 'valueKeyWhite'] },
  { label: '双方应手后比较', stages: ['valueBase', 'valueKeyBlack', 'valueBlackReply', 'valueKeyWhite', 'valueWhiteReply'] }
];

const valuePractices = [
  { label: '填一个中立点', stage: 'valueBase', target: 'small', color: BLACK, prompt: '黑方先在最上方的中立点落子，观察单手面积变化。', hint: '选择两道棋墙之间最上方的空点。' },
  { label: '封住边界', stage: 'valueBase', target: 'key', color: BLACK, prompt: '黑方在中间的关键点落子，观察左边两个空点的归属。', hint: '选择中间一列正中央的空点。' },
  { label: '黑先后白方另投', stage: 'valueKeyBlack', target: 'small', color: WHITE, prompt: '黑方占住关键点后，假设白方在最上方中立点另投一手。', hint: '选择两道棋墙之间最上方的空点。' },
  { label: '白先后黑方应手', stage: 'valueKeyWhite', target: 'throat', color: BLACK, prompt: '白方先占关键点后，黑方在左侧缺口应手，保护里面的空点。', hint: '选择白棋左边、两颗黑棋之间的空点。' }
];

const valueQuizzes = [
  { label: '一手所得', stage: 'valueSmallBlack', question: '本例黑方填入上方中立点，黑方面积增加多少？', answers: ['1 点', '直接增加 2 点'], correct: 0, explanation: '黑棋占一个中立点，黑方面积增加 1 点；这不是单手增加 2 点。' },
  { label: '两种先占', stage: 'valueSmallWhite', question: '本例上方同一点分别由黑、白先占，黑白面积分差相差多少？', answers: ['1 点', '2 点'], correct: 1, explanation: '黑先占时黑方加 1；白先占时白方加 1，两种结果的分差相差 2 点。' },
  { label: '边界变化', stage: 'valueKeyBlack', question: '黑方占住中间关键点后，左边两个相连的空点在当前局面归谁？', answers: ['黑方', '仍然都是中立点'], correct: 0, explanation: '关键点切断了这两个空点与白棋的连通；当前它们只接触黑棋。' },
  { label: '对方应手', stage: 'valueKeyWhite', question: '白方先占中间关键点后，比较官子时还要不要考虑黑方在左侧应手？', answers: ['不用，只看白方这一手', '要看双方可能的后续'], correct: 1, explanation: '黑方可以在左侧缺口应手，保护里面的空点；真实对局还要比较其他变化。' },
  { label: '两手比较', stage: 'valueWhiteReply', question: '本例两条假设变化都各下两手后，黑白面积分差相差多少？', answers: ['1 点', '4 点'], correct: 0, explanation: '黑先占并由白方另投，与白先占并由黑方应手相比，当前面积分差相差 1 点；不能把单手比较的 4 点照搬到应手之后。' },
  { label: '真实官子', stage: 'valueBase', question: '这张简化图的一种两手比较，能直接决定真实对局中这手棋的最终价值吗？', answers: ['能，任何对局都一样', '不能，还要看死活、后续和全盘'], correct: 1, explanation: '这里只比较指定的合法变化和当前面积，不证明最终归属、先后手或全盘价值。' }
];

const initiativeDemos = [
  { label: '威胁与应手', stages: ['initiativeBase', 'initiativeAttack', 'initiativeAnswer', 'initiativeElsewhere'] },
  { label: '如果白方不应', stages: ['initiativeAttack', 'initiativeIgnore', 'initiativeCapture'] },
  { label: '不必局部应手', stages: ['initiativeQuietBase', 'initiativeQuietBlack', 'initiativeQuietWhite'] }
];

const initiativePractices = [
  { label: '黑方打吃', stage: 'initiativeBase', target: 'attack', color: BLACK, after: 'initiativeAttack', prompt: '黑方在白棋上方的气上落子，观察威胁。', hint: '找到左侧嵌入黑棋墙的白子，选择它正上方的空点。' },
  { label: '白方连接', stage: 'initiativeAttack', target: 'connect', color: WHITE, after: 'initiativeAnswer', prompt: '白棋被打吃了，请连接右侧白棋。', hint: '选择被打吃白棋右边的唯一一口气。' },
  { label: '忽略后的提子', stage: 'initiativeIgnore', target: 'connect', color: BLACK, after: 'initiativeCapture', prompt: '假设白方另投，黑方怎样提掉被打吃的白子？', hint: '占住那颗白棋右边的最后一口气。' },
  { label: '应手后另投', stage: 'initiativeAnswer', target: 'awayTop', color: BLACK, after: 'initiativeElsewhere', prompt: '白方连接后，假设黑方转到上方的中立点。', hint: '选择两道棋墙之间最上方的空点。' },
  { label: '不必局部应手', stage: 'initiativeQuietBlack', target: 'awayBottom', color: WHITE, after: 'initiativeQuietWhite', prompt: '在另一张示意图中，黑方填了上方中立点。假设白方转到最下方中立点。', hint: '选择两道棋墙之间最下方的空点。' }
];

const initiativeQuizzes = [
  { label: '什么是先手', stage: 'initiativeAttack', question: '判断一手官子是否有先手价值，关键要看什么？', answers: ['对方不应会损失什么，以及是否值得应', '只看是谁先在这个地方落子'], correct: 0, explanation: '先手要结合威胁、可能的应手和全盘取舍判断，不是单纯先落子。' },
  { label: '不应的后果', stage: 'initiativeIgnore', question: '本例白方另投后，黑方下一手可以怎样？', answers: ['提掉那颗只剩一口气的白子', '白子立刻自动变成黑棋'], correct: 0, explanation: '黑方还需要落在最后一口气上，才能提掉白子。' },
  { label: '连接应手', stage: 'initiativeAnswer', question: '本例白方连接右边白棋后，接下来轮到谁？', answers: ['白方', '黑方'], correct: 1, explanation: '黑方打吃、白方连接后轮到黑方，可以再考虑其他地方。' },
  { label: '什么是后手', stage: 'initiativeQuietBlack', question: '一手棋如果没有迫使对手局部应手，对手可以先到别处下，这体现什么？', answers: ['先手一定属于刚下棋的一方', '刚下棋的一方没有靠这手取得局部先手'], correct: 1, explanation: '对手有机会脱先到别处，这是后手的基本思路；具体仍要看双方可能的后续。' },
  { label: '可以弃子吗', stage: 'initiativeAttack', question: '遇到打吃时，是否任何时候都必须应手？', answers: ['必须，打吃永远是先手', '不一定，可以比较弃子损失和别处收益'], correct: 1, explanation: '如果这颗棋可以放弃，或别处更急，对手可能选择脱先。' },
  { label: '先手与大小', stage: 'initiativeQuietWhite', question: '比较先手与后手官子时，应该怎样决定次序？', answers: ['结合双方应手、目数和全盘急所', '只要叫先手，就永远比任何后手大'], correct: 0, explanation: '先手很重要，但不能忽略官子的大小、对手的选择和全盘局面。' },
  { label: '局面会变化', stage: 'initiativeBase', question: '同一个落点，在任何局面下都是固定的先手或后手吗？', answers: ['是，落点本身决定一切', '不是，要看当时双方的威胁和选择'], correct: 1, explanation: '棋块价值、可用应手和全盘大场都可能改变先后手的判断。' }
];

const comparisonDemos = [
  { label: '比较上方一处', stages: ['compareBase', 'compareUpperBlack', 'compareUpperBlackReply', 'compareUpperWhite', 'compareUpperWhiteReply'] },
  { label: '比较下方一处', stages: ['compareBase', 'compareLowerBlack', 'compareLowerBlackReply', 'compareLowerWhite', 'compareLowerWhiteReply'] },
  { label: '两处结果比较', stages: ['compareUpperBlackReply', 'compareUpperWhiteReply', 'compareLowerBlackReply', 'compareLowerWhiteReply', 'compareResult'] },
  { label: '比较全盘次序', stages: ['compareBase', 'compareOrderLower1', 'compareOrderLower2', 'compareOrderLower3', 'compareOrderLower4', 'compareOrderUpper1', 'compareOrderUpper2', 'compareOrderUpper3', 'compareOrderUpper4', 'compareOrderResult'] }
];

const comparisonPractices = [
  { label: '上方黑先', stage: 'compareBase', target: 'upper', color: BLACK, after: 'compareUpperBlack', prompt: '假设黑方先占上方关键点，请落子。', hint: '选择棋盘中间一列、上方圈出的空点。' },
  { label: '上方白先', stage: 'compareBase', target: 'upper', color: WHITE, after: 'compareUpperWhite', prompt: '回到原局面，假设白方先占上方关键点。', hint: '仍然选择上方圈出的关键点，这次是白方先下。' },
  { label: '上方黑应', stage: 'compareUpperWhite', target: 'upperLeft', color: BLACK, after: 'compareUpperWhiteReply', prompt: '白方先占上方后，黑方在左侧缺口应手。', hint: '选择上方白棋左边、两颗黑棋之间的空点。' },
  { label: '下方白应', stage: 'compareLowerBlack', target: 'lowerRight', color: WHITE, after: 'compareLowerBlackReply', prompt: '黑方先占下方后，白方在右侧缺口应手。', hint: '选择下方黑棋右边、两颗白棋之间的空点。' },
  { label: '下方黑应', stage: 'compareLowerWhite', target: 'lowerLeft', color: BLACK, after: 'compareLowerWhiteReply', prompt: '回到原局面，白方先占下方后，黑方在左侧缺口应手。', hint: '选择下方白棋左边、两颗黑棋之间的空点。' },
  { label: '选择比较较大处', stage: 'compareBase', target: 'lower', color: BLACK, after: 'compareLowerBlack', prompt: '只按本课指定的两手变化比较，假设先后手条件相同，请黑方选择分差变化较大的一处。', hint: '上方两种结果相差 1 点，下方相差 2 点；选择下方关键点。' }
];

const comparisonQuizzes = [
  { label: '比较起点', stage: 'compareBase', question: '比较黑先与白先的结果，应该从哪里开始？', answers: ['同一个初始局面', '随便选择不同的初始局面'], correct: 0, explanation: '从同一局面分别尝试双方先下，才能比较指定变化。' },
  { label: '上方差额', stage: 'compareUpperWhiteReply', question: '本课指定的上方两种变化都下完两手后，黑减白的面积差相差多少？', answers: ['1 点', '4 点'], correct: 0, explanation: '上方黑先、白方上边另投，与白先、黑方左侧应手的两种结果，黑减白相差 1 点。' },
  { label: '下方差额', stage: 'compareLowerWhiteReply', question: '本课指定的下方两种变化都下完两手后，黑减白的面积差相差多少？', answers: ['1 点', '2 点'], correct: 1, explanation: '下方两种假设变化分别由对方在邻近缺口应手，黑减白相差 2 点。' },
  { label: '两处比较', stage: 'compareResult', question: '只比较本课指定的这些两手结果，哪一处的分差变化较大？', answers: ['上方', '下方'], correct: 1, explanation: '上方的分差变化是 1 点，下方是 2 点；这只是指定变化的比较，不是所有后续的保证。' },
  { label: '单手与应手', stage: 'compareLowerBlack', question: '刚看完黑方第一手，就能确定双方应手后的结果吗？', answers: ['不能，还要看对方怎么下', '能，后续不会改变地盘'], correct: 0, explanation: '应手可以改变空区归属，必须分别走完并比较指定变化。' },
  { label: '全盘次序', stage: 'compareOrderResult', question: '按本课指定的两条四手变化，黑方先占下方，比分别先占上方时的黑减白面积差多多少？', answers: ['1 点', '3 点'], correct: 0, explanation: '两条变化都从原局面开始，各走四手；按指定落点，黑先占下方的黑减白面积差高 1 点。' },
  { label: '实际次序', stage: 'compareResult', question: '真实对局选择官子次序，还要考虑什么？', answers: ['先后手、棋块死活和全盘急所', '只看示意图中哪一处数字大'], correct: 0, explanation: '指定变化的面积差不等于最终官子价值；其他变化和全盘次序也很重要。' }
];

const closingDemos = [
  { label: '从停着到确认', stages: ['closingBase', 'closingBlackPass', 'closingBothPass', 'closingDead', 'closingScore'] },
  { label: '棋子与空点', stages: ['closingDead', 'closingBlackArea', 'closingWhiteArea', 'closingNeutral', 'closingScore'] },
  { label: '贴目和结果', stages: ['closingNeutral', 'closingScore'] }
];

const closingPractices = [
  { label: '完整终局流程', action: 'flow', prompt: '假设双方都选择停着。请先依次点击两次“停着”。', hint: '双方连续停着后，才进入数子确认。' },
  { label: '标记已确认死棋', owner: 'dead', prompt: '假设双方连续停着，并已确认左侧这颗白子是死棋，请点击它标记。', hint: '找到左侧黑棋围住、只剩一口气的白子。' },
  { label: '找黑方空点', owner: BLACK, prompt: '假设双方已确认死棋。点击一个由黑方单独包围的空点。', hint: '看左侧黑棋墙内的空点，不要点击棋子。' },
  { label: '找白方空点', owner: WHITE, prompt: '假设双方已确认死棋。点击一个由白方单独包围的空点。', hint: '看右侧白棋墙内的空点，不要点击棋子。' },
  { label: '找中立空点', owner: 'neutral', prompt: '假设双方已确认死棋。点击一个不归任何一方的中立空点。', hint: '看黑白棋墙之间的空点。' }
];

const closingQuizzes = [
  { label: '01 一次停着', stage: 'closingBlackPass', question: '本系统黑方停着一次后，是否已经进入数子确认？', answers: ['没有，还要看白方是否连续停着', '是，一次停着立即结束对局'], correct: 0, explanation: '本系统双方连续停着后才进入数子确认；白方也可以继续落子。' },
  { label: '02 两次停着', stage: 'closingBothPass', question: '双方连续停着后，接下来要做什么？', answers: ['先确认死活和空区，再核对数子', '立刻把所有白棋移除'], correct: 0, explanation: '进入数子后要先确认死棋和地盘；不能随意移除棋子。' },
  { label: '03 死棋争议', stage: 'closingBothPass', question: '双方对一块棋是否为死棋有争议时，应该怎么办？', answers: ['随意标记死棋', '协商或恢复对弈，继续处理'], correct: 1, explanation: '死活有争议时不能单方面当作已经确认；可以协商或继续对弈。' },
  { label: '04 死棋标记', stage: 'closingDead', question: '本例标记双方确认的死棋后，计算面积时如何处理它？', answers: ['按移除后重新判断空区', '仍把它当作活白棋计入'], correct: 0, explanation: '标记表示双方已确认，计算时按移除处理；标记本身不是一次实际提子。' },
  { label: '05 双方面积', stage: 'closingBlackArea', question: '本系统中国面积数子中，黑方面积包括什么？', answers: ['黑棋和黑方单独包围的空点', '只算黑方提掉的白棋'], correct: 0, explanation: '棋子和单方围住的空点一起数，已提棋子不另外加分。' },
  { label: '06 中立空点', stage: 'closingNeutral', question: '本例棋墙之间的中立空点，数给谁？', answers: ['双方都不计入', '黑白双方各数一次'], correct: 0, explanation: '中立空点暂不属于任何一方，不计入黑白面积。' },
  { label: '07 贴目', stage: 'closingScore', question: '本系统计算结果时，贴目怎样处理？', answers: ['加到白方面积后再比较', '加到双方各一次'], correct: 0, explanation: '这里按当前设置给白方加贴目，再比较黑白得分。' },
  { label: '08 提子', stage: 'closingScore', question: '本系统面积数子时，已经提掉的棋子需要再额外加分吗？', answers: ['需要，再加一次', '不用，已反映在棋盘和空区中'], correct: 1, explanation: '提子改变棋盘和空区，不在面积数子结果上另外加提子数。' }
];

const key = (row, col) => `${row},${col}`;

export function createScoreExampleBoard(size, shift = 0) {
  const board = createEmptyBoard(size);
  const middle = Math.floor(size / 2);
  for (let row = 0; row < size; row += 1) {
    board[row][middle - 1 + shift] = BLACK;
    board[row][middle + 1 + shift] = WHITE;
  }
  return board;
}

export function minimumWinningBlackCount(size, komi) {
  return Math.floor((size * size + komi) / 2) + 1;
}

export function halfKomiLabel(komi) {
  const quarters = komi * 2;
  const whole = Math.floor(quarters / 4);
  const remainder = quarters % 4;
  const fraction = remainder === 0 ? '' : remainder === 2 ? '½' : remainder === 1 ? '¼' : '¾';
  return `${whole ? whole : fraction ? '' : '0'}${fraction}`;
}

export function filledCountModelBoard(size) {
  const board = createEmptyBoard(size);
  const middle = Math.floor(size / 2);
  for (let col = 0; col < size; col += 1) {
    board[middle - 1][col] = BLACK;
    board[middle][col] = BLACK;
    board[middle + 1][col] = WHITE;
  }
  return board;
}

export function createScoreLesson({ setBoard, setFeedback: reportFeedback, profile = 'score', loadManualCountBoard = null }) {
  if (!['score', 'neutralStudy', 'valueStudy', 'initiativeStudy', 'comparisonStudy', 'closingStudy'].includes(profile)) throw new Error('未知的数子课程。');
  const isNeutral = profile === 'neutralStudy';
  const isValue = profile === 'valueStudy';
  const isInitiative = profile === 'initiativeStudy';
  const isComparison = profile === 'comparisonStudy';
  const isClosing = profile === 'closingStudy';
  const courseDemos = isClosing ? closingDemos : isComparison ? comparisonDemos : isInitiative ? initiativeDemos : isValue ? valueDemos : isNeutral ? neutralDemos : demos;
  const coursePractices = isClosing ? closingPractices : isComparison ? comparisonPractices : isInitiative ? initiativePractices : isValue ? valuePractices : isNeutral ? neutralPractices : scorePractices;
  const courseQuizzes = isClosing ? closingQuizzes : isComparison ? comparisonQuizzes : isInitiative ? initiativeQuizzes : isValue ? valueQuizzes : isNeutral ? neutralQuizzes : scoreQuizzes;
  const content = document.getElementById(`${profile}Content`);
  const controls = document.getElementById(`${profile}Controls`);
  const prompt = document.getElementById(`${profile}PracticePrompt`);
  const questionElement = document.getElementById(`${profile}Question`);
  const summary = document.getElementById(`${profile}Summary`);
  const practiceNavigation = profile === 'score' ? document.getElementById('scorePracticeNavigation') : null;
  const previousExercise = profile === 'score' ? document.getElementById('scorePreviousExercise') : null;
  const nextExercise = profile === 'score' ? document.getElementById('scoreNextExercise') : null;
  const manualAnswer = profile === 'score' ? document.getElementById('scoreManualAnswer') : null;
  const manualAnswerLabel = profile === 'score' ? document.getElementById('scoreManualAnswerLabel') : null;
  const manualNumber = profile === 'score' ? document.getElementById('scoreManualNumber') : null;
  const manualWinner = profile === 'score' ? document.getElementById('scoreManualWinner') : null;
  const playButton = controls.querySelector('[data-action="play"]');
  controls.addEventListener('go-pause-lesson', stop);
  const voiceButton = controls.querySelector('[data-action="voice"]');
  const speed = controls.querySelector('[data-setting="speed"]');
  const volume = controls.querySelector('[data-setting="volume"]');
  const speedValue = controls.querySelector('[data-speed-value]');
  const sizeSelect = controls.querySelector('[data-setting="board-size"]');
  const komiSelect = controls.querySelector('[data-setting="komi"]');
  let size = 9;
  let active = false;
  let komi = defaultKomi(size);
  let mode = 'none';
  let index = 0;
  let practiceGroup = 0;
  let practiceChoice = 0;
  let quizGroup = 0;
  let quizChoice = 0;
  const countMarks = new Set();
  let manualCountBoard = libertyPosition(loadedScoreBank.practices[1].steps[0], 9).board;
  let manualCountStatus = 'ready';
  let manualCountRequest = 0;
  let manualExercise = null;
  let resultExercise = null;
  let step = 0;
  let complete = false;
  let playing = false;
  let voice = true;
  let sequence = 0;
  let timer = null;
  let activeSpeech = null;
  let storageWarning = false;
  let closingGame = null;
  let closingDead = new Set();
  if (komiSelect) populateKomiOptions(komiSelect);

  function savedPracticeState(index) {
    const group = scorePracticeGroups[index];
    if (!group) return null;
    const entryIndex = group[0];
    const part = loadedScoreBank.practices[entryIndex]?.steps?.[0];
    return part ? { board: libertyPosition(part, 9).board, markedDead: new Set(), game: null } : null;
  }

  function setFeedback(text, state = '') {
    reportFeedback(`${text}${storageWarning ? '（设置未能保存到其他页面。）' : ''}`, state);
  }

  function saveSettings() {
    storageWarning = !saveGoSettings(size, komi);
  }

  function rate() {
    const value = Math.min(10, Math.max(1, Number(speed.value) || 5));
    return value <= 5 ? 0.55 + (value - 1) * (0.45 / 4) : 1 + (value - 5) * (0.6 / 5);
  }

  function deadPoint() {
    return [Math.floor(size / 2), 1];
  }

  function coordinate(row, col) {
    return `${'ABCDEFGHJKLMNOPQRST'[col]}${size - row}`;
  }

  function makeBoard(kind = 'balanced') {
    const middle = Math.floor(size / 2);
    const shift = kind === 'strongBlack' ? 1 : 0;
    const board = createScoreExampleBoard(size, shift);
    if (kind === 'wide') {
      for (let row = 0; row < size; row += 1) {
        board[row][middle + 1] = null;
        board[row][middle + 2] = WHITE;
      }
    }
    if (kind === 'value') {
      for (const [row, col] of [[middle - 1, middle - 2], [middle + 1, middle - 2], [middle, middle - 3]]) board[row][col] = BLACK;
      board[middle][middle - 1] = null;
    }
    if (kind === 'initiative') {
      board[middle][middle - 1] = WHITE;
      board[middle - 1][middle - 1] = null;
      board[middle][middle - 2] = BLACK;
    }
    if (kind === 'comparison') {
      for (const row of [middle - 2, middle + 2]) {
        board[row][middle - 1] = null;
        for (const [r, c] of [[row - 1, middle - 2], [row + 1, middle - 2], [row, middle - 3]]) board[r][c] = BLACK;
      }
      const lower = middle + 2;
      board[lower][middle + 1] = null;
      for (const [r, c] of [[lower - 1, middle + 2], [lower + 1, middle + 2], [lower, middle + 3]]) board[r][c] = WHITE;
    }
    if (kind === 'dead') {
      board[middle][1] = WHITE;
      for (const [row, col] of [
        [middle - 1, 1], [middle, 0], [middle, 2],
        [middle + 1, 0], [middle + 1, 2], [middle + 2, 1]
      ]) board[row][col] = BLACK;
    }
    return board;
  }

  function position(stage) {
    if (stage.startsWith('manual')) return { board: manualBoard(stage), markedDead: new Set(), game: null };
    if (stage.startsWith('size')) {
      return { board: filledCountModelBoard(size), markedDead: new Set(), game: null };
    }
    const isDead = stage.startsWith('dead') || stage.startsWith('closing');
    let board = makeBoard(stage.startsWith('compare') ? 'comparison' : stage.startsWith('initiativeQuiet') ? 'balanced' : stage.startsWith('initiative') ? 'initiative' : stage.startsWith('value') ? 'value' : isDead ? 'dead' : stage === 'blackWins' ? 'strongBlack' : stage.startsWith('wide') ? 'wide' : 'balanced');
    let positionGame = null;
    if (stage.startsWith('closing')) {
      const passCounts = {
        closingBase: 0, closingBlackPass: 1, closingBothPass: 2, closingDead: 2,
        closingBlackArea: 2, closingWhiteArea: 2, closingNeutral: 2, closingScore: 2
      };
      if (!(stage in passCounts)) throw new Error('未知的终局数子课程步骤。');
      const game = createGame(size, { board });
      for (let count = 0; count < passCounts[stage]; count += 1) {
        if (!passTurn(game)) throw new Error('终局数子示例停着失败。');
      }
      if (stage === 'closingScore' && !finishScoring(game)) throw new Error('终局数子示例确认失败。');
      board = game.board;
      positionGame = game;
    }
    if (stage.startsWith('compare')) {
      const middle = Math.floor(size / 2);
      const upper = middle - 2;
      const lower = middle + 2;
      const branches = {
        compareBase: [BLACK, []], compareResult: [BLACK, []], compareOrderResult: [BLACK, []],
        compareUpperBlack: [BLACK, [[upper, middle]]],
        compareUpperBlackReply: [BLACK, [[upper, middle], [0, middle]]],
        compareUpperWhite: [WHITE, [[upper, middle]]],
        compareUpperWhiteReply: [WHITE, [[upper, middle], [upper, middle - 1]]],
        compareLowerBlack: [BLACK, [[lower, middle]]],
        compareLowerBlackReply: [BLACK, [[lower, middle], [lower, middle + 1]]],
        compareLowerWhite: [WHITE, [[lower, middle]]],
        compareLowerWhiteReply: [WHITE, [[lower, middle], [lower, middle - 1]]],
        compareOrderLower1: [BLACK, [[lower, middle]]],
        compareOrderLower2: [BLACK, [[lower, middle], [upper, middle]]],
        compareOrderLower3: [BLACK, [[lower, middle], [upper, middle], [upper, middle - 1]]],
        compareOrderLower4: [BLACK, [[lower, middle], [upper, middle], [upper, middle - 1], [lower, middle + 1]]],
        compareOrderUpper1: [BLACK, [[upper, middle]]],
        compareOrderUpper2: [BLACK, [[upper, middle], [lower, middle]]],
        compareOrderUpper3: [BLACK, [[upper, middle], [lower, middle], [lower, middle - 1]]],
        compareOrderUpper4: [BLACK, [[upper, middle], [lower, middle], [lower, middle - 1], [0, middle]]]
      };
      const [turn, moves] = branches[stage] || [];
      if (!moves) throw new Error('未知的官子大小比较步骤。');
      const game = createGame(size, { board, turn });
      for (const [row, col] of moves) {
        if (!playStone(game, row, col)) throw new Error('官子大小比较示例落子不合法。');
      }
      board = game.board;
      positionGame = game;
    }
    if (stage.startsWith('initiative')) {
      const middle = Math.floor(size / 2);
      const attack = [middle - 1, middle - 1];
      const connect = [middle, middle];
      const top = [0, middle];
      const bottom = [size - 1, middle];
      const branches = {
        initiativeBase: [], initiativeAttack: [attack], initiativeAnswer: [attack, connect],
        initiativeElsewhere: [attack, connect, top], initiativeIgnore: [attack, top],
        initiativeCapture: [attack, top, connect], initiativeQuietBase: [],
        initiativeQuietBlack: [top], initiativeQuietWhite: [top, bottom]
      };
      const moves = branches[stage];
      if (!moves) throw new Error('未知的先手与后手课程步骤。');
      const game = createGame(size, { board, turn: BLACK });
      for (const [row, col] of moves) {
        if (!playStone(game, row, col)) throw new Error('先手与后手示例落子不合法。');
      }
      board = game.board;
      positionGame = game;
    }
    if (stage.startsWith('value') && stage !== 'valueBase') {
      const middle = Math.floor(size / 2);
      const branches = {
        valueSmallBlack: [BLACK, [[0, middle]]],
        valueSmallWhite: [WHITE, [[0, middle]]],
        valueKeyBlack: [BLACK, [[middle, middle]]],
        valueKeyWhite: [WHITE, [[middle, middle]]],
        valueBlackReply: [BLACK, [[middle, middle], [0, middle]]],
        valueWhiteReply: [WHITE, [[middle, middle], [middle, middle - 1]]]
      };
      const [turn, moves] = branches[stage] || [];
      if (!moves) throw new Error('未知的官子目数步骤。');
      const game = createGame(size, { board, turn });
      for (const [row, col] of moves) {
        if (!playStone(game, row, col)) throw new Error('官子目数示例落子不合法。');
      }
      board = game.board;
      positionGame = game;
    }
    if (stage === 'neutralFilled') {
      const state = createGame(size, { board });
      const middle = Math.floor(size / 2);
      if (!playStone(state, middle, middle)) throw new Error('中立点示例落子不合法。');
      board = state.board;
      positionGame = state;
    }
    const markedDead = new Set();
    if (stage === 'deadMarked' || ['closingDead', 'closingBlackArea', 'closingWhiteArea', 'closingNeutral', 'closingScore'].includes(stage)) markedDead.add(key(...deadPoint()));
    if (stage === 'deadRemoved') {
      const [row, col] = deadPoint();
      board[row][col] = null;
    }
    return { board, markedDead, game: positionGame };
  }

  function publish(state, { owners = [], selectedColors = [], wrong = null, showScore = false, scoreText = null, focus = null, focuses = [], blackEmpty = [], marks = null, highlightPoints = [], targetPoints = [], sekiPoints = [], moveNumbers = new Map(), countNumbers = new Map() } = {}) {
    const ownership = getAreaOwnership(state.board, size, state.markedDead);
    const territory = new Map();
    const selected = new Set();
    for (let row = 0; row < size; row += 1) {
      for (let col = 0; col < size; col += 1) {
        const point = key(row, col);
        if (owners.includes(ownership[row][col]) && !state.board[row][col]) territory.set(point, ownership[row][col]);
        if (selectedColors.includes(state.board[row][col]) && !state.markedDead.has(point)) selected.add(point);
      }
    }
    if (focus) selected.add(key(...focus));
    for (const point of focuses) selected.add(key(...point));
    for (const [row, col] of blackEmpty) {
      if (!state.board[row][col]) territory.set(key(row, col), BLACK);
    }
    setBoard({ size, board: state.board, game: state.game, turn: state.game?.turn, markedDead: state.markedDead, selected, territory, incorrect: wrong, moveNumbers, countNumbers,
      highlights: { horizontal: null, vertical: null, border: false,
        intersections: new Set([...(marks || []), ...highlightPoints.map(value => key(...value)), ...targetPoints.map(value => key(...value)), ...sekiPoints.map(value => key(...value))]),
        countedIntersections: new Set(marks || []), sekiIntersections: new Set(sekiPoints.map(value => key(...value))),
        coordinates: new Set() } });
    summary.hidden = !showScore;
    if (showScore) {
      const score = calculateAreaScore(state.board, size, state.markedDead, komi);
      if (scoreText) {
        summary.textContent = scoreText;
        return;
      }
      let blackStones = 0;
      let whiteStones = 0;
      for (let row = 0; row < size; row += 1) {
        for (let col = 0; col < size; col += 1) {
          if (state.markedDead.has(key(row, col))) continue;
          if (state.board[row][col] === BLACK) blackStones += 1;
          if (state.board[row][col] === WHITE) whiteStones += 1;
        }
      }
      const result = score.winner ? `${score.winner === BLACK ? '黑' : '白'}方胜 ${score.difference} 目` : '和棋';
      summary.textContent = isComparison
        ? `黑方面积 ${score.blackArea} 点；白方面积 ${score.whiteArea} 点；黑减白 = ${score.blackArea - score.whiteArea}。这是当前局面，不计贴目和最终胜负。`
        : isNeutral || isValue
        ? `黑方面积 ${score.blackArea} 点；白方面积 ${score.whiteArea} 点；中立空点 ${score.neutralPoints} 个。只展示当前棋盘，未计算胜负。`
        : `黑：${blackStones} 棋子 + ${score.blackArea - blackStones} 空点 = ${score.blackArea}；白：${whiteStones} 棋子 + ${score.whiteArea - whiteStones} 空点 = ${score.whiteArea}；中立 ${score.neutralPoints} 点。白方加 ${score.komi} 目后：黑 ${score.blackScore}，白 ${score.whiteScore}；${result}。`;
    }
  }

  function describe(stage) {
    const state = position(stage);
    if (stage.startsWith('manual')) {
      const initial = manualBoard('manualStart');
      const score = calculateAreaScore(initial, 9, new Set(), komi);
      switch (stage) {
        case 'manualStart': return '这是九路对局的终局。双方已确认死活，没有需要移除的死棋；本例演示的是日常用棋盘对弈时，通常的数子方法。';
        case 'manualFillRight': return '先在交界处 F4 的黑空摆一颗黑子，方便整理右下角。不需要填满黑空；这里摆子只是为了数子，不是对弈落子。';
        case 'manualSwapRight': return '把 F5、G5 的两颗黑子与 H2、H3 的两颗白子交换。黑白棋子各拿出两颗再放回两颗，双方总数不变。';
        case 'manualFillTop': return '再在交界处 B7 的黑空摆一颗黑子，便于整理左边两列。';
        case 'manualSwapTop': return '再把 C7、C8 的两颗黑子与 J3、J4 的两颗白子交换，双方棋子数仍然不变。';
        case 'manualFillRemainder': return '在两块整区之外，把 C2、C3 和 D1 这三个黑空摆上黑子，方便最后数零散的点。其他黑空不必填。';
        case 'manualRectangle': return '现在右下角从 E1 到 J4，五列四行，都是黑棋或黑空。空点不必填子，也一起算；五乘四是二十。';
        case 'manualRemoveRectangle': return '拿开这块区域里现有的黑子，记住整块棋子和黑空共二十点。';
        case 'manualColumns': return '再看 A、B 两列，棋子和黑空一起算，每列九点，共十八点。';
        case 'manualRemoveColumns': return '拿开 A、B 两列里现有的黑子，记住这两列一共十八点。';
        case 'manualPair': return '再从盘上拿 C5、C4 两颗黑子，与刚才的十八颗合成第二组二十。';
        case 'manualRemovePair': return '这两颗也拿开，第二组二十数好了。';
        case 'manualRemainder': return '盘上还剩六颗黑子。因此黑方是二十加二十再加六，共四十六点。';
        case 'manualResult': return `九路棋盘共八十一点。所以白方是八十一减四十六，等于三十五点；白方加贴目 ${score.komi} 目，得到 ${score.whiteScore} 点。黑方 ${score.blackScore} 点，${score.winner ? `${score.winner === BLACK ? '黑' : '白'}方胜 ${score.difference} 目` : '双方和棋'}。`;
        default: throw new Error('未知的人工数子步骤。');
      }
    }
    const score = calculateAreaScore(state.board, size, state.markedDead, komi);
    const difference = score.blackArea - score.whiteArea;
    switch (stage) {
      case 'closingBase': return '假设双方都认为可以停着，先看连续停着怎样进入数子。';
      case 'closingBlackPass': return '黑方先停着一次，现在轮到白方。一次停着后还没有进入数子，白方也可以继续落子。';
      case 'closingBothPass': return '白方接着停着，本系统双方连续停着后进入数子确认。先核对死活；如果有争议，可以协商或恢复对弈。';
      case 'closingDead': return '假设双方已确认圈出的白子为死棋，用叉号标记。计算时按移除处理；标记不是实际提子。';
      case 'closingBlackArea': return `死棋按移除处理后，圈出黑棋和黑方空点。黑方面积共 ${score.blackArea} 点。`;
      case 'closingWhiteArea': return `圈出白棋和白方空点。白方面积共 ${score.whiteArea} 点；这里还没有加贴目。`;
      case 'closingNeutral': return `绿色菱形是中立空点，共 ${score.neutralPoints} 个，不计入黑方或白方的面积。`;
      case 'closingScore': return `假设双方已确认死活和空区。黑方面积 ${score.blackArea} 点，白方面积 ${score.whiteArea} 点，加贴目 ${score.komi} 目后为 ${score.whiteScore}。${score.winner ? `${score.winner === BLACK ? '黑' : '白'}方胜 ${score.difference} 目` : '双方和棋'}。提子数不另加。`;
      case 'compareBase': {
        const middle = Math.floor(size / 2);
        return `假设相关棋子存活。圈出上方 ${coordinate(middle - 2, middle)} 和下方 ${coordinate(middle + 2, middle)} 两处；从同一局面分别比较双方先下。`;
      }
      case 'compareUpperBlack': return '先看上方：假设黑方占住关键点，接着假设白方到最上方中立点另投。';
      case 'compareUpperBlackReply': return `白方在最上方另投后，双方各下一手。当前黑方面积 ${score.blackArea} 点，白方 ${score.whiteArea} 点，黑减白等于 ${difference}。`;
      case 'compareUpperWhite': return '回到原局面，换白方先占上方关键点，再假设黑方在它左边的缺口应手。';
      case 'compareUpperWhiteReply': {
        const other = calculateAreaScore(position('compareUpperBlackReply').board, size, new Set(), 0);
        const change = (other.blackArea - other.whiteArea) - difference;
        return `黑方左侧应手后，当前黑减白等于 ${difference}。与上方黑先、白方另投的结果相比，黑减白相差 ${change} 点；这是指定的两手比较。`;
      }
      case 'compareLowerBlack': return '再看下方：假设黑方先占关键点，白方在它右边的缺口应手。';
      case 'compareLowerBlackReply': return `白方右侧应手后，双方各下一手。当前黑方面积 ${score.blackArea} 点，白方 ${score.whiteArea} 点，黑减白等于 ${difference}。`;
      case 'compareLowerWhite': return '回到原局面，换白方先占下方关键点，再假设黑方在它左边的缺口应手。';
      case 'compareLowerWhiteReply': {
        const other = calculateAreaScore(position('compareLowerBlackReply').board, size, new Set(), 0);
        const change = (other.blackArea - other.whiteArea) - difference;
        return `黑方左侧应手后，当前黑减白等于 ${difference}。与下方黑先、白方应手的结果相比，黑减白相差 ${change} 点；这不是最终胜负。`;
      }
      case 'compareResult': {
        const diff = name => {
          const result = calculateAreaScore(position(name).board, size, new Set(), 0);
          return result.blackArea - result.whiteArea;
        };
        const upper = diff('compareUpperBlackReply') - diff('compareUpperWhiteReply');
        const lower = diff('compareLowerBlackReply') - diff('compareLowerWhiteReply');
        return `在本课指定的两手变化中，上方黑白先下的面积分差相差 ${upper} 点，下方相差 ${lower} 点，下方较大。上方黑先后白方另投，其他变化在局部应手；真实对局还要比较别的应手、先后手和全盘。`;
      }
      case 'compareOrderLower1': return '假设第一条变化：黑方先占下方。';
      case 'compareOrderLower2': return '白方不立即在下方应手，而先占上方。';
      case 'compareOrderLower3': return '黑方接着在上方左侧缺口应手。';
      case 'compareOrderLower4': return `白方再在下方右侧缺口应手。四手后黑减白等于 ${difference}。`;
      case 'compareOrderUpper1': return '回到原局面，换一条次序：黑方先占上方。';
      case 'compareOrderUpper2': return '假设白方先占下方，而不在上方应手。';
      case 'compareOrderUpper3': return '黑方接着在下方左侧缺口应手。';
      case 'compareOrderUpper4': return `白方在最上方中立点另投。四手后黑减白等于 ${difference}。`;
      case 'compareOrderResult': {
        const first = calculateAreaScore(position('compareOrderLower4').board, size, new Set(), 0);
        const second = calculateAreaScore(position('compareOrderUpper4').board, size, new Set(), 0);
        const change = (first.blackArea - first.whiteArea) - (second.blackArea - second.whiteArea);
        return `这两条假设变化都从同一局面走了四手。黑先占下方的黑减白面积差比先占上方高 ${change} 点；换其他应手或全盘条件，结论可能不同。`;
      }
      case 'initiativeBase': {
        const middle = Math.floor(size / 2);
        const liberties = getGroupInfo(state.board, middle, middle - 1).liberties.length;
        return `圈出的白子现在有 ${liberties} 口气；假设双方都重视它，黑方寻找威胁。`;
      }
      case 'initiativeAttack': return '黑方占住白子上方的一口气，白子只剩右边一口气。白方若重视这颗棋，就要考虑应手；但也可以比较弃子和别处的收益。';
      case 'initiativeAnswer': {
        const middle = Math.floor(size / 2);
        const liberties = getGroupInfo(state.board, middle, middle - 1).liberties.length;
        return `白方在右边连接白棋，原来被打吃的白子加入白棋串，现在共有 ${liberties} 口气。接下来轮到黑方。`;
      }
      case 'initiativeElsewhere': return '白方选择局部应手后，黑方假设转到上方另投。这样黑方先在局部制造威胁，又能先到别处；这是本例先手的思路。';
      case 'initiativeIgnore': return '回到黑方打吃后，假设白方不连接，而到上方另投。原来的白子仍只有一口气，黑方接下来可以提它。';
      case 'initiativeCapture': return '黑方占住最后一口气，提掉那颗白子。这说明忽略威胁可能付出代价；是否值得应手仍要比较全盘。';
      case 'initiativeQuietBase': return '黑白棋墙之间有中立空点；观察黑方占上方一点后，白方是否一定要在附近应手。';
      case 'initiativeQuietBlack': return '黑方填入上方一个中立点。本例这一手没有形成需要白方立即局部应对的打吃；不要仅凭是中立点就判断所有局面。';
      case 'initiativeQuietWhite': return '假设白方不在上方应手，而在下方另投。白方有机会脱先，黑方没有靠上一手迫使白方局部回应，这是后手的基本思路。实际次序仍须比较全盘。';
      case 'valueBase': return '假设相关棋子存活。中间是黑白接触的空区，左侧两个空点通过缺口与它连通。先比较同一局面，不计算贴目和最终胜负。';
      case 'valueSmallBlack': return '黑方占上方中立点，本例黑方面积增加 1 点。请记住，这是黑方单手所得。';
      case 'valueSmallWhite': return '回到原局面，换白方先占同一点，白方面积增加 1 点。黑先与白先的黑白面积分差相差 2 点，不是黑方单手增加 2 点。';
      case 'valueKeyBlack': return '回到原局面，黑方占中间关键点，切断左侧空区与白棋的连通。当前黑方面积增加 3 点：一颗黑棋和两个黑方空点。';
      case 'valueKeyWhite': return '回到原局面，白方先占中间关键点，当前白方面积增加 1 点。与黑方先占的单手结果比较，黑白面积分差相差 4 点；还必须考虑应手。';
      case 'valueBlackReply': return '假设黑方先占关键点，白方接着在上方中立点另投。两手后，黑方面积比原局面增加 3 点，白方增加 1 点。';
      case 'valueWhiteReply': return '假设白方先占关键点，黑方接着在左侧缺口应手。两手后，黑方面积比原局面增加 2 点，白方增加 1 点。与另一条两手变化相比，黑白面积分差相差 1 点；这不是最终胜负或所有后续的保证。';
      case 'overview': return isNeutral ? '假设双方棋子都存活。先看黑白棋墙、棋盘边界和空点。' : '先看看黑白棋子和棋墙之间的空点。';
      case 'black': return `绿圈是黑棋，深色方块是黑方单独包围的空点。棋子和空点一起数，黑方面积共 ${score.blackArea} 点。`;
      case 'white': return `红圈是白棋，浅色圆点是白方单独包围的空点。棋子和空点一起数，白方面积共 ${score.whiteArea} 点。`;
      case 'neutral': return `绿色菱形是同时接触黑白双方的中立点，共 ${score.neutralPoints} 个，不算给任何一方。`;
      case 'wide': return '黑白棋墙之间有两列相连的空点。判断整片空区时，要沿上下左右的空点一起观察。';
      case 'wideLeft': return '圈出的空点直接挨着黑棋，没有直接挨着白棋；但它与右边的空点连通。';
      case 'wideRight': return '圈出的另一列空点直接挨着白棋，也与左边空点连通。两列是同一片空区。';
      case 'wideNeutral': return `整片相连的空区同时接触黑白棋，因此本例这 ${score.neutralPoints} 个空点都不算任何一方的空地。`;
      case 'neutralFilled': return `假设黑方在中间填一个中立点：它变成黑棋，黑方面积为 ${score.blackArea}，中立空点剩 ${score.neutralPoints} 个。这里只比较本例一步，不代表所有局面的后续。`;
      case 'result': return `黑方 ${score.blackScore}，白方 ${score.whiteArea} 加上所选的 ${score.komi} 目贴目等于 ${score.whiteScore}。${score.winner ? `${score.winner === BLACK ? '黑' : '白'}方胜 ${score.difference} 目` : '双方和棋'}。提子数不另加。`;
      case 'blackWins': return `在另一种局面中，黑方 ${score.blackScore}，白方加贴目后 ${score.whiteScore}，黑方胜 ${score.difference} 目。不同局面要分别计算。`;
      case 'deadStart': {
        const [row, col] = deadPoint();
        return `观察 ${coordinate(row, col)} 的白棋：白棋是死棋，可以拿走， 这部分空点将归黑方所有。`;
      }
      case 'deadMarked': return '先用叉号标记双方确认的死棋。计算结果时，这颗白棋按移除处理；标记本身不是一次实际提子。';
      case 'deadRemoved': return '数子时移除已确认的死棋。这里原来的白棋位置变成黑方包围的空点，再计算棋子和空点。';
      case 'size9':
      case 'size13':
      case 'size19': {
        const half = size * size / 2;
        const komiHalf = score.komi / 2;
        const threshold = minimumWinningBlackCount(size, score.komi);
        return `${size} 路棋盘共 ${size * size} 个交叉点。这是一个展示胜负的简单示例，只数黑方。正式贴目是 ${score.komi} 目；可以只数黑方，贴目除以二为 ${halfKomiLabel(score.komi)}（${komiHalf}），半盘 ${half} 加 ${halfKomiLabel(score.komi)} 的胜棋线是 ${half + komiHalf}，所以黑方至少要 ${threshold} 子才赢；${threshold - 1} 子不赢。`;
      }
      default: throw new Error('未知的数子课程步骤。');
    }
  }

  function showStage(stage) {
    const state = position(stage);
    const options = {};
    if (stage.startsWith('manual')) {
      if (stage === 'manualFillRight') options.focuses = manualFillRight;
      else if (stage === 'manualSwapRight') options.focuses = manualRight;
      else if (stage === 'manualFillTop') options.focuses = manualFillTop;
      else if (stage === 'manualSwapTop') options.focuses = manualTop;
      else if (stage === 'manualFillRemainder') options.focuses = manualFillRemainder;
      else if (stage === 'manualRectangle' || stage === 'manualColumns') {
        const area = stage === 'manualRectangle' ? manualRectangle : manualColumns;
        options.focuses = area.filter(([row, col]) => state.board[row][col] === BLACK);
        options.blackEmpty = area;
      }
      else if (stage === 'manualPair') options.focuses = manualPair;
      else if (stage === 'manualRemainder' || stage === 'manualResult') options.selectedColors = [BLACK];
    } else if (stage.startsWith('closing')) {
      if (stage === 'closingDead') options.focus = deadPoint();
      if (stage === 'closingBlackArea') {
        options.owners = [BLACK];
        options.selectedColors = [BLACK];
      } else if (stage === 'closingWhiteArea') {
        options.owners = [WHITE];
        options.selectedColors = [WHITE];
      } else if (stage === 'closingNeutral') options.owners = ['neutral'];
      else if (stage === 'closingScore') {
        options.owners = [BLACK, WHITE, 'neutral'];
        options.showScore = true;
      }
    } else if (stage.startsWith('compare')) {
      const middle = Math.floor(size / 2);
      const upper = middle - 2;
      const lower = middle + 2;
      const focuses = {
        compareUpperBlack: [upper, middle], compareUpperBlackReply: [0, middle],
        compareUpperWhite: [upper, middle], compareUpperWhiteReply: [upper, middle - 1],
        compareLowerBlack: [lower, middle], compareLowerBlackReply: [lower, middle + 1],
        compareLowerWhite: [lower, middle], compareLowerWhiteReply: [lower, middle - 1],
        compareOrderLower1: [lower, middle], compareOrderLower2: [upper, middle],
        compareOrderLower3: [upper, middle - 1], compareOrderLower4: [lower, middle + 1],
        compareOrderUpper1: [upper, middle], compareOrderUpper2: [lower, middle],
        compareOrderUpper3: [lower, middle - 1], compareOrderUpper4: [0, middle]
      };
      if (stage === 'compareBase' || stage === 'compareResult' || stage === 'compareOrderResult') options.focuses = [[upper, middle], [lower, middle]];
      else options.focus = focuses[stage];
      options.owners = [BLACK, WHITE, 'neutral'];
      options.showScore = true;
    } else if (stage.startsWith('initiative')) {
      const middle = Math.floor(size / 2);
      const focuses = {
        initiativeBase: [middle, middle - 1], initiativeAttack: [middle - 1, middle - 1],
        initiativeAnswer: [middle, middle], initiativeElsewhere: [0, middle],
        initiativeIgnore: [0, middle], initiativeCapture: [middle, middle],
        initiativeQuietBlack: [0, middle], initiativeQuietWhite: [size - 1, middle]
      };
      options.focus = focuses[stage];
    } else if (stage.startsWith('value')) {
      const middle = Math.floor(size / 2);
      options.owners = [BLACK, WHITE, 'neutral'];
      if (stage !== 'valueBase') options.focus = stage.startsWith('valueSmall') ? [0, middle]
        : stage === 'valueBlackReply' ? [0, middle]
          : stage === 'valueWhiteReply' ? [middle, middle - 1] : [middle, middle];
      options.showScore = true;
    } else if (stage === 'black' || stage === 'deadRemoved') {
      options.owners = [BLACK];
      options.selectedColors = [BLACK];
    } else if (stage === 'white') {
      options.owners = [WHITE];
      options.selectedColors = [WHITE];
    } else if (stage === 'neutral' || stage === 'wideNeutral') options.owners = ['neutral'];
    else if (stage === 'wideLeft' || stage === 'wideRight') {
      options.owners = ['neutral'];
      const middle = Math.floor(size / 2);
      options.focus = [middle, middle + (stage === 'wideRight' ? 1 : 0)];
    } else if (stage === 'neutralFilled') {
      options.owners = [BLACK, WHITE, 'neutral'];
      options.focus = [Math.floor(size / 2), Math.floor(size / 2)];
    }
    else if (stage === 'result' || stage === 'blackWins') options.owners = [BLACK, WHITE, 'neutral'];
    else if (stage.startsWith('size')) options.owners = [BLACK, WHITE];
    if (stage === 'deadStart') options.focus = deadPoint();
    options.showScore ||= ['result', 'blackWins', 'deadMarked', 'deadRemoved', 'neutralFilled'].includes(stage);
    publish(state, options);
  }

  function stop() {
    playing = false;
    sequence += 1;
    if (timer !== null) window.clearTimeout(timer);
    timer = null;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    activeSpeech = null;
    playButton.textContent = '▶ 播放';
  }

  function speak(text, kind, token, onEnd, onError) {
    const utterance = new SpeechSynthesisUtterance(String(text).replace(/^\s*\d+\s*\/\s*\d+\s*[:：]\s*/, ''));
    utterance.lang = 'zh-CN';
    utterance.volume = Number(volume.value) / 100;
    utterance.rate = rate();
    activeSpeech = { text, kind, onError };
    utterance.onend = () => {
      if (token !== sequence) return;
      activeSpeech = null;
      onEnd?.();
    };
    utterance.onerror = () => {
      if (token !== sequence) return;
      activeSpeech = null;
      onError?.();
    };
    window.speechSynthesis.speak(utterance);
  }

  function say(text, state = '', spokenText = text) {
    setFeedback(text, state);
    if (!voice) return;
    if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
      setFeedback(`${text}（当前浏览器不支持语音，可继续阅读文字。）`, state);
      return;
    }
    const token = ++sequence;
    window.speechSynthesis.cancel();
    speak(spokenText, 'feedback', token, null, () => setFeedback(`${text}（语音播放失败，可继续阅读文字。）`, state));
  }

  function updateButtons() {
    for (const button of content.querySelectorAll('[data-mode]')) {
      button.setAttribute('aria-pressed', String(button.dataset.mode === mode
        && Number(button.dataset.index) === (profile === 'score' && mode === 'practice' ? practiceGroup
          : profile === 'score' && mode === 'quiz' ? quizGroup : index)));
    }
    sizeSelect.value = String(size);
    sizeSelect.disabled = (mode === 'demo' && courseDemos[index].stages[0] === 'manualStart')
      || (profile === 'score' && mode === 'practice' && coursePractices[index].action === 'manual-count');
    if (komiSelect) komiSelect.value = String(komi);
    const pending = mode === 'demo' && courseDemos[index].pending;
    controls.querySelector('[data-action="previous"]').disabled = mode !== 'demo' || pending || step === 0;
    controls.querySelector('[data-action="next"]').disabled = mode !== 'demo' || pending || step === courseDemos[index].stages.length - 1;
    playButton.disabled = mode !== 'demo' || pending;
    if (isClosing) {
      const flow = mode === 'practice' && coursePractices[index].action === 'flow' && closingGame;
      controls.querySelector('[data-action="pass"]').disabled = !flow || closingGame.scoring || closingGame.finished;
      controls.querySelector('[data-action="confirm-score"]').disabled = !flow || !closingGame.scoring || !closingDead.has(key(...deadPoint()));
    }
  }

  function showDemo() {
    const stage = courseDemos[index].stages[step];
    if (stage.startsWith('size') && size !== Number(stage.slice(4))) {
      size = Number(stage.slice(4));
      komi = defaultKomi(size);
      saveSettings();
    }
    showStage(stage);
    const text = describe(stage);
    setFeedback(`${step + 1} / ${courseDemos[index].stages.length}：${text}`);
    updateButtons();
    return text;
  }

  function scheduleNext(token) {
    if (!playing || token !== sequence) return;
    if (step === courseDemos[index].stages.length - 1) {
      stop();
      return;
    }
    timer = window.setTimeout(() => {
      timer = null;
      if (!playing || token !== sequence) return;
      step += 1;
      narrate(showDemo());
    }, 900 / rate());
  }

  function narrate(text) {
    const token = sequence;
    if (!voice) {
      scheduleNext(token);
      return;
    }
    if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
      setFeedback(`${text}（当前浏览器不支持语音，可继续阅读文字。）`);
      scheduleNext(token);
      return;
    }
    speak(text, 'demo', token, () => scheduleNext(token), () => {
      setFeedback(`${text}（语音播放失败，可继续阅读文字。）`);
      scheduleNext(token);
    });
  }

  function start() {
    if (mode !== 'demo' || courseDemos[index].pending) return;
    stop();
    if (step === courseDemos[index].stages.length - 1) step = 0;
    playing = true;
    playButton.textContent = 'Ⅱ 暂停';
    narrate(showDemo());
  }

  function practiceState() {
    const practice = coursePractices[index];
    if (isClosing) return position(practice.owner === 'dead' ? 'closingBothPass' : 'closingDead');
    if (isValue || isInitiative || isComparison) return position(practice.stage);
    return position(practice.owner === 'dead' ? 'deadStart' : practice.board === 'wide' ? 'wide' : 'overview');
  }

  function matchesPractice(practice, state, row, col) {
    if (isClosing) {
      if (practice.owner === 'dead') return key(row, col) === key(...deadPoint());
      return !state.board[row][col] && getAreaOwnership(state.board, size, state.markedDead)[row][col] === practice.owner;
    }
    if (isValue || isInitiative || isComparison) return key(row, col) === key(...studyTarget(practice.target));
    if (practice.owner === 'dead') return key(row, col) === key(...deadPoint());
    if (getAreaOwnership(state.board, size)[row][col] !== practice.owner) return false;
    return practice.side !== 'black' || col === Math.floor(size / 2);
  }

  function studyTarget(target) {
    const middle = Math.floor(size / 2);
    if (target === 'small') return [0, middle];
    if (target === 'key') return [middle, middle];
    if (target === 'throat') return [middle, middle - 1];
    if (target === 'attack') return [middle - 1, middle - 1];
    if (target === 'connect') return [middle, middle];
    if (target === 'awayTop') return [0, middle];
    if (target === 'awayBottom') return [size - 1, middle];
    if (target === 'upper') return [middle - 2, middle];
    if (target === 'lower') return [middle + 2, middle];
    if (target === 'upperLeft') return [middle - 2, middle - 1];
    if (target === 'lowerLeft') return [middle + 2, middle - 1];
    if (target === 'lowerRight') return [middle + 2, middle + 1];
    throw new Error('未知的官子练习目标。');
  }

  function showPractice() {
    complete = false;
    if (manualAnswer) manualAnswer.hidden = true;
    const practice = coursePractices[index];
    prompt.textContent = practice.prompt || '';
    if (profile === 'score' && practice.action === 'manual-count' && isManualCountExerciseBoard(manualCountBoard)) {
      if (!manualExercise) manualExercise = createManualCountExercise(manualCountBoard, komi);
      showManualExercise();
      updateButtons();
      return;
    }
    if (profile === 'score' && ['count-row', 'manual-count'].includes(practice.action)) {
      const state = countingState(practice.action);
      publish(state, { marks: countMarks });
      say(prompt.textContent);
      updateButtons();
      return;
    }
    if (profile === 'score' && practice.action === 'winner') {
      const state = savedPracticeState(0);
      if (!state) throw new Error('题库中缺少胜负示例棋局。');
      resultExercise = createScoreResultExercise(state.board, komi);
      showResultExercise();
      return;
    }
    if (isClosing && coursePractices[index].action === 'flow') {
      closingGame = createGame(size, { board: position('closingBase').board });
      closingDead = new Set();
      publish({ board: closingGame.board, markedDead: closingDead, game: closingGame });
      say(prompt.textContent);
      updateButtons();
      return;
    }
    const middle = Math.floor(size / 2);
    const focus = isInitiative && !coursePractices[index].stage.startsWith('initiativeQuiet') ? [middle, middle - 1] : null;
    const focuses = isComparison && coursePractices[index].stage === 'compareBase' ? [studyTarget('upper'), studyTarget('lower')] : [];
    publish(practiceState(), { focus, focuses });
    say(prompt.textContent);
    updateButtons();
  }

  function showManualExercise(result = null, hintPoint = null, wrong = null) {
    const stage = manualExercise.stage;
    const answerStage = stage.kind === 'number' || stage.kind === 'winner';
    prompt.textContent = stage.prompt;
    manualAnswer.hidden = !answerStage;
    manualNumber.hidden = stage.kind !== 'number';
    manualWinner.hidden = stage.kind !== 'winner';
    manualAnswerLabel.textContent = stage.kind === 'winner' ? '选择胜负' : '输入答案';
    manualAnswerLabel.htmlFor = stage.kind === 'winner' ? 'scoreManualWinner' : 'scoreManualNumber';
    if (result?.advanced) {
      manualNumber.value = '';
      manualWinner.value = '';
    }

    const focuses = [...manualExercise.selected].map(value => value.split(',').map(Number));
    const targets = manualExercise.targets.filter(([row, col]) => !manualExercise.selected.has(`${row},${col}`));
    const done = stage.kind === 'done';
    publish({ board: manualExercise.board, markedDead: new Set(), game: null },
      { focuses, wrong, marks: manualExercise.counted, highlightPoints: hintPoint ? [hintPoint] : [],
        ...(targets.length ? { targetPoints: targets } : {}),
        ...(done ? { owners: [BLACK, WHITE, 'neutral'], showScore: true,
          scoreText: `黑方：10＋20＋12＝${manualExercise.score.blackArea} 点；白方 81－42＝${manualExercise.score.whiteArea} 点；白方加贴目 ${komi} 目后为 ${manualExercise.score.whiteScore} 点；${manualExercise.score.winner === BLACK ? '黑' : '白'}方胜 ${manualExercise.score.difference} 目。` } : {}) });
    complete = done;
    if (result) say(`${result.message}${result.advanced ? ` ${stage.prompt}` : ''}`,
      result.correct ? result.advanced ? 'success' : '' : 'error');
    else say(stage.prompt);
  }

  function showResultExercise(result = null, wrong = null) {
    const stage = resultExercise.stage;
    prompt.textContent = stage.prompt;
    manualAnswer.hidden = true;
    const targetPoints = resultExercise.targets;
    const state = { board: resultExercise.board, markedDead: new Set(), game: null };
    publish(state, {
      wrong, targetPoints: stage.kind === 'seki' ? [] : targetPoints,
      sekiPoints: stage.kind === 'seki' ? targetPoints : [],
      ...(stage.kind === 'done' ? { owners: [BLACK, WHITE], showScore: true } : {}),
      ...(stage.kind === 'fill' || stage.kind === 'done' ? { countNumbers: resultExercise.numbered } : {})
    });
    complete = stage.kind === 'done';
    if (result) say(result.message, result.correct ? result.advanced ? 'success' : '' : 'error');
    else say(stage.prompt);
    updateButtons();
  }

  function countingState(action) {
    return { board: action === 'manual-count' ? manualCountBoard : createEmptyBoard(size), markedDead: new Set(), game: null };
  }

  function isCountTarget(action, state, row, col) {
    if (action === 'count-row') return row === 0;
    return state.board[row][col] === BLACK
      || (!state.board[row][col] && getAreaOwnership(state.board, size)[row][col] === BLACK);
  }

  function finishCount(reference = false) {
    const practice = coursePractices[index];
    const state = countingState(practice.action);
    if (reference) {
      for (let row = 0; row < size; row += 1) {
        for (let col = 0; col < size; col += 1) {
          if (isCountTarget(practice.action, state, row, col)) countMarks.add(key(row, col));
        }
      }
    }
    const score = practice.action === 'manual-count' ? calculateAreaScore(state.board, size) : null;
    const total = score ? score.blackArea : size;
    publish(state, { marks: countMarks,
      ...(reference && practice.action === 'manual-count' ? { owners: [BLACK, WHITE, 'neutral'], showScore: true } : {}) });
    const text = countMarks.size === total
      ? practice.action === 'count-row'
        ? `这一行有 ${size} 个交叉点，${size} 行共 ${size} × ${size} = ${size * size} 个交叉点。`
        : reference
          ? `黑方 ${score.blackArea} 点，白方 ${score.whiteArea} 点，中立 ${score.neutralPoints} 点。白方加当前贴目后，再比较双方得分。`
          : `黑方 ${score.blackArea} 点已数完。请继续自己数白方和中立点，再用参考答案核对。`
      : `已标记 ${countMarks.size} 个点；可继续点击，再次点击可取消。`;
    say(`${reference ? '参考答案：' : ''}${text}`, !reference && countMarks.size === total ? 'success' : '');
  }

  function finishWinner(reference = false) {
    if (!resultExercise) return;
    let finalResult = null;
    while (!resultExercise.complete) {
      const result = resultExercise.answer();
      finalResult = result;
      if (!result.advanced) break;
    }
    if (!finalResult && resultExercise.complete) finalResult = resultExercise.answer();
    showResultExercise({ ...finalResult, message: `${reference ? '参考答案：' : '胜负示例完成。'}${finalResult?.message || ''}` });
  }

  function finishPractice(row, col, reference = false) {
    const practice = coursePractices[index];
    const state = practiceState();
    let text;
    if (isClosing) {
      if (practice.owner === 'dead') state.markedDead.add(key(row, col));
      const ownerName = practice.owner === BLACK ? '黑方空点' : practice.owner === WHITE ? '白方空点' : '中立空点';
      publish(state, practice.owner === 'dead' ? { focus: [row, col] } : { owners: [practice.owner], focus: [row, col] });
      text = practice.owner === 'dead'
        ? `标记 ${coordinate(row, col)} 的白子。${describe('closingDead')}`
        : `${coordinate(row, col)} 是${ownerName}。先按约定处理死棋，再判断整个连通空区。`;
    } else if (isComparison) {
      const game = createGame(size, { board: state.board, turn: practice.color });
      if (!playStone(game, row, col)) throw new Error('官子大小比较练习的正确着法不合法。');
      state.board = game.board;
      state.game = game;
      publish(state, { owners: [BLACK, WHITE, 'neutral'], focus: [row, col], showScore: true });
      text = `${practice.color === BLACK ? '黑' : '白'}棋下在 ${coordinate(row, col)}。${describe(practice.after)}`;
    } else if (isInitiative) {
      const game = createGame(size, { board: state.board, turn: practice.color });
      if (!playStone(game, row, col)) throw new Error('先手与后手练习的正确着法不合法。');
      state.board = game.board;
      state.game = game;
      publish(state, { focus: [row, col] });
      text = `${practice.color === BLACK ? '黑' : '白'}棋下在 ${coordinate(row, col)}。${describe(practice.after)}`;
    } else if (isValue) {
      const before = calculateAreaScore(state.board, size, state.markedDead, 0);
      const game = createGame(size, { board: state.board, turn: practice.color });
      if (!playStone(game, row, col)) throw new Error('官子目数练习的正确着法不合法。');
      state.board = game.board;
      state.game = game;
      const after = calculateAreaScore(state.board, size, state.markedDead, 0);
      publish(state, { owners: [BLACK, WHITE, 'neutral'], focus: [row, col], showScore: true });
      text = `${practice.color === BLACK ? '黑' : '白'}棋下在 ${coordinate(row, col)}。这一手后，黑方面积增加 ${after.blackArea - before.blackArea} 点，白方面积增加 ${after.whiteArea - before.whiteArea} 点。只比较当前局面，还要考虑后续。`;
    } else if (practice.owner === 'dead') {
      state.markedDead.add(key(row, col));
      publish(state, { showScore: true });
      text = `标记 ${coordinate(row, col)} 的白棋。${describe('deadMarked')}`;
    } else if (practice.action === 'play') {
      const before = calculateAreaScore(state.board, size, state.markedDead, komi);
      const game = createGame(size, { board: state.board });
      if (!playStone(game, row, col)) throw new Error('中立点练习的正确着法不合法。');
      state.board = game.board;
      state.game = game;
      const after = calculateAreaScore(state.board, size, state.markedDead, komi);
      publish(state, { owners: [BLACK, WHITE, 'neutral'], focus: [row, col], showScore: true });
      text = `黑棋下在 ${coordinate(row, col)}。本例黑方面积增加 ${after.blackArea - before.blackArea} 点，中立空点减少 ${before.neutralPoints - after.neutralPoints} 个。`;
    } else {
      publish(state, { owners: [practice.owner], selectedColors: practice.owner === 'neutral' ? [] : [practice.owner] });
      const description = practice.board === 'wide' ? describe('wideNeutral')
        : practice.owner === 'neutral' ? describe('neutral') : describe(practice.owner === BLACK ? 'black' : 'white');
      text = `${coordinate(row, col)} 是${practice.owner === BLACK ? '黑方空点' : practice.owner === WHITE ? '白方空点' : '中立点'}。${description}`;
    }
    complete = true;
    prompt.textContent = '练习完成。点击重置可以再试一次。';
    say(`${reference ? '参考答案：' : '答对了！'}${text}`, reference ? '' : 'success');
    updateButtons();
  }

  function showQuiz() {
    const quiz = courseQuizzes[index];
    if (isInitiative || isComparison || isClosing) showStage(quiz.stage);
    else if (profile === 'score') {
      const item = loadedScoreBank.quizzes[index];
      if (!item?.steps?.[0]) throw new Error('问答练习缺少题库棋局。');
      const board = libertyPosition(item.steps[0], size).board;
      publish({ board, markedDead: new Set(), game: null });
    } else publish(position(quiz.stage));
    questionElement.replaceChildren();
    const question = document.createElement('p');
    question.textContent = quiz.question;
    questionElement.append(question);
    quiz.answers.forEach((answer, answerIndex) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = answer;
      button.addEventListener('click', () => {
        const correct = answerIndex === (quiz.label === '贴目与胜负'
          ? komi < 1 ? 0 : komi === 1 ? 2 : 1
          : quiz.correct);
        for (const option of questionElement.querySelectorAll('button')) option.classList.remove('answer-correct', 'answer-incorrect');
        button.classList.add(correct ? 'answer-correct' : 'answer-incorrect');
        const explanation = quiz.label === '贴目与胜负'
          ? komi < 1
            ? `黑方在天元多一颗黑子，因此黑方先领先 1 点。白方只加 ${komi} 目贴目，仍少 ${1 - komi} 目，所以黑方胜 ${1 - komi} 目。`
            : komi === 1
              ? '黑方在天元多一颗黑子，原本领先 1 点；白方加上 1 目贴目后，双方相同，所以是和棋。'
              : `黑方在天元多一颗黑子，原本领先 1 点。白方加上 ${komi} 目贴目，抵消黑方多出的 1 点后还多 ${komi - 1} 目，所以白方胜 ${komi - 1} 目。`
          : quiz.explanation;
        say(`${correct ? '答对了！' : '再想一想。'}${explanation}`, correct ? 'success' : 'error');
        if (correct) for (const option of questionElement.querySelectorAll('button')) option.disabled = true;
      });
      questionElement.append(button);
    });
    say('请选择一个答案。', '', quizNarration(question.textContent, quiz.answers));
    updateButtons();
  }

  function select(nextMode, nextIndex = 0) {
    stop();
    if (nextMode !== 'none') active = true;
    manualCountRequest += 1;
    manualExercise = null;
    resultExercise = null;
    if (manualAnswer) {
      manualAnswer.hidden = true;
      manualNumber.value = '';
      manualWinner.value = '';
    }
    mode = nextMode;
    index = nextIndex;
    step = 0;
    complete = false;
    if (((mode === 'demo' && courseDemos[index].stages[0] === 'manualStart')
      || (profile === 'score' && mode === 'practice' && ['manual-count', 'winner'].includes(coursePractices[index].action))) && size !== 9) {
      size = 9;
      komi = defaultKomi(size);
      saveSettings();
    }
    countMarks.clear();
    questionElement.replaceChildren();
    if (mode === 'demo' && courseDemos[index].pending) {
      setBoard({ size, board: createEmptyBoard(size) });
      summary.hidden = true;
      prompt.textContent = '人工手动数子的棋局与讲解待配置。';
      setFeedback('人工手动数子：请先在题库编辑器中保存对局棋谱，教学讲解待配置。');
      updateButtons();
    }
    else if (mode === 'demo') start();
    else if (mode === 'practice') {
      if (profile === 'score' && coursePractices[index].action === 'manual-count' && loadManualCountBoard) {
        void refreshManualCount(true);
      } else {
        manualCountStatus = 'ready';
        showPractice();
      }
    }
    else if (mode === 'quiz') showQuiz();
    else {
      setBoard({ size, board: createEmptyBoard(size) });
      summary.hidden = true;
      prompt.textContent = isClosing ? '选择一道练习，体验停着、确认和数子。' : isComparison ? '选择一道练习，比较双方先下和应手。' : isInitiative ? '选择一道练习，观察威胁、应手或脱先。' : isValue ? '选择一道练习，观察落子和应手后的面积变化。' : isNeutral ? '选择一道练习，辨认空区或填入中立点。' : '选择一道练习，辨认区域或标记死棋。';
      setFeedback('请选择一个动态观察主题，或选择一道练习题。');
      updateButtons();
    }
  }

  function selectPractice(group, choice = 0) {
    practiceGroup = group;
    practiceChoice = choice;
    select('practice', scorePracticeGroups[group][choice]);
  }

  async function refreshManualCount(show = false) {
    if (!active || !loadManualCountBoard || mode !== 'practice' || coursePractices[index].action !== 'manual-count') return;
    const request = ++manualCountRequest;
    const needsDisplay = show || manualCountStatus !== 'ready';
    manualCountStatus = 'loading';
    if (needsDisplay) {
      prompt.textContent = '正在载入人工数子练习棋局。';
      setFeedback('正在载入人工数子练习棋局。');
      setBoard({ size: 9, board: createEmptyBoard(9) });
      summary.hidden = true;
    }
    updateButtons();
    try {
      const board = await loadManualCountBoard();
      createGame(9, { board });
      if (request !== manualCountRequest || mode !== 'practice' || coursePractices[index].action !== 'manual-count') return;
      const changed = JSON.stringify(board) !== JSON.stringify(manualCountBoard);
      if (changed) {
        countMarks.clear();
        manualExercise = null;
      }
      manualCountBoard = board.map(row => [...row]);
      manualCountStatus = 'ready';
      if (changed || needsDisplay) showPractice();
      if ((changed || needsDisplay) && calculateAreaScore(manualCountBoard, 9).blackArea === 0) {
        setFeedback('本局黑方没有计数点；可点击参考答案查看白方和中立点。');
      }
    } catch (error) {
      if (request !== manualCountRequest || mode !== 'practice' || coursePractices[index].action !== 'manual-count') return;
      manualCountStatus = 'error';
      manualAnswer.hidden = true;
      setBoard({ size: 9, board: createEmptyBoard(9) });
      summary.hidden = true;
      prompt.textContent = '人工数子练习棋局载入失败，请点击重置重试。';
      setFeedback(`${prompt.textContent}${error.message}`, 'error');
    }
  }

  function selectQuiz(group, choice = 0) {
    quizGroup = group;
    quizChoice = choice;
    select('quiz', scoreQuizGroups[group][choice]);
  }

  let topicMenus;
  if (profile === 'score') {
    topicMenus = createPendingTopicMenus({
      prefix: profile, topics: scoreTopics,
      modeTopics: { demo: [
        { label: '01 胜负示例' },
        { label: '02 人工手动数子' }
      ], practice: scoreTopics, quiz: [
        { label: '01 如何数子' },
        { label: '02 棋子与围空' },
        { label: '03 贴目与胜负' },
        { label: '04 确认死棋后数子' },
        { label: '05 人工手动数子' }
      ] },
      publishedChoices(itemMode, itemIndex) {
        if (itemMode === 'demo') {
          if (itemIndex === 0) return [
            { label: '01. 9 路', value: 0 },
            { label: '02. 13 路', value: 1 },
            { label: '03. 19 路', value: 2 }
          ];
          return [{ label: `01. ${courseDemos[itemIndex].label}`, value: itemIndex }];
        }
        const groups = itemMode === 'practice' ? scorePracticeGroups : scoreQuizGroups;
        const items = itemMode === 'practice' ? coursePractices : courseQuizzes;
        return groups[itemIndex].map((entry, value) => ({
          label: `${String(value + 1).padStart(2, '0')}. ${items[entry].label}`, value
        }));
      },
      pendingGroups: (itemMode, itemIndex) => [
        `${{ demo: 'demos', practice: 'practices', quiz: 'quizzes' }[itemMode]}:${itemMode === 'demo' && itemIndex === 1 ? 4 : itemIndex}`
      ],
      select(itemMode, itemIndex, choice) {
        if (itemMode === 'practice') selectPractice(itemIndex, choice);
        else if (itemMode === 'quiz') selectQuiz(itemIndex, choice);
        else {
          if (itemMode === 'demo' && itemIndex === 0) {
            stop();
            mode = itemMode;
            index = itemIndex;
            step = choice;
            complete = false;
            countMarks.clear();
            questionElement.replaceChildren();
            const text = showDemo();
            narrate(text);
          } else select(itemMode, itemIndex);
        }
      },
      getSize: () => size,
      setSize: value => { size = value; },
      navigation: { container: practiceNavigation, previous: previousExercise, next: nextExercise },
      onUnavailable: () => setFeedback('待配置棋局已变化，请重新选择。', 'error')
    });
  } else {
    createDirectTopicMenus({
      prefix: profile, demos: courseDemos, practices: coursePractices, quizzes: courseQuizzes, select
    });
  }

  if (profile === 'score') {
    manualAnswer.addEventListener('submit', event => {
      event.preventDefault();
      if (!active || mode !== 'practice' || !manualExercise || manualCountStatus !== 'ready') return;
      const value = manualExercise.stage.kind === 'winner' ? manualWinner.value : manualNumber.value;
      showManualExercise(manualExercise.submit(value));
    });
  }

  controls.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const action = button.dataset.action;
    if (action === 'reset') select(mode, index);
    else if (isClosing && action === 'pass' && mode === 'practice' && coursePractices[index].action === 'flow') {
      if (!passTurn(closingGame)) {
        say('现在不能停着；请先选择或重置完整终局流程。', 'error');
        return;
      }
      if (closingGame.scoring) {
        prompt.textContent = '假设双方已确认左侧白子为死棋，请点击它标记。';
        say('白方停着，双方连续停着，进入数子确认。假设双方已确认左侧白子为死棋，请点击它标记。');
      } else {
        prompt.textContent = '黑方已停着，请再点击一次“停着”，由白方停着。';
        say(prompt.textContent);
      }
      publish({ board: closingGame.board, markedDead: closingDead, game: closingGame });
      updateButtons();
    } else if (isClosing && action === 'confirm-score' && mode === 'practice' && coursePractices[index].action === 'flow') {
      if (!closingDead.has(key(...deadPoint())) || !finishScoring(closingGame)) {
        say('请先完成双方停着并标记本例已确认的死棋。', 'error');
        return;
      }
      complete = true;
      publish({ board: closingGame.board, markedDead: closingDead, game: closingGame }, { owners: [BLACK, WHITE, 'neutral'], showScore: true });
      prompt.textContent = '数子完成。点击重置可以重新练习。';
      say(`双方假设已确认数子结果。${describe('closingScore')}`, 'success');
      updateButtons();
    }
    else if (action === 'play') {
      if (playing) stop();
      else start();
    } else if ((action === 'previous' || action === 'next') && mode === 'demo') {
      const next = step + (action === 'next' ? 1 : -1);
      if (next < 0 || next >= courseDemos[index].stages.length) return;
      stop();
      step = next;
      narrate(showDemo());
    } else if (action === 'voice') {
      const wasPlaying = playing;
      stop();
      voice = !voice;
      voiceButton.setAttribute('aria-pressed', String(voice));
      voiceButton.textContent = voice ? '语音开' : '语音关';
      if (wasPlaying) {
        playing = true;
        playButton.textContent = 'Ⅱ 暂停';
        narrate(showDemo());
      }
    }
  });

  sizeSelect.addEventListener('change', () => {
    const nextSize = Number(sizeSelect.value);
    if (!BOARD_SIZES.includes(nextSize)) throw new Error('不支持的棋盘尺寸。');
    if (nextSize === size) return;
    size = nextSize;
    komi = defaultKomi(size);
    saveSettings();
    if (mode === 'demo' && courseDemos[index].stages[0]?.startsWith('size')) {
      stop();
      step = courseDemos[index].stages.indexOf(`size${size}`);
      say(showDemo());
    } else select(mode, index);
  });

  if (komiSelect) komiSelect.addEventListener('change', () => {
    const value = Number(komiSelect.value);
    if (!KOMI_OPTIONS.includes(value)) throw new Error('不支持的贴目设置。');
    if (value === komi) return;
    komi = value;
    saveSettings();
    select(mode, index);
  });

  speed.addEventListener('input', () => {
    speedValue.textContent = `${rate().toFixed(2)}x`;
    if (!activeSpeech) return;
    const { text, kind, onError } = activeSpeech;
    const token = ++sequence;
    window.speechSynthesis.cancel();
    activeSpeech = null;
    speak(text, kind, token, kind === 'demo' && playing ? () => scheduleNext(token) : null, () => {
      if (kind === 'feedback') { onError?.(); return; }
      setFeedback(`${text}（语音播放失败，可继续阅读文字。）`);
      if (kind === 'demo' && playing) scheduleNext(token);
    });
  });

  content.addEventListener('click', event => {
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (!action) return;
    if (mode !== 'practice') {
      say('请先选择一道操作练习。');
      return;
    }
    if (profile === 'score' && coursePractices[index].action === 'manual-count' && manualCountStatus !== 'ready') {
      setFeedback(manualCountStatus === 'loading' ? '棋局正在载入，请稍候。' : '棋局载入失败，请点击重置重试。', 'error');
      return;
    }
    if (profile === 'score' && manualExercise && coursePractices[index].action === 'manual-count') {
      if (action === 'hint') {
        const hint = manualExercise.hint();
        showManualExercise({ correct: true, message: `提示：${hint.message}` }, hint.point);
      } else if (action === 'answer') {
        const result = manualExercise.answer();
        showManualExercise({ ...result, message: `参考答案：${result.message}` });
      }
      return;
    }
    if (isClosing && coursePractices[index].action === 'flow') {
      const next = !closingGame.scoring && !closingGame.finished
        ? '依次点击“停着”，直到双方连续停着。'
        : closingGame.finished ? '本次流程已完成；点击重置可以重新练习。'
          : closingDead.has(key(...deadPoint())) ? '确认双方对死活和空区无异议后，点击“确认数子”。'
            : `假设双方已确认死棋，点击 ${coordinate(...deadPoint())} 的白子标记。`;
      say(`${action === 'answer' ? '参考答案：' : '提示：'}${next}`);
      return;
    }
    if (profile === 'score' && ['count-row', 'manual-count', 'winner'].includes(coursePractices[index].action)) {
      if (action === 'hint' && coursePractices[index].action === 'winner' && resultExercise) {
        const hint = resultExercise.hint();
        showResultExercise({ correct: true, message: `提示：${hint.message}` });
      }
      else if (action === 'hint') say(coursePractices[index].hint);
      else if (action === 'answer') {
        if (coursePractices[index].action === 'winner') finishWinner(true);
        else finishCount(true);
      }
      return;
    }
    if (action === 'hint') say(coursePractices[index].hint);
    else if (action === 'answer') {
      const practice = coursePractices[index];
      if (isValue || isInitiative || isComparison) {
        finishPractice(...studyTarget(practice.target), true);
        return;
      }
      if (practice.owner === 'dead') {
        finishPractice(...deadPoint(), true);
        return;
      }
      const state = practiceState();
      if (practice.action === 'play') {
        const middle = Math.floor(size / 2);
        finishPractice(middle, middle, true);
        return;
      }
      for (let row = 0; row < size; row += 1) {
        for (let col = 0; col < size; col += 1) {
          if (matchesPractice(practice, state, row, col)) {
            finishPractice(row, col, true);
            return;
          }
        }
      }
      throw new Error('数子课程示例缺少参考答案。');
    }
  });

  speedValue.textContent = `${rate().toFixed(2)}x`;
  return {
    menuAdapter: topicMenus?.menuAdapter,
    publishedPositions: profile === 'score' ? [{
      type: 'demos', group: 'demos:1', number: 1, label: '人工手动数子',
      position: loadedScoreBank.demos[0].steps[0]
    }] : [],
    enter() {
      active = true;
      topicMenus?.reset();
      ({ size, komi } = loadGoSettings());
      storageWarning = false;
      select('none');
    },
    leave() {
      stop();
      active = false;
      manualCountRequest += 1;
      if (manualAnswer) manualAnswer.hidden = true;
      sizeSelect.disabled = false;
    },
    refreshManualCount,
    handlePoint(row, col) {
      if (mode !== 'practice' || complete) return;
      const practice = coursePractices[index];
      if (practice.action === 'manual-count' && manualCountStatus !== 'ready') return;
      if (profile === 'score' && practice.action === 'manual-count' && manualExercise) {
        const result = manualExercise.handlePoint(row, col);
        showManualExercise(result, null, result.correct ? null : key(row, col));
        return;
      }
      if (profile === 'score' && ['count-row', 'manual-count'].includes(practice.action)) {
        const state = countingState(practice.action);
        if (!isCountTarget(practice.action, state, row, col)) {
          publish(state, { marks: countMarks, wrong: key(row, col) });
          say(`再想一想。${practice.hint}`, 'error');
          return;
        }
        const point = key(row, col);
        if (countMarks.has(point)) countMarks.delete(point);
        else countMarks.add(point);
        finishCount();
        return;
      }
      if (profile === 'score' && practice.action === 'winner') {
        const result = resultExercise.handlePoint(row, col);
        showResultExercise(result, result.correct ? null : key(row, col));
        return;
      }
      if (isClosing && practice.action === 'flow') {
        if (!closingGame.scoring) {
          say('请先让双方连续停着，再确认死棋。', 'error');
          return;
        }
        if (key(row, col) !== key(...deadPoint())) {
          publish({ board: closingGame.board, markedDead: closingDead, game: closingGame }, { wrong: key(row, col) });
          say('本例假设双方已确认左侧被包围的白子为死棋。', 'error');
          return;
        }
        const point = key(row, col);
        if (closingDead.has(point)) closingDead.delete(point);
        else closingDead.add(point);
        const marked = closingDead.has(point);
        publish({ board: closingGame.board, markedDead: closingDead, game: closingGame }, { owners: marked ? [BLACK, WHITE, 'neutral'] : [], focus: [row, col] });
        prompt.textContent = marked ? '假设双方对死活和空区无异议，请点击“确认数子”。' : '已取消标记；请重新标记本例已确认的死棋。';
        say(prompt.textContent);
        updateButtons();
        return;
      }
      const state = practiceState();
      const correct = matchesPractice(practice, state, row, col);
      if (!correct) {
        publish(state, { wrong: key(row, col) });
        say(`再想一想。${practice.hint}`, 'error');
        return;
      }
      finishPractice(row, col);
    }
  };
}
