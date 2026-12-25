import { quizNarration } from './quiz-narration.mjs';
import { BLACK, WHITE, BOARD_SIZES, createEmptyBoard, createGame, getGroupInfo, getPositionKey, passTurn, playStone } from '../core.mjs';
import { defaultKomi, loadGoSettings, saveGoSettings } from '../settings.mjs';

const pair = [[0, -1], [0, 0]];
const straight = [...pair, [0, 1]];
const bent = [...pair, [1, 0]];
const elbow = [...straight, [1, -1]];
const stoneShape = stones => ({ stones, seed: [0, 0] });
const patterns = {
  pair: stoneShape(pair),
  straight: stoneShape(straight),
  bent: stoneShape(bent),
  elbow: stoneShape(elbow),
  pressure: { ...stoneShape(bent), white: [[-1, 0]] }
};

const corner = { origin: 'corner', stones: [[0, 1], [0, 3], [1, 0], [1, 1], [1, 2], [1, 3]], seed: [1, 1], eyes: [[0, 0], [0, 2]] };
const edge = {
  origin: 'edge', stones: [[0, -2], [0, 0], [0, 2], ...[-2, -1, 0, 1, 2].map(col => [1, col])],
  seed: [1, 0], eyes: [[0, -1], [0, 1]]
};
const center = {
  stones: [[0, -2], [0, 0], [0, 2], ...[-2, -1, 0, 1, 2].flatMap(col => [[-1, col], [1, col]])],
  seed: [-1, 0], eyes: [[0, -1], [0, 1]]
};
function eyeSpace(eyes) {
  const rows = eyes.map(([row]) => row);
  const cols = eyes.map(([, col]) => col);
  const stones = [];
  for (let row = Math.min(...rows) - 1; row <= Math.max(...rows) + 1; row += 1) {
    for (let col = Math.min(...cols) - 1; col <= Math.max(...cols) + 1; col += 1) {
      if (!eyes.some(([eyeRow, eyeCol]) => eyeRow === row && eyeCol === col)) stones.push([row, col]);
    }
  }
  return { stones, seed: stones[0], eyes };
}
const lives = {
  corner, edge, center,
  eyeStraight: eyeSpace([[0, -1], [0, 0], [0, 1]]),
  eyeBent: eyeSpace([[0, -1], [0, 0], [1, 0]]),
  eyeElbow: eyeSpace([[0, -1], [0, 0], [0, 1], [1, -1]]),
  eyeT: eyeSpace([[0, -1], [0, 0], [0, 1], [1, 0]]),
  eyeKnife: eyeSpace([[0, -1], [0, 0], [0, 1], [1, -1], [1, 0]])
};

const boardSixRecordKey = '.BW...WB./.BW...WB./.BWWWWWB./..BBBBB../........./BBBB...../WWWWB..../...WB..../...WB....';
const boardSixRecordMoves = ['B:0,4', 'W:1,4', 'B:0,3', 'W:0,5', 'B:7,1', 'W:8,1', 'B:7,0'];
const boardSixRecordNarration = [
  '黑棋在E9点入上边白棋的板六，试着破坏白棋的眼形。',
  '白棋下E8，接住下面的白棋；E9黑棋还剩D9和F9两口气。',
  '黑棋下D9，与E9黑棋连成一串，继续尝试破眼。',
  '白棋下F9后，白棋已经有D8和F8两只真眼，是活棋。D9和E9黑棋只剩D8一口气，黑棋不能下入D8；白棋不必再补D8提子，也已经活了。',
  '接着看角上：黑棋在B2点入。棋谱在比较两处局部，并不是完整对局。',
  '白棋下B1，占住黑棋的一口气；B1白棋暂时还没有直接连上角上的白棋。',
  '黑棋下A2，A3白棋所在棋串只剩C1和C2两口气，它们相邻，还不是两只独立的眼。接下来分别看看白棋的两种应对。'
];
const boardSixVariations = [
  {
    text: '如果白棋下C2，叫吃A2和B2的黑棋，看起来可以下一手在A1提子。',
    moves: [{ color: WHITE, row: 7, col: 2 }],
    seeds: [[6, 0], [7, 0]], focus: [[8, 0]]
  },
  {
    text: '但是黑棋先下C1，提掉相连的七颗白棋。B1的白棋没有连在这串里，所以还留在棋盘上。',
    moves: [{ color: WHITE, row: 7, col: 2 }, { color: BLACK, row: 8, col: 2 }],
    focus: [[6, 0], [7, 2]]
  },
  {
    text: '回到黑A2之后，如果白棋改下A1，A1和B1两颗白棋只剩C1一口气。',
    moves: [{ color: WHITE, row: 8, col: 0 }],
    seeds: [[8, 0]], focus: [[8, 2]]
  },
  {
    text: '黑棋下C1提掉A1和B1两颗白棋，同时叫吃角上的白棋：这一串只剩C2一口气。这就是角上空间有限的特殊之处。',
    moves: [{ color: WHITE, row: 8, col: 0 }, { color: BLACK, row: 8, col: 2 }],
    seeds: [[6, 0]], focus: [[7, 2]]
  }
];

const patternCourse = {
  shapes: patterns,
  demos: [
    { label: '并：两子相连', steps: [
      { shape: 'pair', text: '两颗黑棋上下左右相邻，已经连成一串，这里称为并。' },
      { shape: 'pair', liberties: true, text: '绿色点是这一串共同的气。对手不能在两颗相邻棋子之间落子把它们切开，但整串无气仍会被提。' }
    ] },
    { label: '直三', steps: [
      { shape: 'straight', text: '三颗黑棋排成一条直线，称为直三。它们是一串棋子，不是三个眼内空点。' },
      { shape: 'straight', liberties: true, text: '观察这串棋的外围气。空棋盘上的气要逐点计算，不要把相同空点重复计数。' }
    ] },
    { label: '曲三', steps: [
      { shape: 'bent', text: '这三颗黑棋拐了一个弯，称为曲三。沿上下左右仍能找到整串。' },
      { shape: 'bent', liberties: true, text: '绿色点是曲三的共同气。拐角旁的空点同时挨着两颗黑棋，也只算一口气。' }
    ] },
    { label: '拐四', steps: [
      { shape: 'elbow', text: '这里的拐四由四颗黑棋组成：三颗排成一行，末端向侧面拐出一颗。' },
      { shape: 'elbow', liberties: true, text: '这四颗棋都在同一串中。观察它们共享的外围气，不要只看单颗棋子。' }
    ] },
    { label: '白棋占气', steps: [
      { shape: 'bent', liberties: true, text: '先观察空棋盘上的曲三和它的外围气。' },
      { shape: 'pressure', liberties: true, text: '白棋占去一口外围气，黑棋仍连在一起，但气减少了。' }
    ] }
  ],
  practices: [
    { label: '接成直三', shape: 'pair', kind: 'place', targets: [[0, -2], [0, 1]], prompt: '轮到黑方，请在左右一端落子，将两颗黑棋延长成横向直三。', hint: '看看这两颗黑棋所在横线的两端。' },
    { label: '接成曲三', shape: 'pair', kind: 'place', targets: [[-1, -1], [1, -1], [-1, 0], [1, 0]], prompt: '轮到黑方，请在一颗黑棋的上方或下方落子，接成曲三。', hint: '从两颗黑棋中的任意一颗向上或向下拐一格。' },
    { label: '接成拐四', shape: 'straight', kind: 'place', targets: [[-1, -1], [1, -1], [-1, 1], [1, 1]], prompt: '轮到黑方，请在直三的任一端向上或向下拐一格，接成本课示例的拐四。', hint: '选择直三最左或最右端相邻的上方或下方空点。' },
    { label: '找并的气', shape: 'pair', kind: 'liberties', hint: '沿整串棋的上下左右找空交叉点，同一点只点一次。' },
    { label: '找曲三的气', shape: 'bent', kind: 'liberties', hint: '注意拐角旁可能同时挨着两颗棋子，但只算一口气。' },
    { label: '白棋占气后', shape: 'pressure', kind: 'liberties', hint: '白棋所在位置已经不是黑棋的气。' }
  ],
  quizzes: [
    { label: '并与分断', shape: 'pair', question: '本例两颗相邻黑棋能被白棋从它们之间直接落子切开吗？', answers: ['不能，它们已直接相连', '能，白棋可以下在两颗棋子之间'], correct: 0, explanation: '相邻的两颗黑棋之间没有交叉点可以落子，但整串仍可能被提。' },
    { label: '相同空点', shape: 'bent', question: '一个空点同时挨着同一串的两颗棋，应算几口气？', answers: ['两口', '一口'], correct: 1, explanation: '同一个空交叉点只算一次。' },
    { label: '形状与眼', shape: 'straight', question: '这里的直三讲的是三颗棋子，还是三个眼内空点？', answers: ['三颗棋子', '三个眼内空点'], correct: 0, explanation: '本节比较的是棋子组成的形状。' },
    { label: '连着就安全', shape: 'pressure', question: '两颗或更多棋子连成一串，就一定不会被提吗？', answers: ['一定不会', '不一定，整串无气仍会被提'], correct: 1, explanation: '连接与气是不同的问题，还要看对方和周围局面。' }
  ]
};

const lifeCourse = {
  shapes: lives,
  demos: [
    { label: '角上的双眼', steps: [
      { shape: 'corner', eyes: true, text: '在角上，六颗相连的黑棋借助棋盘边界，围出两个分开的眼点。' },
      { shape: 'corner', eyes: true, surround: true, text: '白棋堵住所有外气，黑棋仍有两只独立的眼。' },
      { shape: 'corner', eyes: true, surround: true, verify: true, text: '白棋下入任一眼都会无气，也不能提掉黑棋。本例黑棋凭两只真眼活着。' }
    ] },
    { label: '边上的双眼', steps: [
      { shape: 'edge', eyes: true, text: '在边上，这串黑棋借助棋盘边界围住两个分开的眼点。' },
      { shape: 'edge', eyes: true, surround: true, text: '白棋堵住黑棋的外气，观察剩下的两个空点。' },
      { shape: 'edge', eyes: true, surround: true, verify: true, text: '本例两只眼都是黑棋整串的气，白棋不能下入任何一只眼来提掉它。' }
    ] },
    { label: '盘中的双眼', steps: [
      { shape: 'center', eyes: true, text: '在盘中没有棋盘边界帮助，需要用棋子围住眼点。图中两只眼属于同一串黑棋。' },
      { shape: 'center', eyes: true, surround: true, text: '白棋堵住黑棋的外气，黑棋还剩两只眼。' },
      { shape: 'center', eyes: true, surround: true, verify: true, text: '白棋不能一手同时填掉两只眼；本例的两只真眼使这一串黑棋活着。' }
    ] },
    { label: '眼形：直三', steps: [
      { shape: 'eyeStraight', eyes: true, surround: true, text: '这次看的是黑棋围出的三个空点，不是三颗棋子。三个空点排成直线，称为直三眼形。' },
      { shape: 'eyeStraight', eyes: true, surround: true, moves: [[0, 0]], verifyEmpty: 2, text: '在本例黑先时，黑棋下在中间，把眼内空间分成两只独立的眼。' }
    ] },
    { label: '直三的先后手', steps: [
      { shape: 'eyeStraight', eyes: true, surround: true, text: '同样的直三眼形，再观察白方先下中间的一种变化。白棋已围住黑棋的外气。' },
      { shape: 'eyeStraight', eyes: true, surround: true, turn: WHITE, moves: [[0, 0]], text: '白先占住中间，黑棋眼内两端仍是气，但白棋自身也有气，所以这一手合法。' },
      { shape: 'eyeStraight', eyes: true, surround: true, turn: WHITE, moves: [[0, 0], [0, -1]], text: '本变化中黑棋填一端后，整串只剩另一端一口气。' },
      { shape: 'eyeStraight', eyes: true, surround: true, turn: WHITE, moves: [[0, 0], [0, -1], [0, 1]], text: '白棋填掉最后一口气并提走黑棋。这是一个具体变化，先后手会影响结果。' }
    ] },
    { label: '眼形：曲三', steps: [
      { shape: 'eyeBent', eyes: true, surround: true, text: '三个眼内空点拐了一个弯，这叫曲三眼形。' },
      { shape: 'eyeBent', eyes: true, surround: true, moves: [[0, 0]], verifyEmpty: 2, text: '在本例黑先时，黑棋占住拐角，把另外两个空点分成两只眼。' }
    ] },
    { label: '眼形：拐四', steps: [
      { shape: 'eyeElbow', eyes: true, surround: true, text: '四个眼内空点组成拐弯形状。这里先观察其中一条做眼变化；角上的特殊情况需要另行判断。' },
      { shape: 'eyeElbow', eyes: true, surround: true, moves: [[0, 0]], text: '黑棋占住一个关键点，右侧留出一只眼，左下还留有两个相邻空点。' },
      { shape: 'eyeElbow', eyes: true, surround: true, moves: [[0, 0], [0, -1]], text: '如果白棋从左边下入，白棋还剩一个相邻空点作气。' },
      { shape: 'eyeElbow', eyes: true, surround: true, moves: [[0, 0], [0, -1], [1, -1]], verifyEmpty: 2, text: '黑棋填掉白棋的气并提子，这里只是讲解，实际对弈双方都不会接着这样下，因为已经是黑棋活棋。' }
    ] },
    { label: '眼形：丁四', steps: [
      { shape: 'eyeT', eyes: true, surround: true, text: '四个眼内空点形如丁字，称为丁四。' },
      { shape: 'eyeT', eyes: true, surround: true, moves: [[0, 0]], verifyEmpty: 3, text: '本例黑先占住中间的关键点，留下三个分开的单点眼。' },
      { shape: 'eyeT', eyes: true, surround: true, turn: WHITE, text: '回到原来的丁四，换白方先走。看看同一个关键点。' },
      { shape: 'eyeT', focusMove: true, surround: true, turn: WHITE, moves: [[0, 0]], text: '白棋先点在中间。在白棋外围坚固时，这一手点死了黑棋。黑棋暂时还有三口气，不会立即被提走。' },
      { shape: 'eyeT', focusMove: true, surround: true, turn: WHITE, moves: [[0, 0], [0, -1]], text: '黑棋在左侧填一手，尝试提掉白棋。黑棋还剩两口气。' },
      { shape: 'eyeT', focusMove: true, surround: true, turn: WHITE, moves: [[0, 0], [0, -1], [0, 1]], text: '白棋下在右侧，黑棋只剩下方一口气，两颗白棋也只剩这一口气。' },
      { shape: 'eyeT', focusMove: true, surround: true, turn: WHITE, moves: [[0, 0], [0, -1], [0, 1], [1, 0]], text: '黑棋填下方一口气，提走两颗白棋。但中间和右侧空点相连，还没有形成两只眼。' },
      { shape: 'eyeT', focusMove: true, surround: true, turn: WHITE, moves: [[0, 0], [0, -1], [0, 1], [1, 0], [0, 0]], text: '白棋再次点入中间，黑棋和这颗白棋都只剩右边一口气。' },
      { shape: 'eyeT', focusMove: true, surround: true, turn: WHITE, moves: [[0, 0], [0, -1], [0, 1], [1, 0], [0, 0], [0, 1]], text: '黑棋填右侧，提掉中间白子。黑棋整串现在只剩中间一口气。' },
      { shape: 'eyeT', focusMove: true, surround: true, turn: WHITE, moves: [[0, 0], [0, -1], [0, 1], [1, 0], [0, 0], [0, 1], [0, 0]], text: '白棋在中间落子，提掉整串黑棋。这说明白先点入丁四要点，在白棋外围坚固时可以杀死黑棋。' }
    ] },
    { label: '眼形：刀把五', steps: [
      { shape: 'eyeKnife', eyes: true, surround: true, text: '五个眼内空点组成刀把五。红圈显示的是空点，而不是黑棋。' },
      { shape: 'eyeKnife', eyes: true, surround: true, moves: [[0, 0]], text: '黑棋先占刀刃与刀柄相接的关键点，保留一只单点眼，另一片空间可以做出第二只眼，黑棋活了。' },
      { shape: 'eyeKnife', eyes: true, surround: true, turn: WHITE, text: '回到原来的刀把五，换白方先走。看看同一个关键点。' },
      { shape: 'eyeKnife', focusMove: true, surround: true, turn: WHITE, moves: [[0, 0]], text: '白棋先点入这个关键点。白棋外围坚固时，黑棋不能做出两只眼，是死棋；黑棋暂时还有四口气，不会立即被提走。' }
    ] },
    { label: '板六：边与角', steps: [
      { pending: true, text: '请选择已保存的棋谱。' }
    ] }
  ],
  practices: [
    { label: '找角上的两眼', shape: 'corner', kind: 'eyes', surround: true, hint: '在左上角的棋盘边界附近找两个分开的空点。' },
    { label: '找边上的两眼', shape: 'edge', kind: 'eyes', surround: true, hint: '沿棋盘上边寻找被同一串黑棋围住的两个空点。' },
    { label: '找盘中的两眼', shape: 'center', kind: 'eyes', surround: true, hint: '在黑棋中间找两个不相邻的空点。' },
    { label: '直三关键点', shape: 'eyeStraight', kind: 'vital', surround: true, targets: [[0, 0]], prompt: '轮到黑方，请在直三的中间落子，做出两只眼。', hint: '找三个眼内空点中间的位置。' },
    { label: '曲三关键点', shape: 'eyeBent', kind: 'vital', surround: true, targets: [[0, 0]], prompt: '轮到黑方，请在曲三的拐角落子，做出两只眼。', hint: '找同时挨着另外两个空点的位置。' },
    { label: '拐四关键点', shape: 'eyeElbow', kind: 'vital', surround: true, targets: [[0, -1], [0, 0]], prompt: '轮到黑方，请在本例拐四的两个关键点中选一处落子。', hint: '观察横向三个空点中能把剩余空间分开的两个位置。' },
    { label: '丁四关键点', shape: 'eyeT', kind: 'vital', surround: true, targets: [[0, 0]], prompt: '轮到黑方，请找出丁四中间的关键点并落子。', hint: '找与其他三个空点都相邻的那个点。' },
    { label: '刀把五关键点', shape: 'eyeKnife', kind: 'vital', surround: true, targets: [[0, 0]], prompt: '轮到黑方，请找出本课演示中刀刃与刀柄相接的关键点并落子。', hint: '找上面一行中同时挨着左、右、下三个空点的位置。' }
  ],
  quizzes: [
    { label: '角上的边界', shape: 'corner', eyes: true, surround: true, question: '这个角上的例子中，哪两条边帮助围住眼点？', answers: ['棋盘的上边和左边', '棋盘的下边和右边'], correct: 0, explanation: '本例位于左上角，利用棋盘的上边与左边。' },
    { label: '盘中与边界', shape: 'center', eyes: true, question: '在盘中围眼，可以依靠紧挨眼点的棋盘边界吗？', answers: ['可以，盘中每个点都靠边', '不可以，需要观察周围棋子'], correct: 1, explanation: '盘中眼点不靠棋盘边界，要看周围棋子的围绕与连接。' },
    { label: '外气被围', shape: 'edge', eyes: true, surround: true, question: '本例黑棋外气被围后，白棋能下进一只眼马上提掉黑棋吗？', answers: ['不能，黑棋还有另一只眼的气', '能，只要下入一只眼就能提掉'], correct: 0, explanation: '两只眼分开，填一只时黑棋还有另一口气，白棋自己无气，不能落入。' },
    { label: '两眼与连接', shape: 'center', eyes: true, question: '判断本例这串黑棋有两只眼，还要确认什么？', answers: ['只要看见两个空点就行', '眼点属于同一串棋，且不是假眼'], correct: 1, explanation: '先检查棋串是否相连，再检查眼点及周围提子变化。' },
    { label: '棋子与眼形', shape: 'eyeStraight', eyes: true, surround: true, question: '这里的直三眼形，是三颗黑棋还是三个空点？', answers: ['三个眼内空点', '三颗黑棋'], correct: 0, explanation: '眼形描述的是眼内空间，本例是三个排成一行的空点。' },
    { label: '先后手', shape: 'eyeStraight', eyes: true, surround: true, question: '本例外气已被围住，直三中间的关键点由谁先占，对结果有影响吗？', answers: ['没有影响', '有影响，应分别分析变化'], correct: 1, explanation: '黑先可以分成两眼；白先时要继续分析白棋占据后的变化。' }
  ]
};

const savedCornerSteps = [
  { shape: 'savedCorner', eyes: true, allGroups: true, text: '在角上，这些黑棋分为两串，借助棋盘边界，共同围出两个分开的眼点。' },
  { shape: 'savedCorner', eyes: true, allGroups: true, surround: true, text: '白棋堵住所有外气，两串黑棋共同拥有这两个眼点。' },
  { shape: 'savedCorner', eyes: true, allGroups: true, surround: true, verify: true, text: '白棋下入任一眼都会无气，也不能提掉任何一串黑棋。本例两串黑棋共用两眼，都活着。' }
];

function savedCornerShape(board) {
  if (!Array.isArray(board) || board.length !== 9 || board.some(row => !Array.isArray(row) || row.length !== 9)) {
    throw new Error('角上的双眼需要有效的九路棋局。');
  }
  const seeds = [[0, 1], [1, 0]];
  const eyes = [[0, 0], [1, 1]];
  if (seeds.some(([row, col]) => board[row][col] !== BLACK) || eyes.some(([row, col]) => board[row][col])) {
    throw new Error('角上的双眼棋局与教学眼点不符。');
  }
  const groups = seeds.map(seed => getGroupInfo(board, ...seed));
  const stones = [];
  const white = [];
  board.forEach((line, row) => line.forEach((color, col) => {
    if (color === BLACK) stones.push([row, col]);
    else if (color === WHITE) white.push([row, col]);
    else if (color !== null) throw new Error('角上的双眼棋局包含无效棋子。');
  }));
  if (groups[0].stones.length + groups[1].stones.length !== stones.length
    || groups[0].stones.some(({ row, col }) => row === seeds[1][0] && col === seeds[1][1])
    || groups.some(group => eyes.some(([row, col]) => !group.liberties.some(point => point.row === row && point.col === col)))
    || eyes.some(([row, col]) => playStone(createGame(9, { board, turn: WHITE }), row, col))) {
    throw new Error('角上的双眼棋局需要两串黑棋共用两个眼点。');
  }
  return { origin: 'corner', stones, white, seed: seeds[0], seeds, eyes };
}

const singleEye = eyeSpace([[0, 0]]);
const separatedRings = [-2, 2].flatMap(centerCol => {
  const stones = [];
  for (let row = -1; row <= 1; row += 1) {
    for (let col = -1; col <= 1; col += 1) {
      if (row || col) stones.push([row, centerCol + col]);
    }
  }
  return stones;
});
const twoEyesCourse = {
  shapes: {
    corner, edge, center, singleEye,
    separateLeft: { stones: separatedRings, seed: [-1, -2], seeds: [[-1, -2], [-1, 2]], eyes: [[0, -2], [0, 2]] },
    separateRight: { stones: separatedRings, seed: [-1, 2], seeds: [[-1, -2], [-1, 2]], eyes: [[0, -2], [0, 2]] }
  },
  demos: [
    { label: '两眼为什么能活', steps: lifeCourse.demos[2].steps },
    { label: '角上的两眼', steps: lifeCourse.demos[0].steps },
    { label: '边上的两眼', steps: lifeCourse.demos[1].steps },
    { label: '一眼与两眼', steps: [
      { shape: 'singleEye', eyes: true, surround: true, text: '这个示例中，白棋已经占住黑棋的外气，黑棋整串只剩中间这一只眼。' },
      { shape: 'singleEye', eyes: true, surround: true, turn: WHITE, moves: [[0, 0]], text: '白棋下在最后一口气，同时提掉黑棋。这手提子合法；只有一眼并不能保证活棋。' },
      { shape: 'center', eyes: true, surround: true, verify: true, text: '对比两只独立真眼：即使外气都被围住，白棋也不能一手同时填掉两眼来提走这串黑棋。' }
    ] },
    { label: '两块棋各有一眼', steps: [
      { shape: 'separateLeft', eyes: true, text: '左边圈出的黑棋是一串，它围住一个空点。右边还有另一串黑棋。' },
      { shape: 'separateRight', eyes: true, text: '右边圈出的黑棋是另一串。两串各有一眼，不等于同一串有两只眼；后续也可能连接，需要继续观察。' },
      { shape: 'separateLeft', eyes: true, surround: true, text: '白棋堵住两串黑棋的外气，现在每串都只剩眼里的最后一口气。' },
      { shape: 'separateRight', eyes: true, surround: true, turn: WHITE, moves: [[0, -2]], text: '轮到白方，白棋填掉左边黑棋的最后一口气，提走左边八颗黑棋。右边黑棋还剩眼里的一口气。' },
      { shape: 'separateRight', eyes: true, surround: true, turn: WHITE, moves: [[0, -2], null], text: '这条示例变化中，假设黑方停一手。右边黑棋仍只剩眼里的一口气。' },
      { shape: 'separateRight', eyes: true, surround: true, turn: WHITE, moves: [[0, -2], null, [0, 2]], text: '白棋再填掉右边最后一口气，也提走右边八颗黑棋。这只是一种示例变化，实际对局还要看双方应对。' }
    ] }
  ],
  practices: [
    ...lifeCourse.practices.slice(0, 3),
    { label: '试下两只眼', shape: 'center', kind: 'probe', surround: true,
      prompt: '轮到白方，请依次尝试下入两个眼点，观察为什么不能落子。', hint: '点击黑棋围住的两个单独空点。' }
  ],
  quizzes: [
    { label: '外气被围', shape: 'center', eyes: true, surround: true, question: '白棋占住外气后，能下入一只真眼立即提掉这串黑棋吗？',
      answers: ['不能，黑棋还有另一只眼的气', '能，只要下入一只眼就能提掉'], correct: 0,
      explanation: '填一只时黑棋还有另一口气，白棋自己无气，也不能提子。' },
    { label: '同一串棋', shape: 'separateLeft', eyes: true, question: '图中两串黑棋各围住一个空点，能说其中一串已有两只眼吗？',
      answers: ['可以，只要棋盘上有两个空点', '不可以，还要确认两眼属于同一串棋'], correct: 1,
      explanation: '两块棋当前并未连通，不能把各自的眼直接合并计算。' },
    { label: '一只眼', shape: 'singleEye', eyes: true, surround: true, question: '本例黑棋外气已被围住，只剩一只眼。白方能下入提子吗？',
      answers: ['能，白棋填掉最后一口气同时提子', '不能，有一只眼就一定活'], correct: 0,
      explanation: '本例白棋落子后提掉黑棋，因而获得气。不能仅凭一只眼断定活棋。' },
    { label: '检查真假', shape: 'center', eyes: true, surround: true, question: '判断两眼活棋时，除了看空点数量，还要检查什么？',
      answers: ['只要有两个空点即可', '同一串棋是否连通，以及眼是否真实独立'], correct: 1,
      explanation: '要检查棋子连接和每只眼的实际情况，不能只数空点。' }
  ]
};

const falseCenter = {
  stones: [[-1, 0], [0, -1], [0, 1], [1, 0]],
  white: [[-2, 0], [-1, -1], [-1, 1]], seed: [-1, 0], eyes: [[0, 0]]
};
const falseEdge = {
  origin: 'edge', stones: [[0, -1], [0, 1], [1, 0]],
  white: [[1, -1], [1, 1], [2, 0]], seed: [1, 0], eyes: [[0, 0]]
};
const falseCorner = {
  origin: 'corner', stones: [[0, 1], [1, 0]],
  white: [[0, 2], [1, 1], [2, 0]], seed: [0, 1], eyes: [[0, 0]]
};
const diagonalWhite = {
  stones: singleEye.stones.filter(([row, col]) => row !== -1 || col !== -1),
  white: [[-1, -1]], seed: [0, 1], eyes: [[0, 0]]
};
const falseEyeCourse = {
  shapes: {
    center: falseCenter, edge: falseEdge, corner: falseCorner, trueEye: singleEye, diagonalWhite,
    beforeAtari: { ...falseCenter, white: [[-1, -1], [-1, 1]] }
  },
  demos: [
    { label: '认识假眼', steps: [
      { shape: 'center', eyes: true, text: '中间空点的四邻都是黑棋，但圈出的上方黑棋只剩中间这一口气。轮到白方。' },
      { shape: 'center', eyes: true, turn: WHITE, moves: [[0, 0]], text: '白棋下入并提掉上方黑棋。这个看似黑眼的位置在本例中可以被白棋占据，是假眼的一个例子。' }
    ] },
    { label: '与真眼对比', steps: [
      { shape: 'trueEye', eyes: true, text: '这一串黑棋围住中间空点。现在白棋下在中间既无气又不能提子，不能落入。' },
      { shape: 'center', eyes: true, text: '再比较这个局面：虽然中间四邻也是黑棋，上方黑棋却只剩中间一口气。' },
      { shape: 'center', eyes: true, turn: WHITE, moves: [[0, 0]], text: '白棋下入同时提子，因此合法。判断眼点要检查连接、气和能否提子，而不只看四邻。' }
    ] },
    { label: '边上的假眼', steps: [
      { shape: 'edge', eyes: true, text: '边上红圈空点挨着三颗黑棋。本例中下方黑棋只剩红圈这一口气。' },
      { shape: 'edge', eyes: true, turn: WHITE, moves: [[0, 0]], text: '白棋从边上的空点下入，提掉下方黑棋。边上的眼形也要检查棋串和气。' },
      { shape: 'edge', focusMove: true, turn: WHITE, moves: [[0, 2]], text: '回到初始局面，白棋也可以先从右边打吃，九路棋盘上是 G9。左边的 C9 也可以打吃。' },
      { shape: 'edge', focusMove: true, turn: WHITE, moves: [[0, 2], [0, 0]], text: '如果黑棋在假眼处连接，九路棋盘上是 E9，四颗黑棋连成一串，却只剩左边一口气。' },
      { shape: 'edge', focusMove: true, turn: WHITE, moves: [[0, 2], [0, 0], [0, -2]], text: '白棋占住最后一口气，九路棋盘上是 C9，一次提掉四颗黑棋。' },
      { shape: 'edge', focusMove: true, turn: WHITE, moves: [[0, -2]], text: '再回到初始局面，这次白棋从左边打吃，九路棋盘上是 C9。' },
      { shape: 'edge', eyes: true, turn: WHITE, moves: [[0, -2], null], text: '这里假设黑方停一手，没有解除打吃。实际对局中黑方也可能选择其他应手。' },
      { shape: 'edge', focusMove: true, turn: WHITE, moves: [[0, -2], null, [0, 0]], text: '白棋下入假眼，九路棋盘上是 E9，提掉下方和左边的两颗黑棋；右边黑棋仍在。' }
    ] },
    { label: '角上的假眼', steps: [
      { shape: 'corner', eyes: true, text: '角上红圈空点挨着两颗黑棋。本例这两颗黑棋都只剩角上这一口气。' },
      { shape: 'corner', eyes: true, turn: WHITE, moves: [[0, 0]], text: '白棋下在角上，同时提掉两颗黑棋。角上的眼形也不能只看相邻棋子颜色。' }
    ] },
    { label: '斜向白棋', steps: [
      { shape: 'diagonalWhite', eyes: true, text: '这个空点的一个斜向位置有白棋；四邻黑棋通过其他黑棋连成一串。' },
      { shape: 'diagonalWhite', eyes: true, text: '本例白棋现在不能直接下入中间：它无气，也不能提掉黑棋。不要只看到一颗斜向白棋就断言可以入点。' }
    ] },
    { label: '先打吃再入点', steps: [
      { shape: 'beforeAtari', eyes: true, text: '本例上方黑棋有两口气，白棋此刻不能直接下入中间。下面观察白方先打吃的一条变化。' },
      { shape: 'beforeAtari', eyes: true, turn: WHITE, moves: [[-2, 0]], text: '白棋占住上方黑棋的另一口气，上方黑棋只剩中间一口气。' },
      { shape: 'beforeAtari', eyes: true, turn: WHITE, moves: [[-2, 0], null], text: '这里假设黑方停一手；实际对局中黑方也可能应对，需要继续计算。' },
      { shape: 'beforeAtari', eyes: true, turn: WHITE, moves: [[-2, 0], null, [0, 0]], text: '在这条变化中，白棋下入中间并提掉上方黑棋。判断眼形时还要考虑后续双方着法。' }
    ] }
  ],
  practices: [
    { label: '盘中找入点', shape: 'center', kind: 'capture', prompt: '轮到白方，请找到能提掉上方黑棋的空点并落子。', hint: '看看被打吃的黑棋最后一口气。' },
    { label: '边上找入点', shape: 'edge', kind: 'capture', prompt: '轮到白方，请找到能提掉下方黑棋的边上空点并落子。', hint: '查看棋盘边上三颗黑棋之间的空点。' },
    { label: '角上找入点', shape: 'corner', kind: 'capture', prompt: '轮到白方，请找到能同时提掉两颗黑棋的角上空点并落子。', hint: '检查左上角是不是两颗黑棋共同的最后一口气。' },
    { label: '尝试下入真眼', shape: 'trueEye', kind: 'probe', prompt: '轮到白方，请尝试下入黑棋围住的中间空点。', hint: '点击黑棋围住的中间空点，观察能否提子。' },
    { label: '斜向白棋不够', shape: 'diagonalWhite', kind: 'probe', prompt: '轮到白方，请尝试下入中间空点，检查这手是否合法。', hint: '检查四邻黑棋是否相连，以及白棋能否提子。' }
  ],
  quizzes: [
    { label: '四邻都是黑棋', shape: 'center', eyes: true, question: '本例中间空点四邻都是黑棋，就一定不能下白棋吗？',
      answers: ['不一定，要检查能否提掉黑棋', '一定不能，只看四邻颜色就够了'], correct: 0,
      explanation: '本例白棋下入可以提掉上方黑棋，因此落子合法。' },
    { label: '检查斜向', shape: 'diagonalWhite', eyes: true, question: '本例只有一颗斜向白棋，就能断定白棋现在可以下入中间吗？',
      answers: ['能，斜向有白棋就一定能下入', '不能，还要检查连接、气和提子'], correct: 1,
      explanation: '本例白棋下入中间无气，也不能提掉黑棋。' },
    { label: '角上提子', shape: 'corner', eyes: true, question: '本例白棋下入角上空点，会怎样？',
      answers: ['提掉两颗黑棋，落子合法', '一定是自杀，不能落子'], correct: 0,
      explanation: '两颗黑棋都只剩角上最后一口气，白棋落下后会同时提子。' },
    { label: '一眼与活棋', shape: 'trueEye', eyes: true, question: '本例白棋暂时不能下入眼点，能仅凭这一只眼断定黑棋一定活吗？',
      answers: ['能，一只眼一定活', '不能，还要看整串棋和后续变化'], correct: 1,
      explanation: '眼点此刻不能下入，不代表黑棋以后不会被围住外气并提掉。' },
    { label: '后续变化', shape: 'beforeAtari', eyes: true, question: '本例白棋此刻不能直接下入中间，还需要观察什么？',
      answers: ['双方之后的打吃、连接和应对', '不需要，眼形永远不会变化'], correct: 0,
      explanation: '一个点当前能否下入和后续能否被利用，需要结合双方变化判断。' }
  ]
};

const almostTwoEyes = {
  stones: center.stones.filter(([row, col]) => row !== 0 || col !== 2),
  seed: center.seed, eyes: [[0, -1]]
};
const oneEyeCapture = {
  stones: [...singleEye.stones, [-2, -1], [-2, 1]],
  white: [[-2, 0]], seed: [-1, 0], eyes: [[0, 0]]
};
const oneEyeCourse = {
  shapes: { singleEye, almostTwoEyes, center, oneEyeCapture },
  demos: [
    { label: '一眼与外气', steps: [
      { shape: 'singleEye', eyes: true, text: '圈出的黑棋连成一串，中间有一只眼。只看到一只眼，还不能断定整串棋的死活。' },
      { shape: 'singleEye', eyes: true, liberties: true, text: '绿色点表示这串棋的所有气，包括眼内的一口气和眼外的气。' },
      { shape: 'singleEye', eyes: true, text: '本例白棋现在不能直接下入眼点：黑棋还有外气，白棋落入后无气，也不能提子。以后仍要看双方如何走。' }
    ] },
    { label: '外气被围', steps: [
      { shape: 'singleEye', eyes: true, text: '这串黑棋有一只眼，也有外气。接下来观察外气被堵住后的变化。' },
      { shape: 'singleEye', eyes: true, surround: true, liberties: true, text: '白棋堵住全部外气，黑棋只剩眼里的最后一口气。' },
      { shape: 'singleEye', eyes: true, surround: true, turn: WHITE, moves: [[0, 0]], text: '轮到白方，白棋填掉最后一口气，同时提掉八颗黑棋。这个局面的一只眼没能保住黑棋。' }
    ] },
    { label: '先做第二只眼', steps: [
      { shape: 'almostTwoEyes', eyes: true, text: '左边红圈是一只眼，右边空点还缺少边界，暂时不是完整的眼。现在轮到黑方。' },
      { shape: 'almostTwoEyes', focusMove: true, moves: [[0, 2]], text: '黑棋先补上右边的缺口，同一串黑棋围出两只分开的眼。' },
      { shape: 'center', eyes: true, surround: true, verify: true, text: '白棋堵住外气后，两只眼仍然保留。这个例子说明，一眼的棋有时能通过做第二只眼活下来；先后手和周围局面都重要。' }
    ] },
    { label: '提子增加外气', steps: [
      { shape: 'oneEyeCapture', eyes: true, liberties: true, text: '这串黑棋有一只眼；上方一颗白棋只剩外面的一口气。轮到黑方。' },
      { shape: 'oneEyeCapture', focusMove: true, moves: [[-3, 0]], liberties: true, text: '黑棋填掉白棋最后一口气并提子，得到新的外气。气增加不等于已经做成两眼，仍要继续观察。' }
    ] },
    { label: '一眼与两眼对照', steps: twoEyesCourse.demos[3].steps }
  ],
  practices: [
    { label: '找最后一口气', shape: 'singleEye', kind: 'liberties', surround: true,
      prompt: '白棋已围住外气，请点击圈出黑棋仅剩的那口气。', hint: '看看黑棋围住的眼内空点。' },
    { label: '试下眼点', shape: 'singleEye', kind: 'probe',
      prompt: '轮到白方，请尝试下入中间眼点，观察有外气时能否直接提子。', hint: '点击黑棋围住的中间空点。' },
    { label: '提掉一眼棋', shape: 'singleEye', kind: 'capture', surround: true,
      prompt: '白棋已围住外气，轮到白方，请落子提掉这串黑棋。', hint: '找到黑棋的最后一口气。',
      success: '白棋填掉最后一口气，提走八颗黑棋。这只眼在本局面中没有保住黑棋。' },
    { label: '补出第二只眼', shape: 'almostTwoEyes', kind: 'vital', targets: [[0, 2]],
      prompt: '轮到黑方，请补上右侧缺口，让这一串黑棋围出两只分开的眼。', hint: '观察右侧空点还缺少哪颗相邻黑棋。',
      resultEyes: [[0, -1], [0, 1]], success: '黑棋补上缺口，同一串棋围出了两只分开的眼。' },
    { label: '提子增加外气', shape: 'oneEyeCapture', kind: 'place', targets: [[-3, 0]],
      prompt: '轮到黑方，请提掉上方被打吃的白棋，增加外气。', hint: '找上方白棋仅剩的一口气。',
      success: '黑棋提掉白棋，得到新的外气；还要继续观察后续死活。' }
  ],
  quizzes: [
    { label: '一眼能判活吗', shape: 'singleEye', eyes: true, question: '看到这串棋有一只眼，就能断定它一定活了吗？',
      answers: ['不能，还要看外气和后续变化', '能，只要有一只眼就一定活'], correct: 0,
      explanation: '一只眼不能保证整串棋安全，还要观察外气、做眼和双方应对。' },
    { label: '外气与眼点', shape: 'singleEye', eyes: true, question: '本例黑棋还有外气，白棋现在能直接下入眼点提走黑棋吗？',
      answers: ['能，眼点总可以直接下入', '不能，黑棋还有气，白棋自己无气且不能提子'], correct: 1,
      explanation: '这手白棋不能提掉黑棋，自己又无气，因此不能落下。' },
    { label: '外气被围', shape: 'singleEye', eyes: true, surround: true, question: '本例黑棋只剩眼里的最后一口气，轮到白方会怎样？',
      answers: ['白棋可填掉这口气并提掉黑棋', '白棋不能落子，黑棋一定活'], correct: 0,
      explanation: '白棋落下后提走黑棋并获得气，这手提子合法。' },
    { label: '做第二只眼', shape: 'almostTwoEyes', eyes: true, question: '本例只有一只眼，轮到黑方时还有什么值得观察？',
      answers: ['不必观察，一眼一定是死棋', '能否补上缺口做出第二只眼'], correct: 1,
      explanation: '本例黑棋先补右侧缺口，就能围出两只分开的眼。' },
    { label: '提子和气', shape: 'oneEyeCapture', eyes: true, question: '本例黑棋提掉上方白棋、增加外气后，就一定已经有两只眼了吗？',
      answers: ['不一定，外气增加不等于多了一只眼', '一定，所有外气都是眼'], correct: 0,
      explanation: '提子可以增加气，但气与眼不同，仍需检查连接和后续着法。' }
  ]
};

const almostEdgeEyes = {
  ...edge, stones: edge.stones.filter(([row, col]) => row !== 0 || col !== 2)
};
const almostCornerEyes = {
  ...corner, stones: corner.stones.filter(([row, col]) => row !== 0 || col !== 3)
};
const makeEyesCourse = {
  shapes: {
    almostTwoEyes, center, eyeStraight: lives.eyeStraight,
    almostEdgeEyes, edge, almostCornerEyes, corner
  },
  demos: [
    { label: '补强边界', steps: [
      { shape: 'almostTwoEyes', eyes: true, text: '左边红圈已是一只眼，右边空点还缺一个边界。轮到黑方，看看能在哪里补强。' },
      { shape: 'almostTwoEyes', focusMove: true, moves: [[0, 2]], text: '黑棋补上右边的缺口，同一串棋围出两只分开的眼。' },
      { shape: 'center', eyes: true, surround: true, verify: true, text: '白棋堵住外气后，两只独立真眼仍在，白棋不能下入任何一只眼来提子。' }
    ] },
    { label: '直三的中间', steps: [
      { shape: 'eyeStraight', eyes: true, surround: true, text: '黑棋的外气已被白棋堵住。三个相邻空点是一片眼内空间，还不是两只分开的眼。现在黑方先走。' },
      { shape: 'eyeStraight', eyes: true, surround: true, moves: [[0, 0]], verifyEmpty: 2, text: '黑棋占住中间，留下左右两只独立的眼；白棋不能下入任何一只眼来提走整串黑棋。' }
    ] },
    { label: '白先占中间', steps: lifeCourse.demos[4].steps },
    { label: '别随意填真眼', steps: [
      { shape: 'center', eyes: true, surround: true, verify: true, text: '本例黑棋外气已被围住，但有两只独立真眼。观察黑棋自己填掉其中一只眼的后果。' },
      { shape: 'center', focusMove: true, surround: true, moves: [[0, -1]], text: '黑棋填入左眼。这手在本例合法，但黑棋只剩右眼一口气。' },
      { shape: 'center', focusMove: true, surround: true, moves: [[0, -1], [0, 1]], text: '轮到白方，白棋填掉最后一口气，提走整串黑棋。因此不要随意填掉已有的真眼。' }
    ] },
    { label: '边上补眼', steps: [
      { shape: 'almostEdgeEyes', text: '在上边，本例左边已有一只眼，右边空点还缺少一颗边界黑棋。轮到黑方。' },
      { shape: 'almostEdgeEyes', eyes: true, moves: [[0, 2]], text: '黑棋补上边界后，同一串棋借助棋盘边缘围出两只分开的眼。' },
      { shape: 'edge', eyes: true, surround: true, verify: true, text: '白棋围住外气后，两只眼仍保留。棋盘边缘帮助围眼，但仍要检查连接与真假。' }
    ] },
    { label: '角上补眼', steps: [
      { shape: 'almostCornerEyes', text: '在左上角，本例左边已有一只眼，右边空点的边界还缺一颗黑棋。轮到黑方。' },
      { shape: 'almostCornerEyes', eyes: true, moves: [[0, 3]], text: '黑棋补上右侧边界后，同一串棋借助棋盘上边和左边围出两只眼。' },
      { shape: 'corner', eyes: true, surround: true, verify: true, text: '白棋围住外气后，这两只独立真眼仍然保留。' }
    ] }
  ],
  practices: [
    { label: '盘中补边界', shape: 'almostTwoEyes', kind: 'vital', targets: [[0, 2]],
      prompt: '轮到黑方，请补上右边缺口，围出第二只眼。', hint: '观察右侧空点缺少的相邻边界。',
      resultEyes: [[0, -1], [0, 1]], success: '补上边界后，同一串黑棋围出两只分开的眼。' },
    { label: '直三做两眼', shape: 'eyeStraight', kind: 'vital', surround: true, targets: [[0, 0]],
      prompt: '白棋已围住外气，轮到黑方，请将直三眼内空间分成两只眼。', hint: '找三个相邻空点中间的位置。',
      resultEyes: [[0, -1], [0, 1]], success: '黑棋占住中间，留下左右两只独立的眼。' },
    { label: '边上补边界', shape: 'almostEdgeEyes', kind: 'vital', targets: [[0, 2]],
      prompt: '轮到黑方，请在上边补上右侧缺口，围出第二只眼。', hint: '沿棋盘上边看右侧空点还缺哪颗黑棋。',
      resultEyes: [[0, -1], [0, 1]], success: '黑棋借助棋盘边缘围出两只分开的眼。' },
    { label: '角上补边界', shape: 'almostCornerEyes', kind: 'vital', targets: [[0, 3]],
      prompt: '轮到黑方，请在左上角补上右侧缺口，围出第二只眼。', hint: '沿棋盘上边看右侧空点还缺哪颗黑棋。',
      resultEyes: [[0, 0], [0, 2]], success: '黑棋借助棋盘边界围出两只分开的眼。' },
    { label: '保留两只眼', shape: 'center', kind: 'eyes', surround: true,
      prompt: '请依次点击这串黑棋已有的两只真眼，不要填入黑棋。', hint: '找同一串黑棋围住的两个分开的空点。' }
  ],
  quizzes: [
    { label: '补边界', shape: 'almostTwoEyes', eyes: true, question: '本例黑棋先补上右侧缺口，可以做什么？',
      answers: ['围出第二只眼', '直接填掉左边已有的眼'], correct: 0,
      explanation: '补上右侧边界后，同一串黑棋围出两个分开的眼点。' },
    { label: '相邻空点', shape: 'eyeStraight', eyes: true, surround: true, question: '本例三个相邻的眼内空点，已经是三只独立真眼了吗？',
      answers: ['是，每个空点都自动算一只眼', '不是，黑先占中间才能分出两只眼'], correct: 1,
      explanation: '三个空点相连，白棋也可能在其中落子；本例黑先下中间可分成两眼。' },
    { label: '已有两眼', shape: 'center', eyes: true, surround: true, question: '本例外气已被围住，黑棋随意填掉一只已有真眼会怎样？',
      answers: ['只剩一口气，白棋可以提走整串', '仍然有两只独立真眼'], correct: 0,
      explanation: '黑棋填一眼后只剩另一口气，白棋可以填掉最后一口气并提子。' },
    { label: '眼内下子', shape: 'eyeStraight', eyes: true, surround: true, question: '在眼内空间下黑棋，是否一定是不好的自填眼？',
      answers: ['一定是，眼内任何地方都不能下', '不一定，本例黑下中间可以分成两只眼'], correct: 1,
      explanation: '占眼形关键点和随意填掉已有真眼不同，要看落子后的形状。' },
    { label: '边角做眼', shape: 'almostCornerEyes', question: '本例在角上做眼时，还需要检查什么？',
      answers: ['棋子连接、边界及眼的真假', '只要靠近棋盘边界就一定活'], correct: 0,
      explanation: '棋盘边界可以帮助围眼，但仍须检查同一串棋及眼点是否真实。' },
    { label: '先后手', shape: 'eyeStraight', eyes: true, surround: true, question: '本例关键点由谁先占，对后续做眼有影响吗？',
      answers: ['没有影响', '有影响，应该分别计算双方变化'], correct: 1,
      explanation: '本例黑先占中间可分成两眼，白先占中间则要继续计算。' }
  ]
};

const eyeVitalCourse = {
  shapes: lives,
  demos: [
    { label: '直三：先后手', steps: [
      ...lifeCourse.demos[3].steps,
      ...lifeCourse.demos[4].steps.map((item, index) => index ? { ...item, eyes: false, focusMove: true } : item)
    ] },
    { label: '曲三：先后手', steps: [
      ...lifeCourse.demos[5].steps,
      { shape: 'eyeBent', eyes: true, surround: true, text: '回到原来的曲三局面，换成白方先走，看看拐角会发生什么。' },
      { shape: 'eyeBent', focusMove: true, surround: true, turn: WHITE, moves: [[0, 0]], text: '白棋先占拐角，自己还有相邻空点作气，因此这手合法。' },
      { shape: 'eyeBent', focusMove: true, surround: true, turn: WHITE, moves: [[0, 0], [0, -1]], text: '这条变化中，黑棋填入左边后，整串只剩下方一口气。' },
      { shape: 'eyeBent', focusMove: true, surround: true, turn: WHITE, moves: [[0, 0], [0, -1], [1, 0]], text: '白棋填掉最后一口气并提走黑棋。这是一条具体变化，先后手会影响结果。' }
    ] },
    { label: '拐四：继续应对', steps: lifeCourse.demos[6].steps },
    { label: '丁四：中间要点', steps: lifeCourse.demos[7].steps },
    { label: '刀把五：先后手', steps: lifeCourse.demos[8].steps }
  ],
  practices: [
    { ...lifeCourse.practices[3], label: '直三：黑方做眼',
      resultEyes: [[0, -1], [0, 1]], success: '黑棋占住中间，留下左右两只独立的眼。' },
    { ...lifeCourse.practices[4], label: '曲三：黑方做眼',
      resultEyes: [[0, -1], [1, 0]], success: '黑棋占住拐角，留下两只独立的眼。' },
    { label: '直三：白方点入', shape: 'eyeStraight', kind: 'vital', turn: WHITE, surround: true, targets: [[0, 0]],
      prompt: '轮到白方，请在直三的关键点落子，限制黑棋做两眼。', hint: '找三个相邻空点中间的位置。',
      success: '白棋先占中间，还有相邻空点作气。后续仍需计算双方应对。' },
    { label: '曲三：白方点入', shape: 'eyeBent', kind: 'vital', turn: WHITE, surround: true, targets: [[0, 0]],
      prompt: '轮到白方，请在曲三的关键点落子，限制黑棋做两眼。', hint: '找同时挨着另外两个空点的拐角。',
      success: '白棋先占拐角，还有相邻空点作气。后续仍需计算双方应对。' },
    { ...lifeCourse.practices[5], label: '拐四：黑方要点',
      success: '这是本题的一个参考要点，仍需观察白方应对。' },
    { ...lifeCourse.practices[6], label: '丁四：黑方要点',
      resultEyes: [[0, -1], [0, 1], [1, 0]], success: '黑棋占住中间，留下三个分开的单点眼。' },
    { ...lifeCourse.practices[7], label: '五：黑方要点',
      success: '本例黑棋占住关键点后，已经是活棋。' }
  ],
  quizzes: [
    { label: '眼形是什么', shape: 'eyeStraight', eyes: true, surround: true, question: '本例直三眼形的三个点是什么？',
      answers: ['黑棋围出的三个空点', '三颗已经连在一起的黑棋'], correct: 0,
      explanation: '这里的直三描述眼内空间，不是三颗棋子的排列。' },
    { label: '先后手', shape: 'eyeStraight', eyes: true, surround: true, question: '本例外气已被围住，中间由黑棋还是白棋先占，会影响变化吗？',
      answers: ['不会，双方先后手没有区别', '会，要分别计算双方的着法'], correct: 1,
      explanation: '黑先占中间可分成两眼；白先时则要观察黑棋的应对。' },
    { label: '白棋点入', shape: 'eyeBent', eyes: true, surround: true, question: '本例白棋先下曲三拐角，为什么可以落子？',
      answers: ['白棋还有相邻空点作气', '白棋永远可以下在任何眼里'], correct: 0,
      explanation: '本例白棋下入拐角后还有气；其他眼形也要检查气和提子。' },
    { label: '丁四关键点', shape: 'eyeT', eyes: true, surround: true, question: '本例黑棋先占丁四中间后，留下几个分开的单点眼？',
      answers: ['一个', '三个'], correct: 1,
      explanation: '中间一手把三个相邻空点分开，本例留下三个单点眼。' },
    { label: '拐四变化', shape: 'eyeElbow', eyes: true, surround: true, question: '本例黑棋先占拐四要点后，需要看白棋如何应对吗？',
      answers: ['需要，还要继续计算后续变化', '不需要，所有拐四情况都完全一样'], correct: 0,
      explanation: '本课展示一条应对变化；角上的特殊情况也需要另行判断。' },
    { label: '刀把五', shape: 'eyeKnife', eyes: true, surround: true, question: '本例黑棋先占刀把五的关键点后，这串黑棋是活棋还是死棋？',
      answers: ['死棋', '活棋'], correct: 1,
      explanation: '黑棋保留一只单点眼，另一片空间可以做出第二只眼。' }
  ]
};

const atariCenter = { stones: [[-1, 0], [0, 1]], white: [[0, 0]], seed: [0, 0] };
const atariEdge = { origin: 'edge', stones: [[1, 0]], white: [[0, 0]], seed: [0, 0] };
const atariCorner = { origin: 'corner', stones: [], white: [[0, 0]], seed: [0, 0] };
const atariPair = {
  stones: [[-1, 0], [-1, 1], [1, 0], [1, 1]],
  white: [[0, 0], [0, 1]], seed: [0, 0]
};
const atariDouble = {
  stones: [[-1, -1], [-1, 1], [1, -1], [1, 1]],
  white: [[-1, 0], [1, 0]], seed: [-1, 0], seeds: [[-1, 0], [1, 0]]
};
const atariCourse = {
  shapes: {
    center: atariCenter, edge: atariEdge, corner: atariCorner, pair: atariPair, double: atariDouble,
    escaping: { ...atariCenter, stones: [...atariCenter.stones, [1, 0]] }
  },
  demos: [
    { label: '什么是打吃', steps: [
      { shape: 'center', liberties: true, text: '圈出的白棋有两口气。轮到黑方，可以占住其中一口气来打吃。' },
      { shape: 'center', liberties: true, focusMove: true, moves: [[1, 0]], text: '黑棋占住一口气，白棋只剩一口气，这叫打吃。白棋还在棋盘上，并没有被提走。' },
      { shape: 'center', liberties: true, focusMove: true, moves: [[1, 0], [0, -1]], text: '这条变化中，白棋沿最后一口气向左长出，与原来的白棋连成一串，暂时增加了气。' }
    ] },
    { label: '不应时提子', steps: [
      { shape: 'center', liberties: true, focusMove: true, moves: [[1, 0]], text: '黑棋先打吃，白棋只剩左边一口气。' },
      { shape: 'center', liberties: true, moves: [[1, 0], null], text: '这里假设白方停一手，没有应对。实际对局中白方也可能逃跑或选择其他着法。' },
      { shape: 'center', focusMove: true, moves: [[1, 0], null, [0, -1]], text: '黑棋占住白棋最后一口气，提走这颗白棋。打吃和提子是两步不同的变化。' }
    ] },
    { label: '边与角上的打吃', steps: [
      { shape: 'edge', liberties: true, text: '这颗边上的白棋只有棋盘内的气。轮到黑方，白棋现在有两口气。' },
      { shape: 'edge', liberties: true, focusMove: true, moves: [[0, -1]], text: '黑棋在边上占住一口气，白棋只剩另一口气，被打吃了。' },
      { shape: 'corner', liberties: true, text: '换到角上，棋盘外没有交叉点。这个空角上的白棋有两口气。' },
      { shape: 'corner', liberties: true, focusMove: true, moves: [[0, 1]], text: '黑棋占住其中一口气，角上的白棋只剩一口气。' }
    ] },
    { label: '打吃整串', steps: [
      { shape: 'pair', liberties: true, text: '两颗白棋上下左右相连，共用两口气。轮到黑方。' },
      { shape: 'pair', liberties: true, focusMove: true, moves: [[0, -1]], text: '黑棋占住左边一口气，整串两颗白棋共同只剩右边一口气。' },
      { shape: 'pair', liberties: true, focusMove: true, moves: [[0, -1], [0, 2]], text: '这条变化中，白棋从右边长出，整串暂时增加了气。打吃不保证一定能提子。' }
    ] },
    { label: '一手双打', steps: [
      { shape: 'double', allGroups: true, liberties: true, text: '上下两颗白棋属于不同的棋串，各有两口气。它们共享中间一个空点。' },
      { shape: 'double', allGroups: true, liberties: true, focusMove: true, moves: [[0, 0]], text: '黑棋下在中间，两串白棋各剩一口气。这是一手同时打吃两串，叫双打。' },
      { shape: 'double', allGroups: true, liberties: true, focusMove: true, moves: [[0, 0], [-2, 0]], text: '这条变化中，白棋先向上长出，救上方一串；下方白棋仍只剩一口气。' },
      { shape: 'double', allGroups: true, liberties: true, focusMove: true, moves: [[0, 0], [-2, 0], [2, 0]], text: '黑棋占住下方白棋最后一口气并提子。双打也要检查对方是否有其他应对。' }
    ] }
  ],
  practices: [
    { label: '盘中打吃', shape: 'center', kind: 'atari', prompt: '轮到黑方，请选择一口气落子，让圈出的白棋只剩一口气。', hint: '先找到白棋的两口气，任选一口落子。' },
    { label: '边上打吃', shape: 'edge', kind: 'atari', prompt: '轮到黑方，请在棋盘边上打一吃。', hint: '边上的白棋只有两个相邻空点。' },
    { label: '角上打吃', shape: 'corner', kind: 'atari', prompt: '轮到黑方，请让角上的白棋只剩一口气。', hint: '角上白棋的两口气都在棋盘内。' },
    { label: '打吃两子', shape: 'pair', kind: 'atari', prompt: '轮到黑方，请打吃圈出的两颗白棋串。', hint: '这两颗白棋共享左右两口气。' },
    { label: '白棋向外长', shape: 'escaping', kind: 'escape', turn: WHITE, prompt: '白棋被打吃了。轮到白方，请沿最后一口气向外长出，增加这串棋的气。', hint: '找圈出白棋仅剩的那口气。' },
    { label: '找到双打', shape: 'double', kind: 'doubleAtari', allGroups: true, prompt: '轮到黑方，请用一手让两串白棋各只剩一口气。', hint: '看看两串白棋共同的一口气。' }
  ],
  quizzes: [
    { label: '打吃的意思', shape: 'center', question: '打吃后，被打吃的一串棋还剩几口气？',
      answers: ['一口气', '没有气，已经被提走'], correct: 0,
      explanation: '打吃是只剩一口气；占住最后一口气后才提子。' },
    { label: '已经提走了吗', shape: 'escaping', liberties: true, question: '本例白棋只剩一口气，已经被提走了吗？',
      answers: ['已经提走', '没有，白棋仍在棋盘上'], correct: 1,
      explanation: '白棋还有一口气，仍在棋盘上；轮到白方时还可以考虑应对。' },
    { label: '向外长', shape: 'escaping', liberties: true, question: '本例轮到白方，沿最后一口气向左长出会怎样？',
      answers: ['与原白棋相连，暂时增加气', '原白棋会立即被提走'], correct: 0,
      explanation: '这条变化中白棋长出后连成一串，并获得更多气；以后仍要看双方应对。' },
    { label: '棋串的气', shape: 'pair', liberties: true, question: '两颗相连的白棋怎样计算气？',
      answers: ['每颗各自计算，不看连接', '作为一串，共同计算气'], correct: 1,
      explanation: '上下左右相连的棋子属于同一串，气由整串共同计算。' },
    { label: '边与角', shape: 'corner', liberties: true, question: '这颗空角上的白棋有几口气？',
      answers: ['两口，棋盘外没有气', '四口，棋盘外也有气'], correct: 0,
      explanation: '角上只有两个相邻的棋盘内交叉点。' },
    { label: '双打', shape: 'double', allGroups: true, question: '双打是什么意思？',
      answers: ['把一串棋的同一口气算两次', '一手同时打吃两串棋'], correct: 1,
      explanation: '本例黑棋占中间后，两串白棋各只剩一口气；仍需考虑对方应对。' }
  ]
};

const cutJump = { stones: [[0, -1], [0, 1]], seed: [0, -1], seeds: [[0, -1], [0, 1]] };
const cutDiagonal = { stones: [[0, 0], [1, 1]], seed: [0, 0], seeds: [[0, 0], [1, 1]] };
const cutTight = { stones: [[0, -1], [0, 1], [-1, 0]], seed: [0, -1], seeds: [[0, -1], [0, 1]] };
const cutCourse = {
  shapes: {
    jump: cutJump,
    diagonal: cutDiagonal,
    tight: cutTight,
    tightStone: { ...cutTight, white: [[0, 0]] },
    edge: { origin: 'edge', stones: [[1, -1], [1, 1]], seed: [1, -1], seeds: [[1, -1], [1, 1]] },
    corner: { origin: 'corner', stones: [[0, 0], [0, 2]], seed: [0, 0], seeds: [[0, 0], [0, 2]] }
  },
  demos: [
    { label: '占住连接点', steps: [
      { shape: 'jump', allGroups: true, text: '两颗圈出的黑棋隔着一个空点，现在是两串，还没有直接相连。轮到白方。' },
      { shape: 'jump', allGroups: true, turn: WHITE, moves: [[0, 0]], focusMove: true, text: '白棋占住中间的连接点，这叫断。黑棋不能再从这个点直接接上，但还要看其他连接路线。' }
    ] },
    { label: '先接保护断点', steps: [
      { shape: 'jump', allGroups: true, text: '同样的局面，换成黑方先走。看看黑棋怎样保护中间的断点。' },
      { shape: 'jump', allGroups: true, moves: [[0, 0]], focusMove: true, liberties: true, text: '黑棋先在中间接上，三颗黑棋成为同一串。白棋不能在已被占住的点落子。' }
    ] },
    { label: '斜着还有另一条路', steps: [
      { shape: 'diagonal', allGroups: true, text: '两颗黑棋斜着相邻，并不是同一串。它们之间有两个可以直接连接的空点。' },
      { shape: 'diagonal', allGroups: true, turn: WHITE, moves: [[0, 1]], focusMove: true, text: '白棋占住其中一个点，但另一个连接点仍然空着。只占一个点，并不一定能切断连接。' },
      { shape: 'diagonal', allGroups: true, turn: WHITE, moves: [[0, 1], [1, 0]], focusMove: true, liberties: true, text: '黑棋从另一个点接上，三颗黑棋成为同一串。断之前要检查对方的应对。' }
    ] },
    { label: '断子气紧被提', steps: [
      { shape: 'tight', allGroups: true, text: '白方想在中间断开左右黑棋。先看看中间落子后的气。' },
      { shape: 'tight', allGroups: true, turn: WHITE, moves: [[0, 0]], focusMove: true, text: '白棋虽然占住连接点，自己却只剩下方一口气，已经被打吃。' },
      { shape: 'tight', allGroups: true, turn: WHITE, moves: [[0, 0], [1, 0]], focusMove: true, liberties: true, text: '黑棋提掉断子，中间空点被四颗黑棋围住，白棋现在不能直接下入。黑棋通常不必填这里；这个点可能成为黑方的目，但周围断点或气发生变化时要重新判断。这四颗黑棋目前不是同一串，不能直接称为同一串棋的真眼。' }
    ] },
    { label: '边上的断点', steps: [
      { shape: 'edge', allGroups: true, text: '这两串黑棋靠近上边，中间也有一个直接连接点。轮到白方。' },
      { shape: 'edge', allGroups: true, turn: WHITE, moves: [[1, 0]], focusMove: true, text: '白棋占住中间点，两串黑棋暂时不能从这里直接接上。还需观察白棋的气和黑棋其他连接路线。' }
    ] }
  ],
  practices: [
    { label: '盘中找断点', shape: 'jump', kind: 'place', turn: WHITE, allGroups: true, targets: [[0, 0]], prompt: '轮到白方，请占住两串黑棋中间的直接连接点。', hint: '看看两颗黑棋中间的空点。', success: '白棋占住了中间连接点，黑棋还可能从别处连接。' },
    { label: '边上找断点', shape: 'edge', kind: 'place', turn: WHITE, allGroups: true, targets: [[1, 0]], prompt: '轮到白方，请占住边上两串黑棋中间的直接连接点。', hint: '找两颗黑棋中间的空点，注意棋盘边界。', success: '白棋占住了连接点，还要留意双方后续着法。' },
    { label: '角上找断点', shape: 'corner', kind: 'place', turn: WHITE, allGroups: true, targets: [[0, 1]], prompt: '轮到白方，请占住角上两串黑棋中间的直接连接点。', hint: '找两颗黑棋中间的空点。', success: '白棋占住连接点，但这颗白棋只剩一口气，黑棋可以提掉它。' },
    { label: '先接上', shape: 'jump', kind: 'place', allGroups: true, targets: [[0, 0]], prompt: '轮到黑方，请把两颗黑棋直接接成一串。', hint: '在两颗黑棋中间落子。', success: '三颗黑棋上下左右相连，成为同一串。' },
    { label: '斜棋怎样接', shape: 'diagonal', kind: 'place', allGroups: true, targets: [[0, 1], [1, 0]], prompt: '轮到黑方，请选一个空点，把两颗斜着的黑棋直接接成一串。', hint: '两颗斜棋之间有两个可选择的连接点。', success: '这手把两颗斜棋直接接成一串，另一个连接点也可以。' },
    { label: '提掉断子', shape: 'tightStone', kind: 'place', allGroups: true, targets: [[1, 0]], prompt: '轮到黑方，白色断子只剩一口气。请提掉这颗白棋。', hint: '先找到白棋最后一口气。', success: '黑棋提掉断子，白棋现在不能直接下入中间空点。黑棋通常不必填这里，但还要留意周围断点。' }
  ],
  quizzes: [
    { label: '断的目的', shape: 'jump', allGroups: true, question: '本例白棋在中间落子，首先占住了什么？',
      answers: ['两串黑棋的直接连接点', '黑棋已经连成的棋串内部'], correct: 0,
      explanation: '黑棋原来是两串，白棋占住中间点后，黑棋不能从该点直接连接。' },
    { label: '已经连上了吗', shape: 'jump', allGroups: true, question: '本例两颗黑棋隔着一个空点，现在属于同一串吗？',
      answers: ['是，中间隔空也算相连', '不是，上下左右相邻才直接相连'], correct: 1,
      explanation: '隔着一个空点时还没有连成一串，黑棋可以考虑先接。' },
    { label: '斜着相邻', shape: 'diagonal', allGroups: true, question: '白棋占住两个连接点中的一个，黑棋还能从另一个点接吗？',
      answers: ['本例可以', '一定不可以'], correct: 0,
      explanation: '本例另一个连接点仍为空，黑棋可以在那里接上。' },
    { label: '断后一定成功吗', shape: 'edge', allGroups: true, question: '白棋占住这个连接点后，能否立即断定黑棋永远不能连上？',
      answers: ['可以，不必看后续', '不能，还要看其他路线和双方应对'], correct: 1,
      explanation: '占住一个直接连接点不等于封死所有连接路线。' },
    { label: '断子的气', shape: 'tightStone', allGroups: true, question: '本例白色断子只剩一口气，黑方可以怎样应对？',
      answers: ['占住最后一口气提掉白棋', '棋子被断后就不能再落子'], correct: 0,
      explanation: '黑棋可以提掉断子，通常不必再填中间空点；还要留意周围断点和气的变化。' },
    { label: '保护断点', shape: 'jump', allGroups: true, question: '本例轮到黑方，要保护中间连接点可以怎样走？',
      answers: ['等待白棋先占住中间', '先在中间接上'], correct: 1,
      explanation: '黑棋先占住中间点，两颗棋就直接连成一串。' }
  ]
};

const haneCenter = { stones: [[0, -1]], white: [[0, 0]], seed: [0, -1] };
const haneTight = {
  stones: [[0, -1]], white: [[0, 0], [-2, 0], [-1, 1]], seed: [0, -1]
};
const haneCourse = {
  shapes: {
    center: haneCenter,
    bent: { ...haneCenter, stones: [[0, -1], [-1, 0]], seeds: [[0, -1], [-1, 0]] },
    edge: { origin: 'edge', stones: [[1, -1]], white: [[1, 0]], seed: [1, -1] },
    edgeWhite: { origin: 'edge', stones: [[1, -1]], white: [[1, 0]], seed: [1, 0] },
    tight: haneTight,
    tightMove: { ...haneTight, seed: [-1, 0] },
    tightBent: { ...haneTight, stones: [[0, -1], [-1, 0]], seed: [-1, 0] }
  },
  demos: [
    { label: '认识扳', steps: [
      { shape: 'center', text: '黑棋和白棋左右紧贴。轮到黑方，看看黑棋怎样沿着白棋的一侧扳出。' },
      { shape: 'center', moves: [[-1, 0]], focusMove: true, text: '黑棋落在白棋上方，与白棋紧贴，也在原黑棋的斜上方，这叫扳。两颗黑棋斜着，还没有直接连成一串。' },
      { shape: 'center', moves: [[-1, 0], [-1, -1]], focusMove: true, text: '这条变化中，白棋占住两颗黑棋之间的连接点，形成切断。扳后要留意断点和双方的气。' }
    ] },
    { label: '向另一侧扳', steps: [
      { shape: 'center', text: '还是黑白两棋紧贴的局面，轮到黑方。除了向上，黑棋还可以观察另一侧。' },
      { shape: 'center', moves: [[1, 0]], focusMove: true, text: '黑棋紧贴白棋下方扳出。两侧都能落子时，选择哪边要结合周围棋子和全局判断。' }
    ] },
    { label: '扳后保护断点', steps: [
      { shape: 'center', text: '轮到黑方，先观察双方紧贴的局面。' },
      { shape: 'center', moves: [[-1, 0]], focusMove: true, text: '黑棋向上扳出，两颗黑棋斜着，还存在断点。' },
      { shape: 'center', moves: [[-1, 0], [0, 1]], focusMove: true, text: '这条变化中，白棋选择向右长，没有立即切断黑棋。' },
      { shape: 'center', moves: [[-1, 0], [0, 1], [-1, -1]], focusMove: true, liberties: true, text: '黑棋在断点接上，三颗黑棋连成一串。这只是一种变化，白棋也可能先断。' }
    ] },
    { label: '边上的扳', steps: [
      { shape: 'edge', text: '黑白两棋靠近上边紧贴，轮到黑方。看看向棋盘内侧扳的变化。' },
      { shape: 'edge', moves: [[2, 0]], focusMove: true, text: '黑棋紧贴白棋向下、朝棋盘内侧扳出，与原黑棋之间留下断点。' },
      { shape: 'edge', moves: [[2, 0], [2, -1]], focusMove: true, text: '这条变化中白棋占住断点，两颗黑棋不能从这里直接接上。接着看看上方的白棋。' },
      { shape: 'edgeWhite', moves: [[2, 0], [2, -1], [1, 1]], focusMove: true, liberties: true, text: '黑棋从白棋右侧打吃。九路棋盘上这手是 F8，圈出的白棋只剩边线上一口气。' },
      { shape: 'edgeWhite', moves: [[2, 0], [2, -1], [1, 1], [0, 0]], focusMove: true, liberties: true, text: '白棋沿最后一口气长到边线。九路棋盘上是 E9，两颗白棋连成一串，暂时有左右两口气。' },
      { shape: 'edgeWhite', moves: [[2, 0], [2, -1], [1, 1], [0, 0], [0, -1]], focusMove: true, liberties: true, text: '黑棋先从左侧打吃，白棋只剩右边一口气。' },
      { shape: 'edgeWhite', moves: [[2, 0], [2, -1], [1, 1], [0, 0], [0, -1], [0, 1]], focusMove: true, liberties: true, text: '白棋沿边线向右长，整串仍只剩一口气：棋盘外没有气。' },
      { shape: 'edgeWhite', moves: [[2, 0], [2, -1], [1, 1], [0, 0], [0, -1], [0, 1], [0, 2]], focusMove: true, text: '黑棋继续占住最后一口气，提掉这三颗白棋。先前断在下面的白棋仍留在棋盘上。' },
      { shape: 'edgeWhite', moves: [[2, 0], [2, -1], [1, 1], [0, 0], [0, 1]], focusMove: true, liberties: true, text: '再回到白棋刚长到边线的局面：黑棋也可以先从右侧打吃。' },
      { shape: 'edgeWhite', moves: [[2, 0], [2, -1], [1, 1], [0, 0], [0, 1], [0, -1]], focusMove: true, liberties: true, text: '白棋沿边线向左长，整串同样只剩一口气。' },
      { shape: 'edgeWhite', moves: [[2, 0], [2, -1], [1, 1], [0, 0], [0, 1], [0, -1], [0, -2]], focusMove: true, text: '黑棋再占住最后一口气，也提掉这三颗白棋。本例中无论先从哪边打吃，白棋都无法救出上边这一串。' }
    ] },
    { label: '气紧时小心扳', steps: [
      { shape: 'tight', text: '白棋周围还有帮手。轮到黑方，先看看向上扳会发生什么。' },
      { shape: 'tightMove', moves: [[-1, 0]], focusMove: true, liberties: true, text: '黑棋向上扳后，新黑棋只有左边一口气，已经被打吃；它和原黑棋只是斜着，并未直接相连。' },
      { shape: 'tightMove', moves: [[-1, 0], [-1, -1]], focusMove: true, text: '白棋占住最后一口气，提掉扳出的黑棋。扳不一定安全，落子前要数气并考虑对方应对。' }
    ] }
  ],
  practices: [
    { label: '向上扳', shape: 'center', kind: 'place', focusMove: true, targets: [[-1, 0]], prompt: '轮到黑方，请紧贴白棋上方扳出。', hint: '选择白棋正上方、圈出的黑棋斜上方的空点。', success: '黑棋向上扳出，新子与原黑棋斜着，留下断点。' },
    { label: '向下扳', shape: 'center', kind: 'place', focusMove: true, targets: [[1, 0]], prompt: '轮到黑方，请紧贴白棋下方扳出。', hint: '选择白棋正下方、圈出的黑棋斜下方的空点。', success: '黑棋向下扳出，向哪边扳还要结合局面判断。' },
    { label: '边上向内扳', shape: 'edge', kind: 'place', focusMove: true, targets: [[2, 0]], prompt: '轮到黑方，请紧贴白棋向下、朝棋盘内侧扳出。', hint: '选择白棋正下方的空点。', success: '黑棋朝棋盘内侧扳出，要注意断点和双方的气。' },
    { label: '两侧选一侧', shape: 'center', kind: 'place', focusMove: true, targets: [[-1, 0], [1, 0]], prompt: '轮到黑方，请任选白棋的上侧或下侧扳出。', hint: '找白棋上方和下方、分别位于黑棋斜侧的空点。', success: '这一侧可以扳出；另一侧也可以，实际选择需看全局。' },
    { label: '找到扳后的断点', shape: 'bent', kind: 'place', turn: WHITE, allGroups: true, focusMove: true, targets: [[-1, -1]], prompt: '黑棋已向上扳。轮到白方，请占住两颗黑棋之间的直接连接点。', hint: '找两颗斜着的黑棋中间唯一的空连接点。', success: '白棋占住断点，两颗黑棋不能从这里直接接上，还要看其他连接路线。' },
    { label: '提掉气紧的扳子', shape: 'tightBent', kind: 'place', turn: WHITE, focusMove: true, targets: [[-1, -1]], prompt: '轮到白方，圈出的扳子只剩一口气。请提掉这颗黑棋。', hint: '先找到圈出黑棋唯一的一口气。', success: '白棋占住最后一口气，提掉扳出的黑棋。扳出前要数清自己的气。' }
  ],
  quizzes: [
    { label: '扳出的形状', shape: 'center', question: '本例黑棋向上扳出后，新黑棋与原黑棋是什么关系？',
      answers: ['斜着相邻，仍是两串', '上下相邻，连成一串'], correct: 0,
      explanation: '本例扳子与原黑棋斜着相邻，还没有直接连成一串。' },
    { label: '白棋会怎样', shape: 'bent', question: '黑棋扳出后，白棋一定只能停着吗？',
      answers: ['是，白棋不能再下', '不是，白棋还可以考虑应对'], correct: 1,
      explanation: '本例白棋可以在两颗黑棋之间切断；也可能选择其他着法。' },
    { label: '两侧方向', shape: 'center', question: '本例黑棋紧贴白棋，上下两个扳点都为空。方向应怎样选？',
      answers: ['结合周围局面和全局判断', '永远只能向上扳'], correct: 0,
      explanation: '本例上下都可以扳；实战要看双方棋子、气和全局。' },
    { label: '扳了一定有利吗', shape: 'center', question: '只要下出扳，是否一定有利？',
      answers: ['一定有利，不用看后续', '不一定，还要看对方应对'], correct: 1,
      explanation: '扳只是局部手段，得失要结合气、连接和后续变化判断。' },
    { label: '气紧的扳', shape: 'tightBent', liberties: true, question: '本例圈出的扳子只剩一口气。轮到白方，可以怎样走？',
      answers: ['占住最后一口气提掉黑棋', '黑棋扳出后就不能被提'], correct: 0,
      explanation: '白棋占住最后一口气可以提掉圈出的扳子；原黑棋与扳子并未直接相连。' },
    { label: '边线附近', shape: 'edge', question: '在边线附近扳时，棋盘外的地方能算作气吗？',
      answers: ['能，棋盘外也可以落子', '不能，气必须是棋盘内相邻的空点'], correct: 1,
      explanation: '棋盘外没有交叉点，数气时只看棋盘内相邻的空点。' }
  ]
};

const snapCorner = {
  origin: 'corner', stones: [[0, 2], [1, 2], [2, 0], [2, 1]], white: [[1, 0], [1, 1]], seed: [1, 0]
};
const snapCenter = {
  stones: [[-2, 0], [-2, -1], [-1, -2], [0, -2], [2, -1], [1, -2], [2, 0], [1, 1], [-2, 1], [-1, 2], [0, 2]],
  white: [[-1, 0], [-1, -1], [0, -1], [1, -1], [1, 0], [-1, 1]], seed: [-1, 0]
};
const snapKo = {
  stones: [[-1, 0], [0, -1], [1, 0]], white: [[0, 0], [-1, 1], [1, 1], [0, 2]], seed: [0, 0]
};
const snapbackCourse = {
  shapes: {
    corner: snapCorner, cornerThrow: { ...snapCorner, seed: [0, 0] },
    center: snapCenter, centerThrow: { ...snapCenter, seed: [0, 0] },
    ko: snapKo, koCapturer: { ...snapKo, seed: [0, 1] }
  },
  demos: [
    { label: '认识倒扑', steps: [
      { shape: 'corner', liberties: true, text: '角上圈出的两颗白棋连成一串，有两口气。轮到黑方，看看角上的变化。' },
      { shape: 'cornerThrow', moves: [[0, 0]], focusMove: true, liberties: true, text: '黑棋扑入角上，自己只剩一口气，却也让白棋只剩同一个空点作气。' },
      { shape: 'corner', moves: [[0, 0], [0, 1]], focusMove: true, liberties: true, text: '白棋提掉一颗黑棋，角上重新变成空点。白棋三子连成一串，却只剩角上这一口气。' },
      { shape: 'corner', moves: [[0, 0], [0, 1], [0, 0]], focusMove: true, text: '黑棋立即回到角上，提掉三颗白棋：先弃一子，再反提更多棋子，这就是本例的倒扑。' }
    ] },
    { label: '盘中的倒扑', steps: [
      { shape: 'center', liberties: true, text: '换到盘中：圈出的六颗白棋连成一串，共有两口气。轮到黑方。' },
      { shape: 'centerThrow', moves: [[0, 0]], focusMove: true, liberties: true, text: '黑棋扑入，自己只剩右边一口气，白棋整串也只剩这一口气。' },
      { shape: 'center', moves: [[0, 0], [0, 1]], focusMove: true, liberties: true, text: '白棋在右边提掉一颗黑棋；白棋七子连成一串，只剩中间这一口气。' },
      { shape: 'center', moves: [[0, 0], [0, 1], [0, 0]], focusMove: true, text: '黑棋立即在中间反提七颗白棋。要逐手数清气和提子，不能只看外形。' }
    ] },
    { label: '如果白棋不提', steps: [
      { shape: 'cornerThrow', moves: [[0, 0]], focusMove: true, liberties: true, text: '角上黑棋扑入后，黑棋和白棋都只剩同一个空点作气。现在轮到白方。' },
      { shape: 'cornerThrow', moves: [[0, 0], null], liberties: true, text: '假设白方停一手，没有提子。实战中还要考虑白方的其他选择。' },
      { shape: 'corner', moves: [[0, 0], null, [0, 1]], focusMove: true, text: '黑棋占住白棋最后一口气，直接提掉原来的两颗白棋。这条变化没有发生倒扑。' }
    ] },
    { label: '倒扑与打劫', steps: [
      { shape: 'ko', liberties: true, text: '换一个局面：圈出的白棋只剩右边一口气。轮到黑方。' },
      { shape: 'koCapturer', moves: [[0, 1]], focusMove: true, liberties: true, text: '黑棋提掉一颗白棋，新黑棋也只剩被提子处的一口气。' },
      { shape: 'koCapturer', moves: [[0, 1]], illegalKo: [0, 0], liberties: true, text: '白棋如果马上提回一子，棋盘会恢复到黑棋提子前的局面。这是打劫，白棋不能立即提回；与刚才合法反提多子的倒扑不同。' }
    ] }
  ],
  practices: [
    { label: '角上先扑', shape: 'corner', kind: 'place', focusMove: true, targets: [[0, 0]], prompt: '轮到黑方，请在角上扑入，为倒扑做准备。', hint: '找角上与白棋相邻的空点。', success: '黑棋扑入后自己和白棋都只剩同一个空点作气。' },
    { label: '角上白棋提子', shape: 'cornerThrow', kind: 'place', focusMove: true, moves: [[0, 0]], targets: [[0, 1]], prompt: '轮到白方，请占住黑色扑子最后一口气并提子。', hint: '找圈出黑棋唯一的一口气。', success: '白棋提掉一颗黑棋，但自己的棋串也只剩角上一口气。' },
    { label: '角上反提', shape: 'corner', kind: 'place', focusMove: true, moves: [[0, 0], [0, 1]], targets: [[0, 0]], prompt: '轮到黑方，请在角上反提圈出的白棋。', hint: '白棋刚提走的黑子原来在哪里？', success: '黑棋立即反提三颗白棋，完成倒扑。' },
    { label: '盘中先扑', shape: 'center', kind: 'place', focusMove: true, targets: [[0, 0]], prompt: '轮到黑方，请在白棋串的左侧空点扑入，为倒扑做准备。', hint: '白棋整串有两口气，找左边的那一口。', success: '黑棋扑入后，自己和白棋都只剩右边的空点作气。' },
    { label: '盘中白棋提子', shape: 'centerThrow', kind: 'place', focusMove: true, moves: [[0, 0]], targets: [[0, 1]], prompt: '轮到白方，请占住黑色扑子最后一口气并提子。', hint: '找圈出黑棋唯一的一口气。', success: '白棋提掉一颗黑棋，但整串只剩中间一口气。' },
    { label: '盘中反提', shape: 'center', kind: 'place', focusMove: true, moves: [[0, 0], [0, 1]], targets: [[0, 0]], prompt: '轮到黑方，请在中间反提整串白棋。', hint: '找白棋刚刚提走黑子的位置。', success: '黑棋立即反提七颗白棋，完成倒扑。' }
  ],
  quizzes: [
    { label: '倒扑的次序', shape: 'corner', question: '本例倒扑的正确次序是什么？',
      answers: ['黑扑入，白提一子，黑反提白棋', '黑棋先提三子，白棋再提黑棋'], correct: 0,
      explanation: '黑棋先扑入并被提，之后利用白棋只剩一口气立即反提。' },
    { label: '扑子还有气吗', shape: 'cornerThrow', moves: [[0, 0]], liberties: true, question: '本例黑棋扑入后，还剩多少口气？',
      answers: ['没有气，已经被提走', '一口气，黑棋还在棋盘上'], correct: 1,
      explanation: '黑棋还有一口气，所以这手合法；它还要等白棋落子才会被提走。' },
    { label: '白棋提后', shape: 'corner', moves: [[0, 0], [0, 1]], liberties: true, question: '白棋提掉黑子后，本例三颗白棋还剩几口气？',
      answers: ['一口，在刚被提子的位置', '四口，每颗白棋各有一口'], correct: 0,
      explanation: '三颗白棋已经连成一串，共同只剩角上一口气。' },
    { label: '反提多少子', shape: 'corner', moves: [[0, 0], [0, 1]], liberties: true, question: '本例黑棋在角上反提后，会提掉几颗白棋？',
      answers: ['一颗', '三颗'], correct: 1,
      explanation: '白棋提子后连成三子一串，黑棋占住最后一口气会提掉整串。' },
    { label: '倒扑与劫', shape: 'koCapturer', moves: [[0, 1]], liberties: true, question: '本例白棋马上提回会恢复提子前的原局。白棋可以立即提回吗？',
      answers: ['不能，这是打劫', '可以，所有提回都合法'], correct: 0,
      explanation: '本例立即提回会重复上一步之前的棋盘局面，因此受劫的规则限制。' },
    { label: '白棋不提', shape: 'cornerThrow', moves: [[0, 0]], question: '本例黑棋扑入后，白棋是否一定会选择提子？',
      answers: ['一定会，白棋没有其他选择', '不一定，要考虑白棋的其他应对'], correct: 1,
      explanation: '倒扑是一条具体变化；实战中对方不一定提子，需要继续分析。' }
  ]
};

const squeezeRace = {
  stones: [[0, 0], [-1, 0], [-2, 1], [-1, 2]],
  white: [[-2, 0], [-1, -1], [0, -1], [1, 0], [-1, 1]],
  seed: [0, 0], seeds: [[0, 0], [-1, 1]]
};
const squeezeCourse = {
  shapes: {
    three: { stones: [[0, -1]], white: [[0, 0]], seed: [0, 0] },
    two: atariCenter,
    edge: haneCourse.shapes.edgeWhite,
    race: squeezeRace
  },
  demos: [
    { label: '从紧气到打吃', steps: [
      { shape: 'three', liberties: true, text: '圈出的白棋有三口气。轮到黑方，看看双方一手一手落子后，白棋的气怎样变化。' },
      { shape: 'three', moves: [[-1, 0]], focusMove: true, liberties: true, text: '黑棋占住上方一口气，白棋从三口气变成两口气，这叫紧气。白棋还没有被打吃。' },
      { shape: 'three', moves: [[-1, 0], [0, -2]], focusMove: true, liberties: true, text: '这条变化中，白棋选择在左边贴住黑棋，没有增加中间白棋的气。还要注意左边双方的气。' },
      { shape: 'three', moves: [[-1, 0], [0, -2], [0, 1]], focusMove: true, liberties: true, text: '黑棋再占住右边一口气，中间白棋只剩下方一口气，受到打吃。' },
      { shape: 'three', moves: [[-1, 0], [0, -2], [0, 1], [1, 0]], focusMove: true, liberties: true, text: '白棋沿最后一口气向下长出，暂时增加了气。打吃不保证一定能提子。' }
    ] },
    { label: '对方不应才提子', steps: [
      { shape: 'two', liberties: true, text: '这颗白棋有两口气。轮到黑方，可以先占住其中一口。' },
      { shape: 'two', moves: [[1, 0]], focusMove: true, liberties: true, text: '黑棋占住下方一口气，白棋只剩左边一口气，还在棋盘上。' },
      { shape: 'two', moves: [[1, 0], null], liberties: true, text: '假设白方停一手，没有应对。实战中白方也可能长出或另有着法。' },
      { shape: 'two', moves: [[1, 0], null, [0, -1]], focusMove: true, text: '黑棋再占住最后一口气，提掉白棋。要区分紧气、打吃和提子的先后。' }
    ] },
    { label: '边上连续打吃', steps: [
      { shape: 'edge', moves: [[2, 0], [2, -1], [1, 1]], focusMove: true, liberties: true, text: '接着看之前边上的扳：黑棋打吃上方白棋，白棋只剩边线上一口气。' },
      { shape: 'edge', moves: [[2, 0], [2, -1], [1, 1], [0, 0]], focusMove: true, liberties: true, text: '白棋长到边线上，两子连成一串，暂时有左右两口气。' },
      { shape: 'edge', moves: [[2, 0], [2, -1], [1, 1], [0, 0], [0, -1]], focusMove: true, liberties: true, text: '黑棋从左边再打吃，白棋只剩右边一口气；也可以先从右边打吃。' },
      { shape: 'edge', moves: [[2, 0], [2, -1], [1, 1], [0, 0], [0, -1], [0, 1]], focusMove: true, liberties: true, text: '白棋向右长，整串仍只剩一口气：棋盘外没有气。' },
      { shape: 'edge', moves: [[2, 0], [2, -1], [1, 1], [0, 0], [0, -1], [0, 1], [0, 2]], focusMove: true, text: '黑棋继续占住最后一口气，提掉上方三颗白棋。下面的白棋不属于这一串，仍在棋盘上。' }
    ] },
    { label: '共同气：黑方先走', steps: [
      { shape: 'race', allGroups: true, liberties: true, text: '圈出的两颗黑棋连成一串，右上方圈出的白棋是另一串；它们各只剩同一个空点作气。轮到黑方。' },
      { shape: 'race', moves: [[0, 1]], allGroups: true, focusMove: true, liberties: true, text: '黑棋占住共同的最后一口气，提掉右上方一颗白棋。黑棋与新子相连，获得新的气。' }
    ] },
    { label: '共同气：白方先走', steps: [
      { shape: 'race', turn: WHITE, allGroups: true, liberties: true, text: '还是刚才的局面，现在换成白方先走。看看共同的最后一口气会带来什么变化。' },
      { shape: 'race', turn: WHITE, moves: [[0, 1]], allGroups: true, focusMove: true, liberties: true, text: '白棋占住共同气，提掉圈出的两颗黑棋。相同局面先后手不同，结果也不同。' }
    ] }
  ],
  practices: [
    { label: '三气紧成两气', shape: 'three', kind: 'place', focusMove: true, targets: [[-1, 0], [0, 1], [1, 0]], prompt: '轮到黑方，请占住白棋一口气，让它从三口气变成两口气。', hint: '白棋有上、右、下三口气，任选一口。', success: '白棋还剩两口气，尚未被打吃。' },
    { label: '两气紧成打吃', shape: 'two', kind: 'atari', prompt: '轮到黑方，请占住一口气，让白棋只剩一口气。', hint: '找到白棋的两口气，任选一口落子。' },
    { label: '边上再次打吃', shape: 'edge', kind: 'place', focusMove: true, moves: [[2, 0], [2, -1], [1, 1], [0, 0]], targets: [[0, -1], [0, 1]], prompt: '轮到黑方，请任选一侧，让边线上圈出的白棋串只剩一口气。', hint: '这串白棋在边线上还有左右两口气。', success: '黑棋再次打吃；白棋若沿边线长出，这一例中仍只剩一口气。' },
    { label: '边上沿气长出', shape: 'edge', kind: 'place', focusMove: true, moves: [[2, 0], [2, -1], [1, 1], [0, 0], [0, -1]], targets: [[0, 1]], prompt: '轮到白方，请沿圈出白棋最后一口气向右长出。', hint: '白棋只剩右边的空点。', success: '白棋长出后整串仍只剩一口气；棋盘外不能提供气。' },
    { label: '边上占住最后一气', shape: 'edge', kind: 'place', focusMove: true, moves: [[2, 0], [2, -1], [1, 1], [0, 0], [0, -1], [0, 1]], targets: [[0, 2]], prompt: '轮到黑方，请占住上方白棋串最后一口气并提子。', hint: '沿棋盘上边找白棋右侧唯一的气。', success: '黑棋提掉上方三颗白棋；下方的白棋不属于这一串。' },
    { label: '共同气：黑先', shape: 'race', kind: 'place', allGroups: true, focusMove: true, targets: [[0, 1]], prompt: '轮到黑方，请占住圈出的黑白两串共同的最后一口气。', hint: '找两串棋都紧挨着的唯一空点。', success: '黑棋先占共同气，提掉右上方一颗白棋。' },
    { label: '共同气：白先', shape: 'race', kind: 'place', turn: WHITE, allGroups: true, focusMove: true, targets: [[0, 1]], prompt: '同样的局面，轮到白方。请占住两串棋共同的最后一口气。', hint: '先后手改变了，但共同气的位置不变。', success: '白棋先占共同气，提掉圈出的两颗黑棋。' }
  ],
  quizzes: [
    { label: '三气变几气', shape: 'three', moves: [[-1, 0]], liberties: true, question: '本例黑棋占住一口气后，白棋还剩几口气？',
      answers: ['两口，尚未被打吃', '一口，已经被提走'], correct: 0,
      explanation: '白棋从三口气变为两口气，还没有被打吃或提子。' },
    { label: '打吃后', shape: 'two', moves: [[1, 0]], liberties: true, question: '本例白棋只剩一口气，黑棋已经提子了吗？',
      answers: ['已经提走', '没有，白棋还在棋盘上'], correct: 1,
      explanation: '白棋还有一口气，只有失去最后一口气时才会被提走。' },
    { label: '边上长出', shape: 'edge', moves: [[2, 0], [2, -1], [1, 1], [0, 0], [0, -1], [0, 1]], liberties: true, question: '本例白棋沿边线长出后，整串还剩几口气？',
      answers: ['一口，棋盘外没有气', '四口，棋盘外也有气'], correct: 0,
      explanation: '白棋虽然长出，整串仍只有右侧一口气；黑棋可以继续提子。' },
    { label: '共同气和次序', shape: 'race', allGroups: true, liberties: true, question: '本例两串棋只剩共同的一口气，先后手会影响结果吗？',
      answers: ['不会，双方先走都一样', '会，先占住共同气的一方可以提子'], correct: 1,
      explanation: '本例黑先提一颗白棋；白先提两颗黑棋。' },
    { label: '白方先占', shape: 'race', allGroups: true, liberties: true, question: '本例轮到白方，白棋占住共同气会提掉什么？',
      answers: ['圈出的两颗黑棋', '所有黑棋'], correct: 0,
      explanation: '失去最后一口气的是圈出的两颗黑棋，其他黑棋仍有气。' },
    { label: '长出以后', shape: 'two', moves: [[1, 0], [0, -1]], liberties: true, question: '本例白棋长出后气增加了，是否已经保证安全？',
      answers: ['是，以后不用再看', '不一定，还要继续观察双方应对'], correct: 1,
      explanation: '长出暂时增加了气，后续还要看双方如何落子。' }
  ]
};

const attackCourse = {
  shapes: {
    chase: atariCenter,
    support: { stones: [[-1, 0], [0, 1]], white: [[0, 0], [0, -2]], seed: [0, 0] },
    separate: { stones: [[-1, 0]], white: [[0, 0], [0, -2]], seed: [0, 0] },
    race: squeezeRace
  },
  demos: [
    { label: '先看目标与气', steps: [
      { shape: 'chase', liberties: true, text: '先观察圈出的白棋：它有两口气，周围有黑棋，还要看它能否向外逃跑或连接。气少是需要留意的信号，不等于已经死了。' },
      { shape: 'chase', moves: [[1, 0]], focusMove: true, liberties: true, text: '黑棋占住下方一口气，白棋只剩左边一口气，受到打吃；白棋还在棋盘上。' },
      { shape: 'chase', moves: [[1, 0], [0, -1]], focusMove: true, liberties: true, text: '白棋沿最后一口气向左长，暂时增加了气。攻击时要先想对方的应对。' },
      { shape: 'chase', moves: [[1, 0], [0, -1], [0, -2]], focusMove: true, liberties: true, text: '黑棋继续占住左边的气，限制这条方向；白棋还有其他气和可能的应对，不能直接断定会被吃。' }
    ] },
    { label: '留意对方连接', steps: [
      { shape: 'support', liberties: true, text: '中间白棋有两口气，左边还有一颗白棋。攻击前，也要找一找它们之间的连接点。' },
      { shape: 'support', moves: [[1, 0]], focusMove: true, liberties: true, text: '黑棋从下方打吃中间白棋。白棋还可以利用左边的空点。' },
      { shape: 'support', moves: [[1, 0], [0, -1]], focusMove: true, liberties: true, text: '白棋在左边连接，两颗原来的白棋连成一串并获得更多气。打吃不一定能吃到棋。' }
    ] },
    { label: '限制连接，再观察', steps: [
      { shape: 'separate', liberties: true, text: '两颗白棋还没有直接相连，中间有一个连接点。中间白棋有三口气。' },
      { shape: 'separate', moves: [[0, -1]], focusMove: true, liberties: true, text: '黑棋占住连接点，使两颗白棋不能从这里直接连接；中间白棋还有两口气。' },
      { shape: 'separate', moves: [[0, -1], [1, 0]], focusMove: true, liberties: true, text: '白棋向下长出，暂时增加气。限制一个连接点不保证切断所有路线，也不保证提子。' }
    ] },
    { label: '攻击前先看自己', steps: [
      { shape: 'race', allGroups: true, liberties: true, text: '圈出的黑棋串和右上白棋都只剩同一口气。轮到黑方，攻击前先看自己的棋是否也有危险。' },
      { shape: 'race', moves: [[0, 1]], allGroups: true, focusMove: true, liberties: true, text: '黑棋先占共同气，提掉右上方一颗白棋，圈出的黑棋也获得气。若换白方先占，圈出的两颗黑棋会被提掉。' }
    ] }
  ],
  practices: [
    { label: '发现打吃', shape: 'chase', kind: 'atari', prompt: '黑方行棋。任选一口气，使圈出的白棋只剩一口气。', hint: '白棋有左边和下方两口气。' },
    { label: '白棋向外逃', shape: 'chase', kind: 'escape', moves: [[1, 0]], prompt: '黑棋打吃后，轮到白方。沿最后一口气长出，暂时增加气。', hint: '找圈出白棋左边唯一的气。' },
    { label: '连接支援', shape: 'support', kind: 'place', moves: [[1, 0]], targets: [[0, -1]], focusMove: true, prompt: '轮到白方。连接左边的白棋，帮助圈出的白棋。', hint: '两颗白棋之间有一个空点。', success: '三颗白棋连成一串，气增加了；还要继续观察后续。' },
    { label: '占住连接点', shape: 'separate', kind: 'place', targets: [[0, -1]], focusMove: true, prompt: '黑方行棋。占住两颗白棋之间的直接连接点。', hint: '找两颗白棋中间的空点。', success: '黑棋占住了这里，但白棋仍可能从其他方向行动。' },
    { label: '继续限制', shape: 'chase', kind: 'place', moves: [[1, 0], [0, -1]], targets: [[0, -2]], focusMove: true, prompt: '白棋向左长出后，黑方占住白棋左侧紧邻的气，继续限制这一方向。', hint: '找白棋串最左边紧邻的空点。', success: '黑棋限制了左侧；白棋仍有其他气，需要继续计算。' },
    { label: '兼顾自己', shape: 'race', kind: 'place', allGroups: true, targets: [[0, 1]], focusMove: true, prompt: '黑方行棋。占住两串棋共同的最后一口气，提掉右上白棋。', hint: '找圈出的黑白两串共同的唯一一口气。', success: '黑棋提掉一颗白棋，也解除了圈出黑棋串的眼前危险。' }
  ],
  quizzes: [
    { label: '辨认弱棋', shape: 'chase', liberties: true, question: '本例圈出的白棋只有两口气，可以直接说它死了吗？', answers: ['不能，还要看逃跑、连接和双方应对', '可以，气少就一定死了'], correct: 0, explanation: '气少值得注意，但死活要看具体局面和后续。' },
    { label: '打吃以后', shape: 'chase', moves: [[1, 0]], liberties: true, question: '黑棋打吃后，白棋已经被提走了吗？', answers: ['已经被提走', '没有，还剩一口气'], correct: 1, explanation: '本例白棋还在棋盘上，并可以尝试长出。' },
    { label: '对方连接', shape: 'support', moves: [[1, 0], [0, -1]], liberties: true, question: '本例白棋连接后发生了什么？', answers: ['三颗白棋连成一串，气增加了', '白棋立刻全部被提'], correct: 0, explanation: '连接支援棋是受攻击时可能的应对，不表示以后绝对安全。' },
    { label: '限制连接', shape: 'separate', moves: [[0, -1]], liberties: true, question: '黑棋占住两颗白棋之间的连接点，是否保证吃掉白棋？', answers: ['保证，白棋不能再行动', '不保证，白棋还可尝试其他应对'], correct: 1, explanation: '本例白棋还有气，也可以尝试向外长。' },
    { label: '关注自身', shape: 'race', allGroups: true, liberties: true, question: '本例黑方行棋时，攻击前为什么还要看自己的棋？', answers: ['圈出的黑棋也只剩一口气', '黑棋永远不会被提'], correct: 0, explanation: '双方都可能有弱棋，必须同时看自己的气和对手的威胁。' },
    { label: '攻击目标', shape: 'chase', question: '攻击弱棋时，应该如何判断结果？', answers: ['看到弱棋就一定能全部吃掉', '观察逃跑、连接和双方后续，再评估得失'], correct: 1, explanation: '攻击也可能限制对手或带来发展，能否提子要具体计算。' }
  ]
};

const escapeCourse = {
  shapes: {
    open: atariCenter,
    support: attackCourse.shapes.support,
    edge: haneCourse.shapes.edgeWhite,
    counter: { ...squeezeRace, seed: [-1, 1] }
  },
  demos: [
    { label: '沿最后一气长出', steps: [
      { shape: 'open', moves: [[1, 0]], liberties: true, text: '圈出的白棋被打吃，只剩左边一口气。轮到白方，先找出最后一口气。' },
      { shape: 'open', moves: [[1, 0], [0, -1]], focusMove: true, liberties: true, text: '白棋沿最后一口气向左长出，两颗白棋连成一串，气从一口增加到三口，暂时摆脱打吃。' },
      { shape: 'open', moves: [[1, 0], [0, -1], [0, -2]], focusMove: true, liberties: true, text: '黑棋可以继续从左侧紧气，白棋还剩两口气。长出后也要继续观察对手。' }
    ] },
    { label: '长出连接同伴', steps: [
      { shape: 'support', moves: [[1, 0]], liberties: true, text: '圈出的白棋只剩左边一口气，左侧还有一颗白棋。看看长出时能否连上同伴。' },
      { shape: 'support', moves: [[1, 0], [0, -1]], focusMove: true, liberties: true, text: '白棋在中间长出，同时连上左边的白棋；三颗白棋成为一串，共有五口气。连接后仍要看后续。' }
    ] },
    { label: '边线长出仍被追', steps: [
      { shape: 'edge', moves: [[2, 0], [2, -1], [1, 1]], liberties: true, text: '上方圈出的白棋只剩边线上一口气。白方先沿这口气长到边线。' },
      { shape: 'edge', moves: [[2, 0], [2, -1], [1, 1], [0, 0]], focusMove: true, liberties: true, text: '白棋长到边线，暂时有左右两口气。棋盘外没有气，还要看黑棋怎样追。' },
      { shape: 'edge', moves: [[2, 0], [2, -1], [1, 1], [0, 0], [0, -1]], focusMove: true, liberties: true, text: '黑棋从左边再次打吃，白棋只剩右边一口气。' },
      { shape: 'edge', moves: [[2, 0], [2, -1], [1, 1], [0, 0], [0, -1], [0, 1]], focusMove: true, liberties: true, text: '白棋沿边线继续长，整串仍只剩一口气。长出并不总能增加气。' },
      { shape: 'edge', moves: [[2, 0], [2, -1], [1, 1], [0, 0], [0, -1], [0, 1], [0, 2]], focusMove: true, text: '黑棋占住最后一口气，提掉上方三颗白棋。下面的白棋不是同一串，仍在棋盘上。' }
    ] },
    { label: '提子获得新气', steps: [
      { shape: 'counter', turn: WHITE, allGroups: true, liberties: true, text: '右上方圈出的白棋和中间圈出的黑棋串都只剩同一口气。白方行棋，可以先看能否提子。' },
      { shape: 'counter', turn: WHITE, moves: [[0, 1]], allGroups: true, focusMove: true, liberties: true, text: '白棋占住共同气，提掉圈出的两颗黑棋；白棋串也因此获得新的气。提子也是解除打吃的一种办法。' }
    ] }
  ],
  practices: [
    { label: '找到最后一气', shape: 'open', kind: 'escape', moves: [[1, 0]], prompt: '轮到白方，请沿最后一口气长出，暂时增加气。', hint: '圈出的白棋只剩左边一口气。' },
    { label: '长出并连接', shape: 'support', kind: 'place', moves: [[1, 0]], targets: [[0, -1]], focusMove: true, prompt: '轮到白方，请长出并连接左边的白棋。', hint: '找两颗白棋中间的空点。', success: '三颗白棋连成一串，暂时有五口气。' },
    { label: '向边线长出', shape: 'edge', kind: 'escape', moves: [[2, 0], [2, -1], [1, 1]], prompt: '轮到白方，请沿圈出白棋最后一口气长到边线。', hint: '最后一口气在棋盘最上边。' },
    { label: '观察边线追击', shape: 'edge', kind: 'place', moves: [[2, 0], [2, -1], [1, 1], [0, 0], [0, -1]], targets: [[0, 1]], focusMove: true, prompt: '轮到白方。沿最后一口气向右长，看看整串还剩几口气。', hint: '找上方白棋串右边唯一的气。', success: '白棋长出后仍只剩一口气，黑棋可以继续提子。' },
    { label: '占最后一气提子', shape: 'edge', kind: 'place', moves: [[2, 0], [2, -1], [1, 1], [0, 0], [0, -1], [0, 1]], targets: [[0, 2]], focusMove: true, prompt: '轮到黑方，请占住上方白棋串最后一口气。', hint: '找上边白棋串右侧的唯一空点。', success: '上方三颗白棋被提；下面的白棋仍在。' },
    { label: '提子解除打吃', shape: 'counter', kind: 'place', turn: WHITE, allGroups: true, targets: [[0, 1]], focusMove: true, prompt: '轮到白方。占住共同气，提掉圈出的黑棋串。', hint: '找黑白两串棋共同的最后一口气。', success: '白棋提掉两颗黑棋，右上白棋串获得新气。' }
  ],
  quizzes: [
    { label: '寻找逃路', shape: 'open', moves: [[1, 0]], liberties: true, question: '本例白棋被打吃，沿哪里长出可以暂时增加气？', answers: ['沿最后一口气长出', '在远处随便下一手'], correct: 0, explanation: '本例沿最后一口气长出，两子相连，气增加到三口。' },
    { label: '长出后的安全', shape: 'open', moves: [[1, 0], [0, -1]], liberties: true, question: '白棋长出后暂时有三口气，是否一定安全？', answers: ['一定安全，不用再看', '不一定，还要观察对方追击'], correct: 1, explanation: '本例黑棋还能继续紧气；具体结果需要继续计算。' },
    { label: '连接同伴', shape: 'support', moves: [[1, 0], [0, -1]], liberties: true, question: '本例长出并连接后，白棋形成几子棋串？', answers: ['三子，整串共同数气', '三串棋分别数气'], correct: 0, explanation: '上下左右相连的三颗白棋是一串，共有五口气。' },
    { label: '边线的气', shape: 'edge', moves: [[2, 0], [2, -1], [1, 1], [0, 0], [0, -1], [0, 1]], liberties: true, question: '本例白棋沿边线长出后还剩几口气？', answers: ['棋盘外也有气，所以有很多气', '只剩一口，棋盘外没有气'], correct: 1, explanation: '这串白棋虽然长出，仍被打吃，黑棋可以继续提子。' },
    { label: '提子救棋', shape: 'counter', turn: WHITE, allGroups: true, liberties: true, question: '本例白方占住共同气，能提掉什么？', answers: ['圈出的两颗黑棋', '所有黑棋'], correct: 0, explanation: '仅圈出的黑棋串失去最后一口气；白棋串获得新气。' },
    { label: '逃跑的选择', shape: 'support', moves: [[1, 0]], question: '棋被攻击时，是否只有一直向外长这一种选择？', answers: ['是，永远不能考虑其他办法', '不是，还可观察连接、提子等办法'], correct: 1, explanation: '应结合具体局面检查长出、连接、提子及对手的后续。' }
  ]
};

const connectDefenseCourse = {
  shapes: {
    support: { ...attackCourse.shapes.support, seeds: [[0, 0], [0, -2]] },
    jump: cutJump,
    diagonal: cutDiagonal,
    edge: {
      origin: 'edge', stones: [[1, -1], [1, 0], [1, 1], [0, 2]],
      white: [[0, -1], [0, 1]], seed: [0, -1], seeds: [[0, -1], [0, 1]]
    }
  },
  demos: [
    { label: '接上同伴救急', steps: [
      { shape: 'support', moves: [[1, 0]], allGroups: true, liberties: true, text: '右边圈出的白棋被打吃，只剩中间一口气。左边还有一颗白棋，但两颗棋现在不是同一串。' },
      { shape: 'support', moves: [[1, 0], [0, -1]], allGroups: true, focusMove: true, liberties: true, text: '白棋占住中间点，把两颗棋接成一串。三颗白棋共同有五口气，暂时摆脱打吃。' },
      { shape: 'support', moves: [[1, 0], [0, -1], [-1, -1]], allGroups: true, focusMove: true, liberties: true, text: '黑棋可以继续紧气，现在白棋串有四口气。接上以后仍要看对方的后续。' }
    ] },
    { label: '先接保护连接点', steps: [
      { shape: 'jump', allGroups: true, text: '两颗黑棋隔着一个空点，尚未直接连成一串。轮到黑方，可以先保护中间的连接点。' },
      { shape: 'jump', allGroups: true, moves: [[0, 0]], focusMove: true, liberties: true, text: '黑棋在中间接上，三颗棋上下左右相连，属于同一串，白棋不能再占这个点。' }
    ] },
    { label: '对方先占连接点', steps: [
      { shape: 'jump', turn: WHITE, allGroups: true, text: '同样是两颗隔一格的黑棋，这次轮到白方先走。看看先后手有什么不同。' },
      { shape: 'jump', turn: WHITE, moves: [[0, 0]], allGroups: true, focusMove: true, text: '白棋先占中间，黑棋不能从这个点直接接上。它们还可能从其他路线连接，要继续看双方应对。' }
    ] },
    { label: '斜棋从另一点接', steps: [
      { shape: 'diagonal', turn: WHITE, allGroups: true, text: '两颗黑棋斜着相邻，并不是同一串。本例有两个直接连接点，轮到白方。' },
      { shape: 'diagonal', turn: WHITE, moves: [[0, 1]], allGroups: true, focusMove: true, text: '白棋占住右上方连接点；另一个连接点仍空着，需要检查黑棋能否在那里落子。' },
      { shape: 'diagonal', turn: WHITE, moves: [[0, 1], [1, 0]], allGroups: true, focusMove: true, liberties: true, text: '本例黑棋从另一个点接上，三颗黑棋连成一串。其他局面还要检查双方的气和断点。' }
    ] },
    { label: '接上也可能气紧', steps: [
      { shape: 'edge', turn: WHITE, allGroups: true, liberties: true, text: '边上的两颗白棋隔着一个空点，右边白棋只剩中间一口气。轮到白方，先看看接上的结果。' },
      { shape: 'edge', turn: WHITE, moves: [[0, 0]], allGroups: true, focusMove: true, liberties: true, text: '白棋接成三子一串，但整串只剩左边一口气，仍被打吃。连接不一定让棋安全。' },
      { shape: 'edge', turn: WHITE, moves: [[0, 0], [0, -2]], allGroups: true, focusMove: true, text: '黑棋占住最后一口气，提掉这三颗白棋。所以连接前后都要数整串的气。' }
    ] }
  ],
  practices: [
    { label: '连接救急', shape: 'support', kind: 'place', moves: [[1, 0]], allGroups: true, targets: [[0, -1]], prompt: '轮到白方，请连接两颗圈出的白棋，帮助右边被打吃的棋。', hint: '找两颗白棋中间的空点。', success: '三颗白棋连成一串，暂时有五口气。' },
    { label: '先接两子', shape: 'jump', kind: 'place', allGroups: true, targets: [[0, 0]], prompt: '轮到黑方，请把两颗圈出的黑棋直接接成一串。', hint: '找两颗黑棋中间的空点。', success: '三颗黑棋成为同一串。' },
    { label: '对方先占', shape: 'jump', kind: 'place', turn: WHITE, allGroups: true, targets: [[0, 0]], prompt: '换白方先走，请占住两颗黑棋中间的直接连接点。', hint: '还是两颗黑棋中间的空点。', success: '黑棋不能从这里直接接上，但还可能有其他路线。' },
    { label: '斜棋直接接', shape: 'diagonal', kind: 'place', allGroups: true, targets: [[0, 1], [1, 0]], prompt: '轮到黑方，请任选一个连接点，把斜着的两颗黑棋直接接成一串。', hint: '这两颗斜棋之间有两个可用的空点。', success: '三颗黑棋直接连成一串，本例另一个点也可以。' },
    { label: '另一边接回', shape: 'diagonal', kind: 'place', turn: WHITE, moves: [[0, 1]], allGroups: true, targets: [[1, 0]], prompt: '白棋占住一个连接点后，轮到黑方，请从另一个点接上。', hint: '找还空着的另一个直接连接点。', success: '本例黑棋从另一点接成一串。' },
    { label: '接后数气', shape: 'edge', kind: 'place', turn: WHITE, allGroups: true, targets: [[0, 0]], prompt: '轮到白方，请接上两颗白棋，再观察整串还有几口气。', hint: '找两颗白棋之间的空点。', success: '虽然接成一串，但整串仍只剩一口气。' },
    { label: '提掉气紧棋串', shape: 'edge', kind: 'place', turn: WHITE, moves: [[0, 0]], allGroups: true, targets: [[0, -2]], prompt: '轮到黑方，请占住这串白棋最后一口气。', hint: '看边线上白棋串左侧唯一的气。', success: '黑棋提掉了三颗白棋；连接后也要检查气。' }
  ],
  quizzes: [
    { label: '救急连接', shape: 'support', moves: [[1, 0]], allGroups: true, liberties: true, question: '本例白棋在中间接上同伴后，气会怎样？', answers: ['三颗白棋成为一串，共有五口气', '立刻失去全部气'], correct: 0, explanation: '本例连接同伴后整串共有五口气，但以后仍要观察。' },
    { label: '隔空相连吗', shape: 'jump', allGroups: true, question: '两颗黑棋隔着一个空点，现在已经是同一串吗？', answers: ['是，隔空也算直接相连', '不是，须上下左右相连才算一串'], correct: 1, explanation: '隔着空点仍是两串；黑棋可以考虑在中间接上。' },
    { label: '谁先占点', shape: 'jump', allGroups: true, question: '本例白棋先占中间点，对黑棋直接连接有什么影响？', answers: ['黑棋不能从这个点直接接上', '黑棋仍可在白棋上落子'], correct: 0, explanation: '已被白棋占住的点不能再落黑棋，其他连接路线还要具体看。' },
    { label: '斜棋的连接', shape: 'diagonal', allGroups: true, question: '两颗黑棋斜着相邻时，已经直接连成一串了吗？', answers: ['已经直接相连', '没有，本例可从两个空点之一接上'], correct: 1, explanation: '斜邻不是直接相连；本例有两个直接连接点。' },
    { label: '接后数气', shape: 'edge', turn: WHITE, moves: [[0, 0]], allGroups: true, liberties: true, question: '本例三颗白棋接上后还剩几口气？', answers: ['一口，仍被打吃', '三口，接上就一定安全'], correct: 0, explanation: '本例白棋整串只剩左侧一口气，黑棋可以提子。' },
    { label: '连接后安全', shape: 'support', moves: [[1, 0], [0, -1]], allGroups: true, question: '本例白棋连接后是否可以不再观察？', answers: ['可以，连接保证永远安全', '不能，还要看整串气数与对方后续'], correct: 1, explanation: '本例连接后暂时增加气，对方仍可以继续紧气。' }
  ]
};

const sealCourse = {
  shapes: {
    edge: haneCourse.shapes.edgeWhite,
    support: { ...haneCourse.shapes.edgeWhite, stones: [[1, -1], [0, -1]], white: [[1, 0], [0, 1]], seeds: [[1, 0], [0, 1]] }
  },
  demos: [
    { label: '挡住向内的方向', steps: [
      { shape: 'edge', liberties: true, text: '上边的白棋有三口气。轮到黑方，看看白棋向棋盘内侧、上方和右侧的相邻空点。' },
      { shape: 'edge', moves: [[2, 0]], focusMove: true, liberties: true, text: '黑棋占住白棋内侧的相邻点，白棋还剩上方和右侧两口气，并没有被打吃。新黑子和左方黑棋斜着相邻，还要留意它们之间的断点。' },
      { shape: 'edge', moves: [[2, 0], [1, 1]], focusMove: true, liberties: true, text: '本例白棋向右长，连成两子一串，气增加到四口。挡住一个方向，不等于白棋不能行动。' },
      { shape: 'edge', moves: [[2, 0], [1, 1], [2, 1]], focusMove: true, liberties: true, text: '黑棋继续占住白棋串内侧的一口气，白棋还剩三口气，也仍能从其他方向行动。' },
      { shape: 'edge', moves: [[2, 0], [1, 1], [2, 1], [1, 2]], focusMove: true, liberties: true, text: '白棋继续向右长，整串暂时有五口气。这只是一个局部变化，不能因为挡住内侧就断定白棋会被吃。' }
    ] },
    { label: '换方向挡住右侧', steps: [
      { shape: 'edge', liberties: true, text: '回到同样的起点，黑方也可以先占白棋右侧。比较不同方向带来的变化。' },
      { shape: 'edge', moves: [[1, 1]], focusMove: true, liberties: true, text: '黑棋占住右侧，白棋还剩上方和内侧两口气。这个方向和刚才不同，白棋还没有被打吃。' },
      { shape: 'edge', moves: [[1, 1], [2, 0]], focusMove: true, liberties: true, text: '这条变化中，白棋向棋盘内侧长出，暂时有四口气。方向选择要结合周围棋子，不能只看一手。' }
    ] },
    { label: '边线上连续追击', steps: [
      { shape: 'edge', moves: [[2, 0], [2, -1], [1, 1]], liberties: true, text: '看另一条边上变化：圈出的白棋被打吃，只剩边线上一口气。下方的白棋不属于这一串。' },
      { shape: 'edge', moves: [[2, 0], [2, -1], [1, 1], [0, 0]], focusMove: true, liberties: true, text: '白棋长到边线，暂时有左右两口气。' },
      { shape: 'edge', moves: [[2, 0], [2, -1], [1, 1], [0, 0], [0, -1]], focusMove: true, liberties: true, text: '黑棋从左边占住一口气，再次打吃上方白棋串。' },
      { shape: 'edge', moves: [[2, 0], [2, -1], [1, 1], [0, 0], [0, -1], [0, 1]], focusMove: true, liberties: true, text: '白棋沿边线向右长出，整串仍只有一口气，因为棋盘外没有气。' },
      { shape: 'edge', moves: [[2, 0], [2, -1], [1, 1], [0, 0], [0, -1], [0, 1], [0, 2]], focusMove: true, text: '黑棋占住最后一口气，提掉上方三颗白棋。下方白棋不是同一串，仍在棋盘上。' }
    ] },
    { label: '留意白棋连接', steps: [
      { shape: 'support', allGroups: true, liberties: true, text: '中间白棋靠近上边，右上方还有一颗白棋。两颗圈出的棋现在是不同的棋串。' },
      { shape: 'support', moves: [[2, 0]], allGroups: true, focusMove: true, liberties: true, text: '黑棋挡住中间白棋内侧的相邻点，但还要看它能否连接右上方同伴。' },
      { shape: 'support', moves: [[2, 0], [0, 0]], allGroups: true, focusMove: true, liberties: true, text: '白棋在上方连接，两颗原来的白棋连成一串，暂时有两口气。' },
      { shape: 'support', moves: [[2, 0], [0, 0], [1, 1]], allGroups: true, focusMove: true, liberties: true, text: '黑棋占住一口气，打吃这串白棋。白棋还在棋盘上，看看它如何应对。' },
      { shape: 'support', moves: [[2, 0], [0, 0], [1, 1], [0, 2]], allGroups: true, focusMove: true, liberties: true, text: '白棋沿最后一口气向右连接，暂时增加到两口气。堵住一个方向并不保证围住对方。' }
    ] }
  ],
  practices: [
    { label: '挡住内侧', shape: 'edge', kind: 'place', targets: [[2, 0]], focusMove: true, prompt: '轮到黑方，请占住圈出白棋内侧紧邻的空点。', hint: '白棋靠近上边，内侧是它下方相邻的空点。', success: '黑棋挡住内侧相邻点；白棋还有两口气，也要留意两颗黑棋之间的断点。' },
    { label: '白棋向右长', shape: 'edge', kind: 'place', moves: [[2, 0]], targets: [[1, 1]], focusMove: true, prompt: '轮到白方，请从圈出白棋右侧紧邻的空点长出。', hint: '找白棋右边相邻的空点。', success: '白棋向右长，整串暂时有四口气。' },
    { label: '挡住右侧', shape: 'edge', kind: 'place', targets: [[1, 1]], focusMove: true, prompt: '回到起点，轮到黑方，请占住白棋右侧紧邻的空点。', hint: '找圈出白棋右边相邻的空点。', success: '黑棋挡住右侧；白棋还有上方和内侧两口气。' },
    { label: '白棋向内长', shape: 'edge', kind: 'place', moves: [[1, 1]], targets: [[2, 0]], focusMove: true, prompt: '轮到白方，请从圈出白棋内侧紧邻的空点长出。', hint: '找白棋下方、朝棋盘内侧的空点。', success: '白棋向内侧长，整串暂时有四口气。' },
    { label: '边线再次打吃', shape: 'edge', kind: 'place', moves: [[2, 0], [2, -1], [1, 1], [0, 0]], targets: [[0, -1], [0, 1]], focusMove: true, prompt: '轮到黑方，请从边线上任选一侧，打吃圈出的白棋串。', hint: '上方白棋串还有左右两口气。', success: '黑棋再次打吃，白棋还在棋盘上。' },
    { label: '边线最后一气', shape: 'edge', kind: 'place', moves: [[2, 0], [2, -1], [1, 1], [0, 0], [0, -1], [0, 1]], targets: [[0, 2]], focusMove: true, prompt: '轮到黑方，请占住上方白棋串最后一口气。', hint: '找上方白棋串右侧唯一的气。', success: '黑棋提掉上方三颗白棋，下方白棋仍在。' },
    { label: '白棋连接同伴', shape: 'support', kind: 'place', moves: [[2, 0]], allGroups: true, targets: [[0, 0]], focusMove: true, prompt: '轮到白方，请在上边连接两颗圈出的白棋。', hint: '找两颗斜着的白棋之间、位于上边的空点。', success: '三颗白棋连成一串，暂时有两口气；仍要观察黑棋应对。' }
  ],
  quizzes: [
    { label: '挡住内侧', shape: 'edge', moves: [[2, 0]], liberties: true, question: '本例黑棋挡住内侧后，白棋还剩哪些相邻的气？', answers: ['上方和右侧', '没有气，已经被提'], correct: 0, explanation: '本例白棋还有两口气，并没有被提走。' },
    { label: '换个方向', shape: 'edge', moves: [[1, 1]], liberties: true, question: '本例黑棋挡住右侧后，白棋还能向内侧长吗？', answers: ['不能，所有方向都被堵住', '能，内侧相邻点仍为空'], correct: 1, explanation: '本例白棋可以向内侧长出，实际选择还需看全局。' },
    { label: '白棋长出', shape: 'edge', moves: [[2, 0], [1, 1]], liberties: true, question: '本例白棋向右长出后整串有几口气？', answers: ['四口气', '一口气'], correct: 0, explanation: '两颗白棋连成一串，共有四口气；还要看对方后续。' },
    { label: '挡住就吃掉吗', shape: 'edge', moves: [[2, 0]], question: '挡住一个相邻方向，能否立即断定白棋死了？', answers: ['能，必然被提', '不能，还要看其他出路和双方应对'], correct: 1, explanation: '本例白棋还有其他气和可能的应对。' },
    { label: '边线的追击', shape: 'edge', moves: [[2, 0], [2, -1], [1, 1], [0, 0], [0, -1], [0, 1]], liberties: true, question: '本例白棋沿边线向右长后，整串还剩几口气？', answers: ['一口，仍被打吃', '棋盘外还有气，所以有很多口'], correct: 0, explanation: '棋盘外没有气；本例黑棋可以继续提掉上方白棋串。' },
    { label: '寻找连接', shape: 'support', moves: [[2, 0]], allGroups: true, question: '本例黑棋挡住内侧后，白棋还有什么局部应对？', answers: ['只能停一手', '可以尝试在上边连接同伴'], correct: 1, explanation: '本例白棋能在上边把两颗白棋接成一串，仍需看后续。' }
  ]
};

const sacrificeTrade = {
  stones: [[-3, 2], [-2, 1], [-2, 3], [-1, 3], [0, 2], [0, 0]],
  white: [[-2, 2], [-1, 2], [-1, 0], [0, 1], [1, 0]],
  seed: [0, 0], seeds: [[0, 0], [-2, 2]]
};
const sacrificeCourse = {
  shapes: {
    trade: sacrificeTrade,
    corner: snapCorner,
    throwIn: { ...snapCorner, seed: [0, 0] }
  },
  demos: [
    { label: '弃一子提两子', steps: [
      { shape: 'trade', allGroups: true, liberties: true, text: '中间圈出的黑棋只剩左边一口气；右上圈出的两颗白棋也只剩一口气。轮到黑方，比较救子与提子的选择。' },
      { shape: 'trade', moves: [[-1, 1]], allGroups: true, focusMove: true, liberties: true, text: '黑棋先占右上白棋串的最后一口气，提掉两颗白棋。中间那颗黑棋仍只剩一口气，白方可以提它。' },
      { shape: 'trade', moves: [[-1, 1], [0, -1]], allGroups: true, focusMove: true, text: '白棋占住中间黑棋的最后一口气，提掉一颗黑棋。这条变化中，黑方提两子、白方提一子；实际得失还要结合全盘。' }
    ] },
    { label: '先救子作比较', steps: [
      { shape: 'trade', allGroups: true, liberties: true, text: '回到同一个局面。现在看看黑方如果先沿最后一口气救中间黑子，会发生什么。' },
      { shape: 'trade', moves: [[0, -1]], allGroups: true, focusMove: true, liberties: true, text: '黑棋向左长出，中间两颗黑棋连成一串并增加气；右上两颗白棋仍在棋盘上。' },
      { shape: 'trade', moves: [[0, -1], [-1, 1]], allGroups: true, focusMove: true, liberties: true, text: '白棋在右上白棋串最后一口气长出，并连接附近白棋，原来两颗白棋没有被提。本例用来比较次序，不代表所有局面都该弃子。' }
    ] },
    { label: '扑入后的反提', steps: [
      { shape: 'corner', liberties: true, text: '再看已经学过的角上倒扑：两颗白棋相连，只有两口气。黑方可以利用弃子的次序。' },
      { shape: 'throwIn', moves: [[0, 0]], focusMove: true, liberties: true, text: '黑棋扑入角上，只剩一口气；白棋串也只剩同一个空点作气。黑棋还没有被提。' },
      { shape: 'corner', moves: [[0, 0], [0, 1]], focusMove: true, liberties: true, text: '在这条变化中，白棋提掉一颗黑子，白棋变成三子一串，却只剩角上一口气。' },
      { shape: 'corner', moves: [[0, 0], [0, 1], [0, 0]], focusMove: true, text: '黑棋立即回到角上，反提三颗白棋。本例先失去一子，再提三子；倒扑不等于劫。' }
    ] },
    { label: '对方也可不提', steps: [
      { shape: 'throwIn', moves: [[0, 0]], focusMove: true, liberties: true, text: '回到黑棋角上扑入后。白棋不一定会选择提子，看看另一条具体变化。' },
      { shape: 'throwIn', moves: [[0, 0], [0, 3]], focusMove: true, liberties: true, text: '假设白棋在角外落一手，没有提黑子；白棋也可能有其他应对。' },
      { shape: 'corner', moves: [[0, 0], [0, 3], [0, 1]], focusMove: true, text: '黑棋占住共同气，提掉原来的两颗白棋，角上的黑子还在。这条变化没有发生先弃一子再反提。' }
    ] }
  ],
  practices: [
    { label: '先提两子', shape: 'trade', kind: 'place', allGroups: true, targets: [[-1, 1]], focusMove: true, prompt: '轮到黑方，暂时不救中间黑子，请提掉右上圈出的两颗白棋。', hint: '找右上白棋串唯一的一口气。', success: '黑棋提掉两颗白棋；中间黑子仍被打吃。' },
    { label: '白方提回一子', shape: 'trade', kind: 'place', moves: [[-1, 1]], targets: [[0, -1]], focusMove: true, prompt: '轮到白方，请占住圈出黑子最后一口气并提子。', hint: '找中间黑棋左侧唯一的气。', success: '白棋提掉一颗黑棋；此前黑棋提了两颗白棋。' },
    { label: '先救中间黑子', shape: 'trade', kind: 'place', allGroups: true, targets: [[0, -1]], focusMove: true, prompt: '回到起点，轮到黑方，请沿中间黑子的最后一口气长出。', hint: '找中间黑子左边的气。', success: '黑棋长出暂时增加气，但右上白棋仍在。' },
    { label: '白棋连接脱险', shape: 'trade', kind: 'place', moves: [[0, -1]], allGroups: true, targets: [[-1, 1]], focusMove: true, prompt: '黑棋先救子后，轮到白方。请沿右上白棋串的最后一口气连接。', hint: '找右上两颗白棋唯一的气。', success: '白棋连接附近同伴，右上两颗白棋没有被提。' },
    { label: '角上先扑', shape: 'corner', kind: 'place', targets: [[0, 0]], focusMove: true, prompt: '轮到黑方，请在角上扑入，准备观察弃子变化。', hint: '角上有一个与白棋相邻的空点。', success: '黑棋扑入，只剩一口气。' },
    { label: '白棋提扑子', shape: 'throwIn', kind: 'place', moves: [[0, 0]], targets: [[0, 1]], focusMove: true, prompt: '轮到白方，请占住角上黑棋最后一口气。', hint: '找圈出黑子唯一的气。', success: '白棋提掉一颗黑棋，但自己的棋串也只剩一口气。' },
    { label: '角上反提', shape: 'corner', kind: 'place', moves: [[0, 0], [0, 1]], targets: [[0, 0]], focusMove: true, prompt: '轮到黑方，请回到角上反提白棋串。', hint: '找刚才被提走的黑子原来的位置。', success: '黑棋反提三颗白棋，这条变化中先失去一子。' }
  ],
  quizzes: [
    { label: '比较提子', shape: 'trade', moves: [[-1, 1], [0, -1]], question: '本例先提两子、再被提一子的变化中，双方各提了多少子？', answers: ['黑提两子，白提一子', '黑提一子，白提两子'], correct: 0, explanation: '本例黑棋先提两颗白棋，白棋再提一颗黑棋；全盘得失还要另看。' },
    { label: '棋子必须救吗', shape: 'trade', allGroups: true, question: '一颗棋被打吃时，是否一定要马上救？', answers: ['一定，每颗棋都必须救', '不一定，可以比较弃子、提子及全局得失'], correct: 1, explanation: '本例可以比较先救子与先提两子的具体变化。' },
    { label: '先救的后续', shape: 'trade', moves: [[0, -1], [-1, 1]], question: '本例黑棋先救中间黑子后，右上的白棋怎样应对？', answers: ['沿最后一口气长出并连接同伴', '立即消失'], correct: 0, explanation: '白棋连接后，右上的两颗白棋仍在棋盘上。' },
    { label: '扑子被提', shape: 'corner', moves: [[0, 0], [0, 1]], liberties: true, question: '本例白棋提掉黑色扑子后，白棋串还剩几口气？', answers: ['三口，三颗白棋各一口', '一口，在刚被提子的位置'], correct: 1, explanation: '三颗白棋连成一串，共同只剩角上一口气。' },
    { label: '角上反提', shape: 'corner', moves: [[0, 0], [0, 1]], question: '本例黑棋回到角上，会提掉几颗白棋？', answers: ['三颗', '一颗'], correct: 0, explanation: '这串白棋有三颗，黑棋占住最后一口气会提掉整串。' },
    { label: '弃子的判断', shape: 'trade', question: '判断弃子是否值得，除了数局部提子，还应看什么？', answers: ['只看棋子的颜色', '看对手应对、棋形及全局得失'], correct: 1, explanation: '局部提子数量只是线索，还要比较双方后续、棋形和全局。' }
  ]
};

const invasionCourse = {
  shapes: {
    start: { origin: 'corner', stones: [[3, 3]], white: [], seed: [3, 3] },
    corner: { origin: 'corner', stones: [[3, 3]], white: [], seed: [2, 2] }
  },
  demos: [
    { label: '认识三三点', steps: [
      { shape: 'start', turn: WHITE, text: '左上角的黑棋距上边和左边各四条线，位于四四点，也就是十九路棋盘的角部星位。' },
      { shape: 'corner', turn: WHITE, moves: [[2, 2]], focusMove: true, text: '白棋距两条边各三条线，在三三点落子，进入黑棋所在的角部。能否安定还要看后续和周围棋子。' }
    ] },
    { label: '黑棋从右侧挡', steps: [
      { shape: 'corner', turn: WHITE, moves: [[2, 2]], liberties: true, text: '白棋三三侵入后，轮到黑方。黑棋可以从右边或下边挡，方向要结合全盘。' },
      { shape: 'corner', turn: WHITE, moves: [[2, 2], [2, 3]], focusMove: true, liberties: true, text: '本例黑棋从右侧挡住白棋。白棋还可以从下方延伸，接下来看看双方的局部次序。' },
      { shape: 'corner', turn: WHITE, moves: [[2, 2], [2, 3], [3, 2]], focusMove: true, liberties: true, text: '白棋向下长出，争取角部空间；黑棋与白棋都还需要继续应对。' }
    ] },
    { label: '黑棋从下侧挡', steps: [
      { shape: 'corner', turn: WHITE, moves: [[2, 2]], liberties: true, text: '回到白棋刚侵入的局面，也可以比较黑棋从另一侧挡的变化。' },
      { shape: 'corner', turn: WHITE, moves: [[2, 2], [3, 2]], focusMove: true, liberties: true, text: '黑棋从下侧挡，外侧发展的方向与右侧挡不同。不能脱离周围棋子断定哪边更好。' },
      { shape: 'corner', turn: WHITE, moves: [[2, 2], [3, 2], [2, 3]], focusMove: true, liberties: true, text: '这条变化里白棋从右侧长出。空角中的两种挡法互为镜像，实战仍要看全盘。' }
    ] },
    { label: '观察一种常见次序', steps: [
      { shape: 'start', turn: WHITE, text: '从左上角的四四点开始，按顺序观察一种常见的三三侵入变化。' },
      { shape: 'corner', turn: WHITE, moves: [[2, 2]], focusMove: true, text: '第一手，白棋进入三三。' },
      { shape: 'corner', turn: WHITE, moves: [[2, 2], [2, 3]], focusMove: true, text: '第二手，黑棋从右侧挡。' },
      { shape: 'corner', turn: WHITE, moves: [[2, 2], [2, 3], [3, 2]], focusMove: true, text: '第三手，白棋向下长出。' },
      { shape: 'corner', turn: WHITE, moves: [[2, 2], [2, 3], [3, 2], [4, 2]], focusMove: true, text: '第四手，黑棋继续挡住白棋向下的直接延伸。' },
      { shape: 'corner', turn: WHITE, moves: [[2, 2], [2, 3], [3, 2], [4, 2], [4, 1]], focusMove: true, text: '第五手，白棋从左边扳，争取角部空间。这颗白棋与角内白棋斜着相邻，还没有直接连成一串。' },
      { shape: 'corner', turn: WHITE, moves: [[2, 2], [2, 3], [3, 2], [4, 2], [4, 1], [5, 2]], focusMove: true, text: '第六手，黑棋向下延伸，继续加强外侧。' },
      { shape: 'corner', turn: WHITE, moves: [[2, 2], [2, 3], [3, 2], [4, 2], [4, 1], [5, 2], [5, 1]], focusMove: true, text: '第七手，白棋沿左边继续长出，与左边白棋相连；角内白棋仍不是同一串。' },
      { shape: 'corner', turn: WHITE, moves: [[2, 2], [2, 3], [3, 2], [4, 2], [4, 1], [5, 2], [5, 1], [6, 2]], focusMove: true, text: '第八手，黑棋继续向下延伸。本例展示白棋争角部、黑棋向外发展的思路；并不表示角部已经无条件活棋或局部胜负已定。' }
    ] }
  ],
  practices: [
    { label: '找到三三', shape: 'start', kind: 'place', turn: WHITE, targets: [[2, 2]], focusMove: true, prompt: '轮到白方，请在左上角距两边各三条线的点侵入。', hint: '从上边和左边分别数三条线，找到交叉点。', success: '白棋进入三三点，还需观察黑方应对。' },
    { label: '选择挡向', shape: 'corner', kind: 'place', turn: WHITE, moves: [[2, 2]], targets: [[2, 3], [3, 2]], focusMove: true, prompt: '轮到黑方，请任选右侧或下侧紧贴白棋挡一手。', hint: '找三三白棋右侧和下侧的相邻空点。', success: '本例两侧都可以挡；实战方向要结合全盘。' },
    { label: '白棋向下长', shape: 'corner', kind: 'place', turn: WHITE, moves: [[2, 2], [2, 3]], targets: [[3, 2]], focusMove: true, prompt: '黑棋从右侧挡后，轮到白方，请从白棋下方长出。', hint: '找白棋下方相邻的空点。', success: '白棋向下长出，和原来的白棋连成一串。' },
    { label: '黑棋继续挡', shape: 'corner', kind: 'place', turn: WHITE, moves: [[2, 2], [2, 3], [3, 2]], targets: [[4, 2]], focusMove: true, prompt: '轮到黑方，请挡在白棋串下方紧邻的空点。', hint: '找下方白棋紧邻的下一个空点。', success: '黑棋挡住白棋向下直接延伸的位置。' },
    { label: '白棋从左侧扳', shape: 'corner', kind: 'place', turn: WHITE, moves: [[2, 2], [2, 3], [3, 2], [4, 2]], targets: [[4, 1]], focusMove: true, prompt: '轮到白方，请紧贴新黑棋的左侧扳出。', hint: '找刚落下的黑棋左侧紧邻的空点。', success: '白棋在左侧扳；它与角内白棋斜着相邻，还没有直接连成一串。' },
    { label: '黑棋向下延伸', shape: 'corner', kind: 'place', turn: WHITE, moves: [[2, 2], [2, 3], [3, 2], [4, 2], [4, 1]], targets: [[5, 2]], focusMove: true, prompt: '轮到黑方，请从下方黑棋继续向下长。', hint: '找下方黑棋紧邻的下一个空点。', success: '黑棋继续向下延伸，与上方紧邻的黑棋连成一串。' },
    { label: '白棋沿边继续', shape: 'corner', kind: 'place', turn: WHITE, moves: [[2, 2], [2, 3], [3, 2], [4, 2], [4, 1], [5, 2]], targets: [[5, 1]], focusMove: true, prompt: '轮到白方，请从左侧白棋继续向下长。', hint: '找左侧白棋紧邻的下一个空点。', success: '白棋沿左边长出，与紧邻的白棋连成一串；角内白棋仍是另一串。' },
    { label: '黑棋再向下长', shape: 'corner', kind: 'place', turn: WHITE, moves: [[2, 2], [2, 3], [3, 2], [4, 2], [4, 1], [5, 2], [5, 1]], targets: [[6, 2]], focusMove: true, prompt: '轮到黑方，请从下方黑棋继续向下长。', hint: '找最下方黑棋紧邻的下一个空点。', success: '完成本例八手观察；角部结果仍要继续结合局面判断。' },
    { label: '另一侧白棋长出', shape: 'corner', kind: 'place', turn: WHITE, moves: [[2, 2], [3, 2]], targets: [[2, 3]], focusMove: true, prompt: '换成黑棋从下侧挡，白方请从右侧长出。', hint: '找三三白棋右侧紧邻的空点。', success: '白棋从右侧长出；与另一种挡向可以对照观察。' }
  ],
  quizzes: [
    { label: '什么是三三', shape: 'start', question: '左上角的三三点怎样找？', answers: ['从上边和左边各数三条线', '从两边各数四条线'], correct: 0, explanation: '从两条边各数三条线，它们的交叉点就是三三。' },
    { label: '挡向选择', shape: 'corner', turn: WHITE, moves: [[2, 2]], question: '黑棋应该从哪一侧挡？', answers: ['任何局面都必须从右侧挡', '结合周围棋子和全盘，比较两个方向'], correct: 1, explanation: '空角里的两种挡法互为镜像；实战中还要看外围配置。' },
    { label: '右挡后长出', shape: 'corner', turn: WHITE, moves: [[2, 2], [2, 3]], question: '本例黑棋从右侧挡后，白棋可以怎样继续？', answers: ['从下方相邻空点长出', '在黑棋占住的位置再落一子'], correct: 0, explanation: '本例白棋可以从下方长出；不能下在已有棋子的交叉点。' },
    { label: '侵入就活了吗', shape: 'corner', turn: WHITE, moves: [[2, 2]], question: '白棋刚下入三三，就能断定这块棋已经活了吗？', answers: ['能，不用再看应对', '不能，还要看双方后续及周围局面'], correct: 1, explanation: '三三侵入是争取角部的开始，并不自动保证活棋。' },
    { label: '角地和外势', shape: 'corner', turn: WHITE, moves: [[2, 2], [2, 3], [3, 2], [4, 2], [4, 1], [5, 2], [5, 1], [6, 2]], question: '本例双方主要在争取什么？', answers: ['白棋争取角部空间，黑棋向外发展', '黑白都只能看被提子的数量'], correct: 0, explanation: '要同时观察角部空间、外侧棋形和双方后续，不能只数提子。' },
    { label: '定式怎么用', shape: 'start', question: '对手没有按本例的次序下时，应该怎么办？', answers: ['无视棋盘，机械地继续背谱', '重新观察气、连接、方向与全盘'], correct: 1, explanation: '定式是参考；实际应手要根据当前棋盘重新判断。' }
  ]
};

const blockCourse = {
  shapes: {
    empty: { origin: 'corner', stones: [[3, 3]], white: [[2, 2]], seed: [2, 2] },
    wideRight: { origin: 'corner', stones: [[3, 3], [3, 9], [7, 3]], white: [[2, 2]], seed: [2, 2], seeds: [[2, 2], [3, 9], [7, 3]] },
    wideDown: { origin: 'corner', stones: [[3, 3], [9, 3], [3, 7]], white: [[2, 2]], seed: [2, 2], seeds: [[2, 2], [9, 3], [3, 7]] }
  },
  demos: [
    { label: '空角的两个挡点', steps: [
      { shape: 'empty', text: '白棋进入左上角的三三。现在黑棋可以紧贴白棋，从右侧或下侧挡。' },
      { shape: 'empty', moves: [[2, 3]], focusMove: true, text: '黑棋从白棋右侧挡。白棋可以从下方长，黑棋再向下方挡。' },
      { shape: 'empty', moves: [[2, 3], [3, 2]], focusMove: true, text: '白棋从下方长出。这里只展示一种应对，双方还要继续。' }
    ] },
    { label: '上边较宽：右侧挡', steps: [
      { shape: 'wideRight', allGroups: true, text: '比较黑棋两边的空间：上边的黑子较远，左边的黑子较近。这里暂时只比较黑棋之间的空间，其他位置省略。' },
      { shape: 'wideRight', moves: [[2, 3]], allGroups: true, focusMove: true, text: '本例可考虑从右侧挡，着重利用上边较宽的空间；还要结合实际全盘，不是固定规则。' },
      { shape: 'wideRight', moves: [[2, 3], [3, 2]], allGroups: true, focusMove: true, text: '白棋从下方长出。黑棋接下来可以继续挡。' },
      { shape: 'wideRight', moves: [[2, 3], [3, 2], [4, 2]], allGroups: true, focusMove: true, text: '黑棋向左边方向继续挡，外侧朝向上边与中央。黑子的墙还没直接连成一串，这也不表示上边已经成为实地。' }
    ] },
    { label: '同局改从下侧挡', steps: [
      { shape: 'wideRight', allGroups: true, text: '回到上边较宽的同一局面，也可以比较从下侧挡会发生什么。' },
      { shape: 'wideRight', moves: [[3, 2]], allGroups: true, focusMove: true, text: '黑棋从白棋下侧挡，挡向和刚才不同。' },
      { shape: 'wideRight', moves: [[3, 2], [2, 3]], allGroups: true, focusMove: true, text: '白棋可以从右方长出。' },
      { shape: 'wideRight', moves: [[3, 2], [2, 3], [2, 4]], allGroups: true, focusMove: true, text: '黑棋沿上边继续挡，外侧朝向左边与中央。与上一种相比，本例左边黑子较近，发展空间较窄，但不能仅凭空间断定实战优劣。' }
    ] },
    { label: '左边较宽：下侧挡', steps: [
      { shape: 'wideDown', allGroups: true, text: '左边的黑子较远，上边的黑子较近。现在左边的空间更宽。' },
      { shape: 'wideDown', moves: [[3, 2]], allGroups: true, focusMove: true, text: '本例可考虑从下侧挡，着重利用较宽的左边空间；真正下棋仍需看全盘。' },
      { shape: 'wideDown', moves: [[3, 2], [2, 3]], allGroups: true, focusMove: true, text: '白棋可以向右长出。' },
      { shape: 'wideDown', moves: [[3, 2], [2, 3], [2, 4]], allGroups: true, focusMove: true, text: '黑棋沿上边继续挡，外侧朝向左边与中央。外围黑子并未直接相连，后续还要继续判断。' }
    ] },
    { label: '先看全盘再决定', steps: [
      { shape: 'empty', text: '如果周围没有其他棋子，两个挡法互为镜像；空角局部不能告诉我们全盘哪边更好。' },
      { shape: 'wideRight', allGroups: true, text: '加上外围棋子后，可以比较哪一边空间更宽、外势是否有用。棋子远近只是线索，不是唯一标准。' },
      { shape: 'wideDown', allGroups: true, text: '实际还要考虑对方棋子、弱棋安全、先后手和其他大场。方向选好后，双方仍有不同变化。' }
    ] }
  ],
  practices: [
    { label: '空角任选挡点', shape: 'empty', kind: 'place', targets: [[2, 3], [3, 2]], focusMove: true, prompt: '轮到黑方，请任选白棋右侧或下侧紧贴挡一手。', hint: '找三三白棋右侧和下侧的相邻空点。', success: '本题两侧都能挡；实战要看全盘。' },
    { label: '上边较宽', shape: 'wideRight', allGroups: true, kind: 'place', targets: [[2, 3]], focusMove: true, prompt: '本题只比较黑棋两边的空间：若优先利用较宽的上边，请从白棋右侧挡。', hint: '找白棋右侧紧邻的空点。', success: '从右侧挡是本例优先利用上边空间的一种选择，不代表其他全盘局面只能这样下。' },
    { label: '左边较宽', shape: 'wideDown', allGroups: true, kind: 'place', targets: [[3, 2]], focusMove: true, prompt: '本题只比较黑棋两边的空间：若优先利用较宽的左边，请从白棋下侧挡。', hint: '找白棋下侧紧邻的空点。', success: '从下侧挡是本例优先利用左边空间的一种选择，不代表其他全盘局面只能这样下。' },
    { label: '右挡后白棋长', shape: 'wideRight', kind: 'place', moves: [[2, 3]], targets: [[3, 2]], focusMove: true, prompt: '本例黑棋从右侧挡后，请白棋从下方紧邻长出。', hint: '找三三白棋下方的相邻空点。', success: '白棋从下方长出，和三三白棋相连。' },
    { label: '右挡后黑棋继续', shape: 'wideRight', kind: 'place', moves: [[2, 3], [3, 2]], targets: [[4, 2]], focusMove: true, prompt: '白棋向下长后，请黑棋紧贴白棋下方继续挡。', hint: '找下方白棋紧邻的下一个空点。', success: '黑棋继续挡；接下来双方仍需要判断。' },
    { label: '下挡后白棋长', shape: 'wideDown', kind: 'place', moves: [[3, 2]], targets: [[2, 3]], focusMove: true, prompt: '本例黑棋从下侧挡后，请白棋从右侧紧邻长出。', hint: '找三三白棋右侧的相邻空点。', success: '白棋从右侧长出，和三三白棋相连。' },
    { label: '下挡后黑棋继续', shape: 'wideDown', kind: 'place', moves: [[3, 2], [2, 3]], targets: [[2, 4]], focusMove: true, prompt: '白棋向右长后，请黑棋紧贴白棋右侧继续挡。', hint: '找右侧白棋紧邻的下一个空点。', success: '黑棋继续挡；外侧棋形与另一方向可以对照观察。' },
    { label: '同局比较另一挡', shape: 'wideRight', allGroups: true, kind: 'place', targets: [[3, 2]], focusMove: true, prompt: '回到上边较宽的局面，这次请从白棋下侧挡，观察另一种走法。', hint: '找三三白棋下侧紧邻的空点。', success: '这也是合法挡法；比较外侧方向时还要考虑全盘。' }
  ],
  quizzes: [
    { label: '空角挡向', shape: 'empty', question: '周围没有其他棋子时，这两个挡法有什么关系？', answers: ['局部互为镜像，还不能断定全盘哪边更好', '不看全盘也一定要从右侧挡'], correct: 0, explanation: '空角局部对称，实际挡向还要结合全盘。' },
    { label: '上边较宽', shape: 'wideRight', allGroups: true, question: '本例若只考虑优先利用上边较宽的黑棋空间，可以怎么挡？', answers: ['从白棋下侧挡', '从白棋右侧挡'], correct: 1, explanation: '右侧挡后，本例的外侧朝上边与中央；这不是脱离全盘的唯一答案。' },
    { label: '左边较宽', shape: 'wideDown', allGroups: true, question: '本例若只考虑优先利用左边较宽的黑棋空间，可以怎么挡？', answers: ['从白棋下侧挡', '从白棋右侧挡'], correct: 0, explanation: '下侧挡后，本例的外侧朝左边与中央；其他棋子也会影响判断。' },
    { label: '两串连接了吗', shape: 'wideRight', moves: [[2, 3], [3, 2], [4, 2]], question: '本例黑棋继续挡后，新黑棋和四四黑棋直接连成一串了吗？', answers: ['连成一串，因为它们斜着相邻', '没有，它们斜着相邻'], correct: 1, explanation: '直接连接要上下左右相邻，斜着相邻仍是不同棋串。' },
    { label: '外势是实地吗', shape: 'wideRight', allGroups: true, moves: [[2, 3], [3, 2], [4, 2]], question: '本例朝向上边的外势，是否已经保证变成黑棋实地？', answers: ['没有，还要看对手应对和后续', '是，上边空点已经全部属于黑棋'], correct: 0, explanation: '外势代表影响和发展潜力，不等于已经围住的实地。' },
    { label: '方向怎么决定', shape: 'wideDown', allGroups: true, question: '实战选挡向时，除了本例比较的空间，还应看什么？', answers: ['只背固定方向，不看其他棋子', '对方棋子、弱棋、先后手与全盘'], correct: 1, explanation: '空间只是参考，挡向需要综合判断，不能机械套用。' }
  ]
};

const mainLineMoves = [[2, 2], [2, 3], [3, 2], [4, 2], [4, 1], [5, 2], [5, 1], [6, 2], [6, 1]];
const mainLineTexts = [
  '从左上角的黑棋四四点开始。白棋先行，观察一种常见的三三侵入次序。',
  '第一手，白棋进入三三，争取角部空间。',
  '第二手，黑棋从白棋右侧挡。本例只展示这个挡向。',
  '第三手，白棋从下方长，和三三白棋直接相连。',
  '第四手，黑棋继续挡住白棋向下的直接延伸。',
  '第五手，白棋在左侧扳。扳子和角内白棋斜着相邻，并未直接连成一串。',
  '第六手，黑棋向下长，与刚才的黑棋直接相连。',
  '第七手，白棋沿左边长，和左侧的扳子直接相连。',
  '第八手，黑棋继续向下长，形成三颗直接相连的黑棋；这串与四四黑棋仍是不同棋串。',
  '第九手，白棋在左边继续长出。这是常见的后续之一，不代表角部已经无条件活棋，也不是所有局面的唯一应手。'
];
const mainCourse = {
  shapes: {
    start: { origin: 'corner', stones: [[3, 3]], white: [], seed: [3, 3] },
    corner: { origin: 'corner', stones: [[3, 3]], white: [], seed: [2, 2] },
    groups: { origin: 'corner', stones: [[3, 3]], white: [], seed: [2, 2], seeds: [[2, 2], [4, 1], [3, 3], [4, 2]] }
  },
  demos: [
    { label: '逐手观察主线', steps: mainLineTexts.map((text, index) => ({
      shape: index ? 'corner' : 'start', turn: WHITE, moves: mainLineMoves.slice(0, index),
      focusMove: index > 0, text
    })) },
    { label: '扳后看棋串', steps: [
      { shape: 'groups', turn: WHITE, moves: mainLineMoves.slice(0, 5), allGroups: true, focusMove: true, text: '白棋左侧扳出后，看看圈出的棋串：扳子与角内白棋只是斜邻，没有直接连接。' },
      { shape: 'groups', turn: WHITE, moves: mainLineMoves.slice(0, 6), allGroups: true, focusMove: true, text: '黑棋向下长，与上面的黑棋连成一串；这串和四四黑棋斜着相邻，仍不是一串。' },
      { shape: 'groups', turn: WHITE, moves: mainLineMoves.slice(0, 7), allGroups: true, focusMove: true, text: '白棋向下长，连上左侧扳子；角内白棋仍是另一串。' },
      { shape: 'groups', turn: WHITE, moves: mainLineMoves.slice(0, 8), allGroups: true, focusMove: true, text: '黑棋也继续长；棋形看起来靠近，判断直接连接仍要看上下左右。' },
      { shape: 'groups', turn: WHITE, moves: mainLineMoves, allGroups: true, focusMove: true, text: '白棋继续沿左边长。这里圈出了两串白棋和两串黑棋，后续的连接、断点和安全仍需观察。' }
    ] },
    { label: '对比继续长与走别处', steps: [
      { shape: 'corner', turn: WHITE, moves: mainLineMoves.slice(0, 8), text: '走完前八手后轮到白方。可以比较本例白棋继续沿边长，和暂时到别处行棋。' },
      { shape: 'corner', turn: WHITE, moves: mainLineMoves, focusMove: true, text: '本例白棋继续沿左边长，占住这个位置。双方仍有其他选择。' },
      { shape: 'corner', turn: WHITE, moves: [...mainLineMoves.slice(0, 8), null], text: '回到前八手后，假设白棋到别处行棋，现在轮到黑方。' },
      { shape: 'corner', turn: WHITE, moves: [...mainLineMoves.slice(0, 8), null, [6, 1]], focusMove: true, text: '假设黑棋随后下在这里，就占住了白棋刚才继续长的位置。这只是比较一个可能变化，不表示实战中一定这样下或局部胜负已定。' }
    ] }
  ],
  practices: [
    { label: '完整次序练习', shape: 'start', kind: 'sequence', turn: WHITE, sequence: mainLineMoves, prompt: '按本例从白棋侵入开始，交替完成九手。', hint: '按本节演示的次序走；每次提示对应当前这一步。', hints: ['从左上角两边各数三线。', '从三三白棋右侧挡。', '从三三白棋下方长。', '紧贴下方白棋继续挡。', '从刚落下的黑棋左侧扳。', '从下方黑棋继续向下长。', '从左侧白棋向下长。', '从下方黑棋向下长。', '从左侧白棋向下长。'], success: '本例九手已走完；实际应手仍需结合全盘。' },
    { label: '第一手：白侵入', shape: 'start', kind: 'place', turn: WHITE, targets: [[2, 2]], focusMove: true, prompt: '按本例第一手，请白棋在左上角三三点侵入。', hint: '从上边和左边各数三条线。', success: '白棋进入三三，接下来观察黑棋的挡向。' },
    { label: '第二手：黑挡', shape: 'corner', kind: 'place', turn: WHITE, moves: mainLineMoves.slice(0, 1), targets: [[2, 3]], focusMove: true, prompt: '按本例第二手，请黑棋从白棋右侧挡。', hint: '找三三白棋右侧的相邻空点。', success: '本例黑棋从右侧挡；实战也可考虑另一侧。' },
    { label: '第三手：白长', shape: 'corner', kind: 'place', turn: WHITE, moves: mainLineMoves.slice(0, 2), targets: [[3, 2]], focusMove: true, prompt: '按本例第三手，请白棋从下方长出。', hint: '找三三白棋下方的相邻空点。', success: '白棋从下方长，和三三白棋相连。' },
    { label: '第四手：黑挡', shape: 'corner', kind: 'place', turn: WHITE, moves: mainLineMoves.slice(0, 3), targets: [[4, 2]], focusMove: true, prompt: '按本例第四手，请黑棋紧贴白棋下方挡。', hint: '找下方白棋紧邻的下一个空点。', success: '黑棋继续挡住白棋向下直接延伸。' },
    { label: '第五手：白扳', shape: 'corner', kind: 'place', turn: WHITE, moves: mainLineMoves.slice(0, 4), targets: [[4, 1]], focusMove: true, prompt: '按本例第五手，请白棋紧贴新黑棋的左侧扳。', hint: '找新黑棋左侧的相邻空点。', success: '白棋扳出，与角内白棋斜邻，尚未直接相连。' },
    { label: '第六手：黑长', shape: 'corner', kind: 'place', turn: WHITE, moves: mainLineMoves.slice(0, 5), targets: [[5, 2]], focusMove: true, prompt: '按本例第六手，请黑棋从下方黑棋继续向下长。', hint: '找下方黑棋紧邻的下一个空点。', success: '黑棋与上方紧邻的黑棋连成一串。' },
    { label: '第七手：白长', shape: 'corner', kind: 'place', turn: WHITE, moves: mainLineMoves.slice(0, 6), targets: [[5, 1]], focusMove: true, prompt: '按本例第七手，请白棋从左侧扳子向下长。', hint: '找左侧白棋紧邻的下一个空点。', success: '白棋连上左侧扳子，角内白棋仍是另一串。' },
    { label: '第八手：黑长', shape: 'corner', kind: 'place', turn: WHITE, moves: mainLineMoves.slice(0, 7), targets: [[6, 2]], focusMove: true, prompt: '按本例第八手，请黑棋从下方黑棋继续向下长。', hint: '找最下方黑棋紧邻的下一个空点。', success: '下面三颗黑棋相连，但与四四黑棋仍是不同棋串。' },
    { label: '第九手：白继续长', shape: 'corner', kind: 'place', turn: WHITE, moves: mainLineMoves.slice(0, 8), targets: [[6, 1]], focusMove: true, prompt: '按本例第九手，请白棋从左侧白棋继续向下长。', hint: '找最下方白棋紧邻的下一个空点。', success: '这是白棋常见的后续之一，局部仍有其他变化。' }
  ],
  quizzes: [
    { label: '主线的起点', shape: 'start', question: '本例白棋第一手做什么？', answers: ['在左上角三三侵入', '在黑棋已有的位置落子'], correct: 0, explanation: '白棋在距上边和左边各三条线的交叉点侵入。' },
    { label: '白扳后的连接', shape: 'corner', turn: WHITE, moves: mainLineMoves.slice(0, 5), question: '左侧白棋扳出后，是否和角内白棋直接连成一串？', answers: ['是，斜着相邻就直接相连', '否，斜邻还不是直接连接'], correct: 1, explanation: '上下左右紧邻才直接连接；此刻两块白棋仍是不同棋串。' },
    { label: '黑棋向下长', shape: 'corner', turn: WHITE, moves: mainLineMoves.slice(0, 8), question: '本例下方黑棋连续长出后，与四四黑棋是什么关系？', answers: ['分别是两串黑棋，斜邻不等于直接连接', '全部直接连成一串'], correct: 0, explanation: '四四黑棋与下方黑棋只是斜着靠近，仍要留意棋形。' },
    { label: '第九手的意义', shape: 'corner', turn: WHITE, moves: mainLineMoves, question: '本例白棋第九手沿边长出后，可以怎样判断？', answers: ['白棋已经保证全盘获胜', '这是一个常见后续，仍需看双方变化'], correct: 1, explanation: '沿边长出争取空间，但局部安全与全盘得失仍需判断。' },
    { label: '走别处的比较', shape: 'corner', turn: WHITE, moves: [...mainLineMoves.slice(0, 8), null, [6, 1]], question: '假设白棋先走别处，黑棋在此落子后发生了什么？', answers: ['黑棋占住白棋原本可以继续长的位置', '白棋自动被全部提走'], correct: 0, explanation: '棋盘上只是多了一颗黑棋；这个示例没有发生提子。' },
    { label: '怎样使用主线', shape: 'start', question: '对手没有按本例走时，应该怎么办？', answers: ['无论棋盘怎样都继续照背', '观察当前棋形、双方应对和全盘'], correct: 1, explanation: '本例是参考次序，不同挡向和后续会形成其他变化。' }
  ]
};

const doubleHaneMoves = [[5, 1], [5, 2], [4, 3], [6, 1], [3, 1], [5, 0], [2, 1]];
const doubleHaneTexts = [
  '从白棋第五手左侧扳出后的局面开始，轮到黑方。比较主线的长与本节的双扳。',
  '第一手，黑棋从白棋下侧再扳，这是双扳；这颗黑子紧贴白棋，但与原黑棋只是斜邻。',
  '第二手，白棋在双扳黑子右侧断开，双扳黑子此刻还剩两口气。',
  '第三手，黑棋连接右边的黑子，暂时不处理双扳子。',
  '第四手，白棋在双扳黑子的下方落子，继续紧气。这颗黑子还剩左边一口气。',
  '第五手，黑棋在角内白棋左侧打吃角外的白扳子，继续争取角部。白扳子和角内白棋仍不是同一串。',
  '第六手，白棋在左边提掉一颗黑子，形成四颗白棋围住空点的提花棋形。角内的两颗白棋还在。',
  '第七手，黑棋打吃角内两颗白棋，它们只剩上方一口气。此刻白方提黑一子，黑方尚未提子；角部攻防还要继续。'
];
const doubleHaneCourse = {
  shapes: {
    branch: { origin: 'corner', stones: [[3, 3], [2, 3], [4, 2]], white: [[2, 2], [3, 2], [4, 1]], seed: [2, 2] },
    hane: { origin: 'corner', stones: [[3, 3], [2, 3], [4, 2]], white: [[2, 2], [3, 2], [4, 1]], seed: [5, 1] }
  },
  demos: [
    { label: '逐手观察双扳', steps: doubleHaneTexts.map((text, index) => ({
      shape: index > 0 && index < 6 ? 'hane' : 'branch',
      moves: doubleHaneMoves.slice(0, index), focusMove: index > 0,
      liberties: index === 2 || index === 4 || index === 7, text
    })) },
    { label: '提花与角内打吃', steps: [
      { shape: 'hane', moves: doubleHaneMoves.slice(0, 4), liberties: true, text: '双扳黑子只剩左边一口气，轮到黑棋。先观察黑棋如何继续争夺角部。' },
      { shape: 'hane', moves: doubleHaneMoves.slice(0, 5), liberties: true, focusMove: true, text: '黑棋先打吃白扳子，没有立刻救双扳黑子。' },
      { shape: 'branch', moves: doubleHaneMoves.slice(0, 6), focusMove: true, text: '白棋占住双扳黑子最后一口气，提掉它；四颗白棋围住被提子的位置，形成提花。' },
      { shape: 'branch', moves: doubleHaneMoves, liberties: true, focusMove: true, text: '黑棋再打吃角内两颗白棋，白棋仅剩上方一口气。提花与角内白棋是不同的棋串。' }
    ] },
    { label: '角内白棋的两种后续', steps: [
      { shape: 'branch', moves: doubleHaneMoves, liberties: true, text: '本例七手结束后，角内两颗白棋被打吃。比较白方长出，和假设白方暂时到别处行棋。' },
      { shape: 'branch', moves: [...doubleHaneMoves, [1, 2]], liberties: true, focusMove: true, text: '白棋从唯一的气向上长出，三颗白棋暂时有三口气；这不意味着已经无条件活棋。' },
      { shape: 'branch', moves: [...doubleHaneMoves, null], liberties: true, text: '回到打吃后，假设白棋到别处行棋，接下来黑方行棋。' },
      { shape: 'branch', moves: [...doubleHaneMoves, null, [1, 2]], focusMove: true, text: '在这个假设变化里，黑棋占住最后一口气，提掉角内两颗白棋；白棋此前提掉黑一子。这不是白方必须走的变化。' }
    ] }
  ],
  practices: [
    { label: '连续七手练习', shape: 'branch', kind: 'sequence', sequence: doubleHaneMoves, prompt: '从白棋左侧扳后开始，按本例交替完成双扳七手。', hints: ['从左侧白棋下方再扳。', '从双扳黑子右侧断。', '从下方黑棋右侧连接。', '从双扳黑子下方紧气。', '从角内白棋左侧打吃白扳子。', '在双扳黑子左侧提子。', '从角内白棋左侧打吃角内两子。'], success: '本例七手完成：白提黑一子，角内两颗白棋被打吃，还需继续。' },
    { label: '第一手：黑双扳', shape: 'branch', kind: 'place', targets: [[5, 1]], focusMove: true, prompt: '按本例，黑棋从左侧白扳子下方再扳。', hint: '找左侧白棋下方紧邻的空点。', success: '黑棋双扳；新黑子和原黑棋斜邻，尚未直接连接。' },
    { label: '第二手：白断', shape: 'hane', kind: 'place', moves: doubleHaneMoves.slice(0, 1), targets: [[5, 2]], focusMove: true, prompt: '按本例，白棋从双扳黑子右侧断。', hint: '找双扳黑子右侧紧邻的空点。', success: '白棋断开后，双扳黑子还剩两口气。' },
    { label: '第三手：黑连接', shape: 'branch', kind: 'place', moves: doubleHaneMoves.slice(0, 2), targets: [[4, 3]], focusMove: true, prompt: '按本例，黑棋从下方黑棋右侧连接。', hint: '找下方黑棋右侧紧邻的空点。', success: '黑棋连接右方黑子，双扳黑子仍有两口气。' },
    { label: '第四手：白紧气', shape: 'hane', kind: 'place', moves: doubleHaneMoves.slice(0, 3), targets: [[6, 1]], focusMove: true, prompt: '按本例，白棋在双扳黑子下方紧气。', hint: '找双扳黑子下方紧邻的空点。', success: '双扳黑子只剩左边一口气。' },
    { label: '第五手：黑打吃', shape: 'branch', kind: 'place', moves: doubleHaneMoves.slice(0, 4), targets: [[3, 1]], focusMove: true, prompt: '按本例，黑棋在角内白棋左侧打吃左边的白扳子。', hint: '找角内白棋左侧紧邻的空点。', success: '黑棋打吃白扳子；角内白棋与白扳子不直接相连。' },
    { label: '第六手：白提一子', shape: 'hane', kind: 'place', moves: doubleHaneMoves.slice(0, 5), targets: [[5, 0]], focusMove: true, prompt: '按本例，白棋占住双扳黑子最后一口气。', hint: '找双扳黑子左侧的空点。', success: '白棋提掉一颗黑子，形成提花。' },
    { label: '第七手：黑打吃', shape: 'branch', kind: 'place', moves: doubleHaneMoves.slice(0, 6), targets: [[2, 1]], focusMove: true, prompt: '按本例，黑棋从角内白棋左侧打吃两子。', hint: '找三三白棋左侧紧邻的空点。', success: '角内两颗白棋只剩一口气，还没有被提。' },
    { label: '白棋沿气长出', shape: 'branch', kind: 'place', moves: doubleHaneMoves, targets: [[1, 2]], focusMove: true, prompt: '本例打吃后，白棋请从角内白棋最后一口气向上长。', hint: '找角内白棋上方唯一的气。', success: '三颗白棋暂时有三口气，仍需判断后续。' },
    { label: '假设黑棋提角内', shape: 'branch', kind: 'place', moves: [...doubleHaneMoves, null], targets: [[1, 2]], focusMove: true, prompt: '假设白棋打吃后到别处行棋，黑棋请占住角内白棋最后一口气。', hint: '找角内白棋上方唯一的气。', success: '黑棋提掉角内两子；这只是假设白方走别处的一种变化。' }
  ],
  quizzes: [
    { label: '双扳与连接', shape: 'hane', moves: doubleHaneMoves.slice(0, 1), question: '本例双扳黑子与原黑棋直接连成一串了吗？', answers: ['没有，只是斜着相邻', '已经直接相连'], correct: 0, explanation: '直接连接要上下左右相邻，斜邻仍是不同棋串。' },
    { label: '打吃与提子', shape: 'hane', moves: doubleHaneMoves.slice(0, 4), liberties: true, question: '本例白棋在双扳黑子下方紧气后，这颗黑子还在吗？', answers: ['已经被提走', '还在，只剩一口气'], correct: 1, explanation: '打吃是一口气，还要占住最后一口气才能提子。' },
    { label: '白棋提花', shape: 'branch', moves: doubleHaneMoves.slice(0, 6), question: '本例白棋形成提花时提掉多少黑子？', answers: ['一颗', '两颗'], correct: 0, explanation: '四颗白棋围住被提掉的一颗黑子原来的位置。' },
    { label: '角内白棋', shape: 'branch', moves: doubleHaneMoves, liberties: true, question: '本例黑棋第七手后，角内两颗白棋怎样了？', answers: ['已经被提走', '还在棋盘上，只剩一口气'], correct: 1, explanation: '黑棋只是打吃，白棋还可以考虑应对。' },
    { label: '白棋长出', shape: 'branch', moves: [...doubleHaneMoves, [1, 2]], liberties: true, question: '本例白棋从最后一口气长出后，这串棋暂时有几口气？', answers: ['三口气', '一口气'], correct: 0, explanation: '三颗白棋直接相连，整串此刻共有三口气。' },
    { label: '定式结果', shape: 'branch', moves: doubleHaneMoves, question: '本例七手结束后，能否只凭白方提了一子就断定全盘胜负？', answers: ['能，提子多就一定赢', '不能，还要看角部后续、外势和全盘'], correct: 1, explanation: '提子数量只是局部线索，角内白棋仍被打吃，也需考虑全盘。' }
  ]
};

const compareCourse = {
  shapes: {
    branch: doubleHaneCourse.shapes.branch,
    hane: doubleHaneCourse.shapes.hane,
    outer: { ...doubleHaneCourse.shapes.branch, seed: [4, 2] }
  },
  demos: [
    { label: '从同一局面出发', steps: [
      { shape: 'branch', text: '从三三侵入、黑挡、白长、黑挡、白扳后的同一局面出发。轮到黑方，可以比较本课的两种选择。' },
      { shape: 'outer', moves: mainLineMoves.slice(5, 6), focusMove: true, text: '选择一：黑棋向下长，与下方黑棋直接相连。' },
      { shape: 'outer', moves: mainLineMoves.slice(5), text: '按主线示范继续，左边白棋向下长，黑棋外侧也向下发展。此时双方都没有提子，轮到黑方行棋，后续仍未结束。' },
      { shape: 'branch', text: '回到同一个分岔点，看看黑棋双扳的变化。' },
      { shape: 'hane', moves: doubleHaneMoves.slice(0, 1), focusMove: true, text: '选择二：黑棋向左侧白棋的下方双扳。新黑子和原黑棋斜邻，尚未直接连接。' },
      { shape: 'branch', moves: doubleHaneMoves, liberties: true, text: '按双扳示范继续，白棋提黑一子、形成提花；角内两颗白棋只剩一口气，尚未被提，轮到白方行棋。两条变化停在不同阶段，不能只数提子或只看轮到谁就断定优劣。' }
    ] },
    { label: '双扳后：角内如何应对', steps: [
      { shape: 'branch', moves: doubleHaneMoves, liberties: true, text: '双扳示范末尾，角内两颗白棋被打吃。白方可以继续应对，这里对比两个假设。' },
      { shape: 'branch', moves: [...doubleHaneMoves, [1, 2]], liberties: true, focusMove: true, text: '白棋沿最后一口气向上长，三颗白棋暂时有三口气；仍需考虑后续，并非自动活棋。' },
      { shape: 'branch', moves: [...doubleHaneMoves, null], liberties: true, text: '回到打吃后，假设白棋到别处行棋。' },
      { shape: 'branch', moves: [...doubleHaneMoves, null, [1, 2]], focusMove: true, text: '在这个假设中，黑棋提掉角内两颗白棋；此前白棋提黑一子。白棋也可以选择局部应对，这不是必然结果。' }
    ] },
    { label: '比较棋串与方向', steps: [
      { shape: 'outer', moves: mainLineMoves.slice(5), liberties: true, text: '主线示范中，圈出的外侧三颗黑棋直接相连，与四四黑棋只是斜邻。白棋争取角部空间，黑棋向外发展。' },
      { shape: 'branch', moves: doubleHaneMoves, liberties: true, text: '双扳示范中，白棋提花，角内白棋被打吃；黑棋正在争夺角部。被打吃不等于已被提走。' },
      { shape: 'branch', moves: doubleHaneMoves, text: '比较还要看双方周围棋子、棋形安全、谁先回到局部以及其他大场；轮到谁走并不自动等于获得先手，外势也不等于已经围住的实地。' }
    ] }
  ],
  practices: [
    { label: '主线：连续四手', shape: 'branch', kind: 'sequence', sequence: mainLineMoves.slice(5), prompt: '从分岔点开始，按本例完成黑长、白长、黑长、白长四手。', hints: ['从下方黑棋向下长。', '从左侧白棋向下长。', '从下方黑棋继续向下长。', '从左侧白棋继续向下长。'], success: '本例主线四手走完，双方均未提子；还需观察后续。' },
    { label: '双扳：连续七手', shape: 'branch', kind: 'sequence', sequence: doubleHaneMoves, prompt: '回到相同分岔点，按双扳示范交替完成七手。', hints: ['从左侧白棋下方双扳。', '从双扳黑子右侧断。', '从下方黑棋右侧连接。', '从双扳黑子下方紧气。', '从角内白棋左侧打吃白扳子。', '在双扳黑子左侧提子。', '从角内白棋左侧打吃两子。'], success: '双扳示范七手走完：白提黑一子，角内两颗白棋被打吃，尚未被提。' },
    { label: '分岔：黑棋长', shape: 'branch', kind: 'place', targets: [[5, 2]], focusMove: true, prompt: '从同一局面出发，按主线示范让黑棋从下方黑子向下长。', hint: '找下方黑棋下方紧邻的空点。', success: '黑棋向下长，与紧邻的黑棋直接相连。' },
    { label: '分岔：黑棋双扳', shape: 'branch', kind: 'place', targets: [[5, 1]], focusMove: true, prompt: '回到同一局面，按双扳示范让黑棋从白扳子下方再扳。', hint: '找左侧白棋下方紧邻的空点。', success: '黑棋双扳，新黑子与原黑棋斜邻。' },
    { label: '双扳：白提一子', shape: 'hane', kind: 'place', moves: doubleHaneMoves.slice(0, 5), targets: [[5, 0]], focusMove: true, prompt: '按双扳示范，白棋请占住双扳黑子最后一口气。', hint: '找双扳黑子左侧唯一的气。', success: '白棋提掉一颗黑子，形成提花；角内白棋仍在。' },
    { label: '双扳：角内白长', shape: 'branch', kind: 'place', moves: doubleHaneMoves, targets: [[1, 2]], focusMove: true, prompt: '双扳示范末尾，白棋请从角内被打吃棋串的最后一口气向上长。', hint: '找角内白棋上方唯一的气。', success: '白棋长出，暂时有三口气；后续仍需判断。' },
    { label: '假设黑棋提两子', shape: 'branch', kind: 'place', moves: [...doubleHaneMoves, null], targets: [[1, 2]], focusMove: true, prompt: '假设白棋被打吃后到别处行棋，黑棋请占住角内白棋最后一口气。', hint: '找角内白棋上方唯一的气。', success: '在这个假设变化里，黑棋提掉角内两子；不是白方必须走的变化。' }
  ],
  quizzes: [
    { label: '两条变化的起点', shape: 'branch', question: '本课怎样公平比较黑长与双扳？', answers: ['从同一个局面出发，观察双方后续', '分别换成不相关的局面，不看次序'], correct: 0, explanation: '先保持起点相同，再比较两种选择和各自后续。' },
    { label: '主线中的提子', shape: 'outer', moves: mainLineMoves.slice(5), question: '本例主线四手结束时，双方提了多少子？', answers: ['白棋提黑一子', '双方都没有提子'], correct: 1, explanation: '本例四手只是双方向下长，没有发生提子。' },
    { label: '双扳中的提子', shape: 'branch', moves: doubleHaneMoves, liberties: true, question: '本例双扳七手结束时，双方提了多少子？', answers: ['白提黑一子，黑尚未提子', '黑已提白两子'], correct: 0, explanation: '角内两颗白棋此刻被打吃但还在棋盘上。' },
    { label: '局部提子与胜负', shape: 'branch', moves: doubleHaneMoves, question: '白棋提掉一子后，是否就能断定白棋全盘占优？', answers: ['是，只数提子就够了', '不能，还要看角部后续、棋形和全盘'], correct: 1, explanation: '提子只是局部线索，两边所得与后续都需要比较。' },
    { label: '角内白棋怎样应对', shape: 'branch', moves: doubleHaneMoves, liberties: true, question: '本例角内白棋被打吃后，轮到白方，可以怎样局部应对？', answers: ['从唯一的气向上长', '无须落子就自动提掉黑棋'], correct: 0, explanation: '白棋可以沿最后一口气长出，但长出后仍要判断。' },
    { label: '外势和实地', shape: 'outer', moves: mainLineMoves.slice(5), question: '本例黑棋外侧的发展能否立刻全部算成实地？', answers: ['能，外势已经全部围成实地', '不能，还要看对方应对与全盘'], correct: 1, explanation: '外势是影响与发展潜力，不等同于已经确定的实地。' },
    { label: '轮到谁行棋', shape: 'branch', moves: doubleHaneMoves, question: '本例双扳七手结束后，轮到哪一方行棋？', answers: ['白方', '黑方'], correct: 0, explanation: '最后一手是黑棋打吃，所以轮到白方；这本身不等于白方一定获得先手。' }
  ]
};

const openingStars = [[3, 3], [3, 15], [15, 3], [15, 15]];
const openingSmall = [[2, 3], [3, 2], [2, 15], [3, 16], [15, 2], [16, 3], [15, 16], [16, 15]];
const openingThrees = [[2, 2], [2, 16], [16, 2], [16, 16]];
const openingCourse = {
  shapes: {
    empty: { origin: 'corner', stones: [], seed: [9, 9] },
    stars: { origin: 'corner', stones: [], seed: [9, 9], eyes: openingStars },
    small: { origin: 'corner', stones: [], seed: [9, 9], eyes: [[2, 3], [3, 2]] },
    threes: { origin: 'corner', stones: [], seed: [9, 9], eyes: openingThrees },
    otherCorners: { origin: 'corner', stones: [[3, 3]], seed: [9, 9], eyes: openingStars.slice(1) }
  },
  demos: [
    { label: '认识四个空角', steps: [
      { shape: 'empty', text: '十九路棋盘开局时四个角都没有棋子，都是空角。角部可以利用两条边界，通常比中腹容易围空。' },
      { shape: 'stars', eyes: true, text: '圈出四个角的四四星位：每一点距相邻两条边都是第四线。星位是常见起手，但不是唯一选择。' },
      { shape: 'stars', moves: [[3, 3]], focusMove: true, text: '示例黑棋先下左上角星位。此时这里只落了一子，角部还没有被完全围成实地。' },
      { shape: 'stars', moves: [[3, 3], [15, 15]], focusMove: true, text: '示例白棋在右下角星位落子。双方交替行棋，这只是展示空角起手，不是要求照搬的固定次序。' }
    ] },
    { label: '认识角部星位', steps: [
      { shape: 'stars', eyes: true, text: '每个角各有一个四四星位。十九路共有九个星位，但其中只有四个是角部四四点。' },
      { shape: 'stars', moves: [[3, 3]], focusMove: true, text: '以左上角为例，从上边和左边分别数四条线，交叉点就是四四星位。' },
      { shape: 'stars', moves: [[3, 3]], focusMove: true, text: '星位兼顾角部和向外发展。对手仍可能从三三侵入，具体要看双方应对。' }
    ] },
    { label: '认识小目的方向', steps: [
      { shape: 'small', eyes: true, text: '左上角有两个小目：一个距上边三线、左边四线；另一个距上边四线、左边三线。' },
      { shape: 'small', moves: [[2, 3]], focusMove: true, text: '示例黑棋下在上边三线、左边四线的小目。小目一般较重视角部实地，但仍需经营。' },
      { shape: 'small', moves: [[3, 2]], focusMove: true, text: '回到空棋盘，改下另一个小目。两点都是小目，但朝向不同，实战需看周围和全盘。' }
    ] },
    { label: '认识三三点', steps: [
      { shape: 'threes', eyes: true, text: '四个角各有一个三三点：它们距离相邻两条边都是第三线。' },
      { shape: 'threes', moves: [[2, 2]], focusMove: true, text: '示例黑棋下在左上角三三。它比较靠近角部，着重争取角地；单独一子并不等于已围成实地。' },
      { shape: 'stars', moves: [[3, 3]], focusMove: true, text: '回到空棋盘比较四四星位：它比三三更向外。选点要考虑双方后续，没有一手适合所有局面。' }
    ] },
    { label: '已有一角后', steps: [
      { shape: 'otherCorners', eyes: true, text: '示例黑棋已经下在左上角星位。圈出其余三个空角的角部星位，轮到白方。' },
      { shape: 'otherCorners', turn: WHITE, moves: [[15, 15]], focusMove: true, text: '示例白棋在右下角星位落子。这是一种选择，白棋也可以根据局面考虑其他空角或着点。' }
    ] }
  ],
  practices: [
    { label: '任选角部星位', shape: 'empty', kind: 'place', targets: openingStars, focusMove: true, prompt: '空棋盘黑方先行，请任选一个角的四四星位落子。', hint: '四个角各有一个角部星位，距相邻两边各四条线。', success: '黑棋下在角部星位；实战还可以选择其他角部着点。' },
    { label: '任选左上小目', shape: 'empty', kind: 'place', targets: [[2, 3], [3, 2]], focusMove: true, prompt: '空棋盘黑方先行，请任选左上角的一个小目落子。', hint: '从两边数线，一边数三条，另一边数四条。', success: '这是左上角的小目；另一个小目方向不同。' },
    { label: '任选角部小目', shape: 'empty', kind: 'place', targets: openingSmall, focusMove: true, prompt: '空棋盘黑方先行，请任选四角中的一个小目落子。', hint: '每个角各有两个小目，距相邻两边分别是三线与四线。', success: '这是一个角部小目；两种朝向都要结合全盘选择。' },
    { label: '任选三三点', shape: 'empty', kind: 'place', targets: openingThrees, focusMove: true, prompt: '空棋盘黑方先行，请任选一个角的三三点落子。', hint: '从角部相邻的两条边各数三条线。', success: '这是一个三三点，后续仍需要经营。' },
    { label: '找左上四四', shape: 'empty', kind: 'place', targets: [[3, 3]], focusMove: true, prompt: '空棋盘黑方先行，请在左上角四四星位落子。', hint: '从上边和左边各数四条线。', success: '左上角四四星位距相邻两边各四线。' },
    { label: '白棋选其他空角', shape: 'otherCorners', turn: WHITE, kind: 'place', targets: openingStars.slice(1), focusMove: true, prompt: '黑棋已在左上角星位，白方请任选其他空角的四四星位落子。', hint: '排除左上角，从其余三个角各找距两边四线的点。', success: '白棋在另一个空角星位落子；这不是实战中唯一选择。' },
    { label: '右上角的小目', shape: 'empty', kind: 'place', targets: [[2, 15], [3, 16]], focusMove: true, prompt: '空棋盘黑方先行，请任选右上角的一个小目落子。', hint: '从上边和右边分别数三线与四线，两种方向都可以。', success: '这是右上角的小目，还有另一种朝向。' }
  ],
  quizzes: [
    { label: '什么是空角', shape: 'empty', question: '开局空棋盘上，四个角各是什么状态？', answers: ['都没有棋子，都是空角', '每个角都已经有一颗棋'], correct: 0, explanation: '空棋盘上没有棋子，四角都是空角。' },
    { label: '角部四四', shape: 'stars', eyes: true, question: '角部四四点距相邻两边分别是几条线？', answers: ['一边三线、一边四线', '两边各四线'], correct: 1, explanation: '从角部相邻两边各数四条线，就是角部四四星位。' },
    { label: '小目的方向', shape: 'small', eyes: true, question: '一个空角有几个小目方向？', answers: ['两个：三四和四三', '只有一个'], correct: 0, explanation: '两点距相邻两边分别是三线和四线，方向互换。' },
    { label: '星位和三三', shape: 'stars', moves: [[3, 3]], question: '黑棋下在星位后，白棋还能考虑三三侵入吗？', answers: ['不能，角部已完全封住', '可以，仍要看双方应对和全盘'], correct: 1, explanation: '一颗星位棋并没有完全封住角部，三三侵入是可能的选择。' },
    { label: '三三点', shape: 'threes', eyes: true, question: '三三点在哪里？', answers: ['距相邻两边各三条线', '距相邻两边各四条线'], correct: 0, explanation: '从相邻两条边各数三线，交叉点就是三三。' },
    { label: '怎样选择起点', shape: 'empty', question: '空角起手是否每盘都必须下在同一坐标？', answers: ['是，不看对手和全盘', '不是，应结合局面比较候选点'], correct: 1, explanation: '星位、小目、三三等都是可能的角部着点，需结合局面选择。' }
  ]
};

const fourCornersLine = [[3, 3], [15, 15], [15, 3], [3, 15]];
const fourCornersDiagonal = [[3, 3], [3, 15], [15, 15], [15, 3]];
const fourCornersCourse = {
  shapes: {
    empty: { origin: 'corner', stones: [], seed: [9, 9] },
    one: { origin: 'corner', stones: [[3, 3]], seed: [9, 9], eyes: [[3, 15], [15, 3], [15, 15]] },
    two: { origin: 'corner', stones: [[3, 3]], white: [[15, 15]], seed: [9, 9], eyes: [[3, 15], [15, 3]] },
    three: { origin: 'corner', stones: [[3, 3], [15, 3]], white: [[15, 15]], seed: [9, 9], eyes: [[3, 15]] },
    side: { origin: 'corner', stones: [[3, 3], [15, 3]], white: [[15, 15], [3, 15]], seed: [9, 9] },
    diagonal: { origin: 'corner', stones: [[3, 3], [15, 15]], white: [[3, 15], [15, 3]], seed: [9, 9] }
  },
  demos: [
    { label: '依次展开四角', steps: [
      { shape: 'empty', text: '十九路棋盘开局时四角都是空角。我们用一组星位着法示范双方如何交替在四角落子。' },
      { shape: 'empty', moves: fourCornersLine.slice(0, 1), focusMove: true, text: '第一手黑棋下左上角星位。还有三个空角，接下来轮到白棋。' },
      { shape: 'empty', moves: fourCornersLine.slice(0, 2), focusMove: true, text: '第二手白棋选择右下角星位。接下来黑棋可以观察剩下的空角，也要看全盘。' },
      { shape: 'empty', moves: fourCornersLine.slice(0, 3), focusMove: true, text: '第三手黑棋选择左下角星位，黑棋两子在棋盘左侧的两个角。' },
      { shape: 'empty', moves: fourCornersLine, focusMove: true, text: '第四手白棋选择右上角星位。四角都有棋子，但每一角还需经营，不等于已经围成实地。' }
    ] },
    { label: '寻找剩余空角', steps: [
      { shape: 'one', eyes: true, text: '黑棋在左上角落子后，圈出其余三个空角的星位；白方可从中考虑候选点。' },
      { shape: 'two', eyes: true, text: '假设白棋选择右下角，圈出剩余两个空角的星位。轮到黑方，也可以比较其他着点。' },
      { shape: 'three', eyes: true, text: '假设黑棋选择左下角，右上角是本例唯一没有棋子的角。轮到白方，这里圈出其星位。' },
      { shape: 'empty', moves: fourCornersLine, focusMove: true, text: '白棋在右上角星位落子后，四角都已有棋子。今后还要观察角部安定与全盘大场。' }
    ] },
    { label: '同侧与对角', steps: [
      { shape: 'empty', moves: fourCornersLine.slice(0, 3), focusMove: true, text: '第一种示例：黑棋在左上、左下两个角落子，两个角处在棋盘同一侧。' },
      { shape: 'empty', moves: fourCornersLine, focusMove: true, text: '白棋落在右侧最后一个空角后，双方各在棋盘一侧的两个角落子。这是一种分布，不是已确定的边地。' },
      { shape: 'empty', moves: fourCornersDiagonal.slice(0, 3), focusMove: true, text: '回到开局看另一种示例：黑棋在左上和右下落子，两个角处于对角。白棋第二手选择了右上角。' },
      { shape: 'empty', moves: fourCornersDiagonal, focusMove: true, text: '白棋在左下落子后，双方各有对角分布。两种示例的白棋第二手不同，不能只凭形状断定优劣。' }
    ] },
    { label: '四角之后看什么', steps: [
      { shape: 'side', text: '本例四角各有一子：黑棋在左侧两角，白棋在右侧两角。每颗棋子周围仍可能被对手接近或侵入。' },
      { shape: 'diagonal', text: '换一种分布：黑白分别在对角。两种棋盘都需要结合周围棋子、角部安全和边上的大场判断。' },
      { shape: 'side', text: '四角落子只是布局的开始。实战不必机械走满四角，也不应把边上的潜在空间直接当成确定实地。' }
    ] }
  ],
  practices: [
    { label: '同侧分布：连续四手', shape: 'empty', kind: 'sequence', sequence: fourCornersLine, prompt: '按示例交替完成四个星位：黑左上、白右下、黑左下、白右上。', hints: ['黑棋下左上角星位。', '白棋下右下角星位。', '黑棋下左下角星位。', '白棋下右上角星位。'], success: '四角各有一子；本例黑棋在左侧两角，白棋在右侧两角。' },
    { label: '对角分布：连续四手', shape: 'empty', kind: 'sequence', sequence: fourCornersDiagonal, prompt: '按另一示例交替完成四个星位：黑左上、白右上、黑右下、白左下。', hints: ['黑棋下左上角星位。', '白棋下右上角星位。', '黑棋下右下角星位。', '白棋下左下角星位。'], success: '四角各有一子；本例黑白双方各占一对对角。' },
    { label: '白棋寻找空角', shape: 'one', turn: WHITE, kind: 'place', targets: [[3, 15], [15, 3], [15, 15]], focusMove: true, prompt: '黑棋已在左上角星位。白方请任选其他空角的星位落子。', hint: '还有右上、左下、右下三个空角；本题只选它们的星位。', success: '白棋选了一个空角星位；实战还可考虑其他角部着点。' },
    { label: '黑棋选择剩余空角', shape: 'two', kind: 'place', targets: [[3, 15], [15, 3]], focusMove: true, prompt: '黑左上、白右下，轮到黑方。请任选剩余空角的星位落子。', hint: '右上和左下都是空角，分别寻找它们的星位。', success: '黑棋选了一个剩余空角的星位；另一角也可以作为候选。' },
    { label: '白棋寻找最后空角', shape: 'three', turn: WHITE, kind: 'place', targets: [[3, 15]], focusMove: true, prompt: '黑棋在左上、左下，白棋在右下。白方请下在最后空角的星位。', hint: '观察四角，右上角还没有棋子。', success: '白棋下在右上角星位；四角各有棋子并不等于已围成实地。' },
    { label: '黑棋选择同侧', shape: 'two', kind: 'place', targets: [[3, 15], [15, 3]], focusMove: true, prompt: '黑左上、白右下。黑方请在剩余空角星位落子，使两颗黑棋处于同一侧的两个角。', hint: '右上与左上同在上侧，左下与左上同在左侧。', success: '两颗黑棋位于棋盘同一侧的两个角；还需看白棋如何应对。' }
  ],
  quizzes: [
    { label: '双方轮流落子', shape: 'one', question: '黑棋先在左上角落子后，接下来轮到谁？', answers: ['白方', '黑方'], correct: 0, explanation: '正常对局中黑白双方轮流落子。' },
    { label: '还剩几个空角', shape: 'two', eyes: true, question: '本例黑左上、白右下，还剩几个空角？', answers: ['一个', '两个'], correct: 1, explanation: '右上与左下还没有棋子。' },
    { label: '认识对角', shape: 'diagonal', question: '本例黑棋左上和右下两个角是什么关系？', answers: ['对角', '相邻的两个角'], correct: 0, explanation: '左上和右下是相对的两个角。' },
    { label: '四角与实地', shape: 'side', question: '四角各落一子后，是否已确定四角都是各自实地？', answers: ['是，每个角立刻确定', '不是，角部仍需经营和应对'], correct: 1, explanation: '角部单子不等于已经围成实地，对手仍可能侵入或接近。' },
    { label: '同侧分布', shape: 'side', question: '本例黑棋两个角位于棋盘哪里？', answers: ['左侧的上、下两个角', '右侧的上、下两个角'], correct: 0, explanation: '黑棋分别位于左上和左下。' },
    { label: '如何判断布局', shape: 'diagonal', question: '只看同侧或对角分布，能确定哪一方占优吗？', answers: ['能，只看角的形状就够了', '不能，还要考虑双方着点和全盘'], correct: 1, explanation: '不同着点、后续和全盘配置都会影响判断。' },
    { label: '空角原则', shape: 'three', eyes: true, question: '面对最后一个空角，是否每盘都必须立即占据？', answers: ['不是，还要比较其他急点和大场', '是，任何局面都必须如此'], correct: 0, explanation: '空角通常值得考虑，但布局原则不是无条件的固定次序。' }
  ]
};

const sideDevelopmentLine = [[3, 3], [15, 15], [6, 3], [3, 15], [3, 6]];
const cornerSideCourse = {
  shapes: {
    empty: { origin: 'corner', stones: [], seed: [9, 9] },
    base: { origin: 'corner', stones: [[3, 3]], white: [[15, 15]], seed: [9, 9], eyes: [[6, 3], [3, 6]] },
    extended: { origin: 'corner', stones: [[3, 3], [6, 3]], white: [[15, 15]], seed: [9, 9], eyes: [[12, 15], [15, 12]] }
  },
  demos: [
    { label: '从角部向左边展开', steps: [
      { shape: 'base', text: '十九路棋盘上，黑棋在左上角星位，白棋在右下角星位。轮到黑方，可以考虑向相邻边发展。' },
      { shape: 'base', eyes: true, text: '圈出两个示例候选点：一个朝左边下方，一个朝上边右方。它们不是实战中仅有的选择。' },
      { shape: 'base', moves: [[6, 3]], focusMove: true, text: '示例黑棋向左边下方落子。新棋与角上黑棋之间隔了两个交叉点，这是沿边拆二的一个例子。' },
      { shape: 'base', moves: [[6, 3]], text: '两颗黑棋没有直接连接，边上的空间也没有完全围住；对手还可以接近或侵入。' }
    ] },
    { label: '比较两条边', steps: [
      { shape: 'base', eyes: true, text: '从同一个局面出发，左上角相邻的上边和左边，都可以寻找发展方向。' },
      { shape: 'base', moves: [[6, 3]], focusMove: true, text: '第一种示例：黑棋向左边下方拆二。' },
      { shape: 'base', moves: [[3, 6]], focusMove: true, text: '回到同一局面，第二种示例：黑棋向上边右方拆二，中间同样隔两个交叉点。' },
      { shape: 'base', text: '实际应比较周围棋子、角部安全和其他大场，不是永远固定朝某一边走。' }
    ] },
    { label: '比较远近', steps: [
      { shape: 'base', moves: [[6, 3]], focusMove: true, text: '从相同起点向左边发展，这个示例在两颗黑棋之间留下两个空点。' },
      { shape: 'base', moves: [[9, 3]], focusMove: true, text: '回到相同起点，换一个更远的示例点，两颗黑棋之间留下五个空点，潜在空间更大，间隔也更宽。' },
      { shape: 'base', text: '远近都要结合对手和全盘判断；不能只看潜在空间，也不能保证两子一定安全或连接。' }
    ] },
    { label: '对手可以接近', steps: [
      { shape: 'base', moves: [[6, 3]], focusMove: true, text: '示例黑棋向左边拆二后，轮到白方。边上的潜在空间还没有变成确定实地。' },
      { shape: 'base', moves: [[6, 3], [5, 2]], focusMove: true, text: '假设白棋在黑棋附近落子，尝试接近边上的空间。这手合法，但后续双方仍需判断和应对。' },
      { shape: 'base', moves: [[6, 3], [5, 2]], text: '因此，角部与边上的配合需要继续经营，不能把尚未围住的空间直接算成实地。' }
    ] },
    { label: '双方交替展开', steps: [
      { shape: 'empty', text: '下面用五手示例，观察双方轮流落子，以及黑棋如何从角部向相邻两边发展。' },
      { shape: 'empty', moves: sideDevelopmentLine.slice(0, 1), focusMove: true, text: '第一手，黑棋下左上角星位。' },
      { shape: 'empty', moves: sideDevelopmentLine.slice(0, 2), focusMove: true, text: '第二手，白棋下右下角星位。' },
      { shape: 'empty', moves: sideDevelopmentLine.slice(0, 3), focusMove: true, text: '第三手，黑棋向左边下方拆二。' },
      { shape: 'empty', moves: sideDevelopmentLine.slice(0, 4), focusMove: true, text: '第四手，白棋在右上角落子。这是一种示范，不是白方必须的选择。' },
      { shape: 'empty', moves: sideDevelopmentLine, focusMove: true, text: '第五手，黑棋再向上边右方拆二。两边的空间仍是潜力，并非已经确定的实地。' }
    ] }
  ],
  practices: [
    { label: '连续五手展开', shape: 'empty', kind: 'sequence', sequence: sideDevelopmentLine, prompt: '按示例交替完成五手：黑左上星位、白右下星位、黑向左边拆二、白右上星位、黑向上边拆二。', hints: ['黑棋下左上角 D16 星位。', '白棋下右下角 Q4 星位。', '黑棋从 D16 向左边下方拆二，到 D13。', '白棋下右上角 Q16 星位。', '黑棋从 D16 向上边右方拆二，到 G16。'], success: '本例五手走完，黑棋向两边展开；空间仍需经营。' },
    { label: '两边任选一个拆二', shape: 'base', kind: 'place', targets: [[6, 3], [3, 6]], focusMove: true, prompt: '黑左上、白右下，轮到黑方。请从左上角黑棋沿相邻的左边或上边拆二，中间隔两个空点。', hint: '沿同一条线，从角上黑棋走三个交叉点，向左边下方或上边右方。', success: '黑棋沿相邻的一边拆二；另一边也是本题的答案。' },
    { label: '黑棋向左边拆二', shape: 'base', kind: 'place', targets: [[6, 3]], focusMove: true, prompt: '黑左上、白右下。请让黑方从左上角沿左边向下拆二。', hint: '从 D16 沿左边向下走三个交叉点，落在 D13。', success: '黑棋沿左边拆二；两子之间尚未直接连接。' },
    { label: '黑棋向上边拆二', shape: 'base', kind: 'place', targets: [[3, 6]], focusMove: true, prompt: '黑左上、白右下。请让黑方从左上角沿上边向右拆二。', hint: '从 D16 沿上边向右走三个交叉点，落在 G16。', success: '黑棋沿上边拆二；边上的空间还需经营。' },
    { label: '白棋选择方向', shape: 'extended', turn: WHITE, kind: 'place', targets: [[12, 15], [15, 12]], focusMove: true, prompt: '黑棋已向左边拆二，轮到白方。请从右下角白棋沿相邻的右边或下边拆二。', hint: '从右下角 Q4 向上或向左走三个交叉点，中间各隔两个空点。', success: '白棋沿相邻的一边拆二；实战选择还要看全盘。' },
    { label: '观察较远的点', shape: 'base', kind: 'place', targets: [[9, 3]], focusMove: true, prompt: '黑左上、白右下。请按远近比较示例，让黑棋下在左边 D10。', hint: '在左边找到 D 列与 10 行的交叉点。', success: '这个示例间隔较宽，空间与支援都需结合全盘判断。' },
    { label: '白棋尝试接近', shape: 'extended', turn: WHITE, kind: 'place', targets: [[5, 2]], focusMove: true, prompt: '黑棋向左边拆二后，轮到白方。请按演示让白棋在 C14 接近。', hint: '从上边数六线、左边数三线，找到 C14。', success: '白棋试着接近黑棋附近的空间；双方后续仍需判断。' }
  ],
  quizzes: [
    { label: '什么是拆二', shape: 'base', moves: [[6, 3]], question: '本例左边两颗黑棋之间隔了几个空交叉点？', answers: ['两个', '一个'], correct: 0, explanation: 'D16 和 D13 之间的 D15、D14 都是空点。' },
    { label: '从角部选方向', shape: 'base', eyes: true, question: '左上角的棋子可以考虑朝哪两条相邻边发展？', answers: ['只看右边与下边', '上边和左边'], correct: 1, explanation: '左上角与上边、左边相邻，具体方向还要看局面。' },
    { label: '棋子是否连接', shape: 'base', moves: [[6, 3]], question: '本例角部黑棋与左边黑棋是否已经直接连接？', answers: ['没有，中间还有空点', '已经直接相连'], correct: 0, explanation: '两子之间隔着空点，还不能当作直接连接的棋串。' },
    { label: '框架与实地', shape: 'base', moves: [[6, 3]], question: '本例边上空间能否立即全部算作黑方实地？', answers: ['可以，一落子就确定', '不能，对方仍可能接近或侵入'], correct: 1, explanation: '边上的空间只是潜力，还需双方继续行棋。' },
    { label: '远近比较', shape: 'base', moves: [[9, 3]], question: '本例较远的边线落点，和较近的示例相比有什么变化？', answers: ['间隔更宽，潜在空间更大，也要考虑支援', '棋子已经自动连接'], correct: 0, explanation: '间隔变宽可能扩大潜在空间，但也要考虑对手和棋子支援。' },
    { label: '怎样选择方向', shape: 'base', question: '角部向边上发展时，是否每盘都应选择同一个点？', answers: ['是，固定坐标永远最好', '不是，要看双方棋子和全盘'], correct: 1, explanation: '方向、远近和其他大场都需要结合当前局面。' },
    { label: '对手接近之后', shape: 'base', moves: [[6, 3], [5, 2]], question: '示例中白棋接近后，双方接下来应该怎样判断？', answers: ['观察棋子安全和全盘，继续应对', '认为边上已经全部是黑方实地'], correct: 0, explanation: '白棋已经接近，双方都需继续观察与应对。' }
  ]
};

const lineStudySequence = [[3, 3], [15, 15], [9, 2], [9, 15]];
const lineStudyCourse = {
  shapes: {
    empty: { origin: 'corner', stones: [], seed: [9, 9] },
    first: { origin: 'corner', stones: [], seed: [9, 9], eyes: [[9, 0]] },
    second: { origin: 'corner', stones: [], seed: [9, 9], eyes: [[9, 1]] },
    third: { origin: 'corner', stones: [], seed: [9, 9], eyes: [[9, 2]] },
    fourth: { origin: 'corner', stones: [], seed: [9, 9], eyes: [[9, 3]] },
    leftThird: { origin: 'corner', stones: [], seed: [9, 9], eyes: [[6, 2], [7, 2], [8, 2], [9, 2], [10, 2], [11, 2], [12, 2]] },
    leftFourth: { origin: 'corner', stones: [], seed: [9, 9], eyes: [[6, 3], [7, 3], [8, 3], [9, 3], [10, 3], [11, 3], [12, 3]] },
    top: { origin: 'corner', stones: [], seed: [9, 9], eyes: [[2, 9], [3, 9]] },
    corner: { origin: 'corner', stones: [], seed: [9, 9], eyes: [[2, 3]] },
    base: { origin: 'corner', stones: [[3, 3]], white: [[15, 15]], seed: [9, 9], eyes: [[9, 2], [9, 3]] },
    whiteTurn: { origin: 'corner', stones: [[3, 3], [9, 3]], white: [[15, 15]], seed: [9, 9], eyes: [[9, 16], [9, 15]] }
  },
  demos: [
    { label: '从边上数线', steps: [
      { shape: 'first', eyes: true, text: '十九路棋盘上，先看左边中段。从最外侧的边线开始数，圈出的位置在一线。' },
      { shape: 'second', eyes: true, text: '向棋盘中间移一条线，这是从左边数的二线。' },
      { shape: 'third', eyes: true, text: '再向里一条，这是左边三线上的一个交叉点。数线时要把最外面的边线算作第一线。' },
      { shape: 'fourth', eyes: true, text: '继续向里一条，这是左边四线上的一个交叉点。三线比四线更靠近左边。' }
    ] },
    { label: '观察三线和四线', steps: [
      { shape: 'leftThird', eyes: true, text: '圈出左边三线中段的一些交叉点；它们都从左边数第三线。' },
      { shape: 'leftFourth', eyes: true, text: '再看左边四线中段的一些交叉点；它们比刚才的三线更靠近棋盘中间。' },
      { shape: 'top', eyes: true, text: '换到上边，同样从最外侧开始数。圈出的两个点分别在上边三线和四线。' },
      { shape: 'corner', eyes: true, text: '在左上角，这个小目从上边数是三线，从左边数是四线。数线时要说清楚是从哪条边数。' }
    ] },
    { label: '同一局面比较', steps: [
      { shape: 'base', eyes: true, text: '黑棋在左上角，白棋在右下角，轮到黑方。圈出左边三线与四线上的两个示例点。' },
      { shape: 'base', moves: [[9, 2]], focusMove: true, text: '第一种示例：黑棋下左边三线。相对靠近边线，通常较重视争取实地，但此处还没有确定实地。' },
      { shape: 'base', moves: [[9, 3]], focusMove: true, text: '回到同一局面，黑棋改下左边四线。相对靠外，通常较重视向中腹发展的影响力。' },
      { shape: 'base', text: '三线偏实地、四线偏外势只是入门的观察角度。两手都要看对方应对、棋子安全和全盘。' }
    ] },
    { label: '四线不是实地', steps: [
      { shape: 'base', moves: [[9, 3]], focusMove: true, text: '示例黑棋在左边四线落子。它可能影响边上与中腹，但影响力不等于已围成的地盘。' },
      { shape: 'base', moves: [[9, 3], [9, 2]], focusMove: true, text: '假设白棋在相邻三线落子，试着接近。这个示例说明对手仍能行动，不代表白棋一定安全或这手最好。' },
      { shape: 'base', moves: [[9, 3], [9, 2]], text: '黑白双方后续怎样发展，要结合整盘判断；不能只看一颗棋离边线多远。' }
    ] },
    { label: '双方选择不同线', steps: [
      { shape: 'empty', text: '下面用四手十九路示例，观察双方轮流落子，并分别选择左边三线与右边四线。' },
      { shape: 'empty', moves: lineStudySequence.slice(0, 1), focusMove: true, text: '第一手，黑棋下左上角星位。' },
      { shape: 'empty', moves: lineStudySequence.slice(0, 2), focusMove: true, text: '第二手，白棋下右下角星位。' },
      { shape: 'empty', moves: lineStudySequence.slice(0, 3), focusMove: true, text: '第三手，黑棋在左边三线落子，示范一种偏向争取实地的选择。' },
      { shape: 'empty', moves: lineStudySequence, focusMove: true, text: '第四手，白棋在右边四线落子，示范一种偏向外侧发展的选择。双方仍需继续经营，这不是固定开局。' }
    ] }
  ],
  practices: [
    { label: '四手认识不同线', shape: 'empty', kind: 'sequence', sequence: lineStudySequence, prompt: '按示例交替落子：黑 D16、白 Q4、黑左边三线 C10、白右边四线 Q10。', hints: ['黑棋下左上角 D16 星位。', '白棋下右下角 Q4 星位。', '黑棋在左边三线 C10 落子。', '白棋在右边四线 Q10 落子。'], success: '本例黑棋选左边三线，白棋选右边四线；双方都还要继续经营。' },
    { label: '左边三线 C10', shape: 'base', kind: 'place', targets: [[9, 2]], focusMove: true, prompt: '黑左上、白右下。黑方请在左边三线 C10 落子。', hint: '在第 10 行，从左边数第三线。', success: 'C10 在左边三线；一颗棋还不能确定实地。' },
    { label: '左边四线 D10', shape: 'base', kind: 'place', targets: [[9, 3]], focusMove: true, prompt: '黑左上、白右下。黑方请在左边四线 D10 落子。', hint: '在第 10 行，从左边数第四线。', success: 'D10 在左边四线；它的外侧影响仍要看后续。' },
    { label: '找左边三线', shape: 'base', kind: 'place', targets: [[8, 2], [9, 2], [10, 2]], focusMove: true, prompt: '黑方请选择左边三线在第 9、10 或 11 行的一个空点落子。', hint: '从左边数第三线是 C 列，再找第 9、10 或 11 行。', success: '这是指定范围内的左边三线；本题三个位置都可以。' },
    { label: '找左边四线', shape: 'base', kind: 'place', targets: [[8, 3], [9, 3], [10, 3]], focusMove: true, prompt: '黑方请选择左边四线在第 9、10 或 11 行的一个空点落子。', hint: '从左边数第四线是 D 列，再找第 9、10 或 11 行。', success: '这是指定范围内的左边四线；本题三个位置都可以。' },
    { label: '从上边数三线', shape: 'base', kind: 'place', targets: [[2, 9]], focusMove: true, prompt: '黑方请在 K 列从上边数第三线落子。', hint: '最上边是第 19 行，向下数第三线是第 17 行。', success: 'K17 在上边三线。' },
    { label: '从上边数四线', shape: 'base', kind: 'place', targets: [[3, 9]], focusMove: true, prompt: '黑方请在 K 列从上边数第四线落子。', hint: '最上边是第 19 行，向下数第四线是第 16 行。', success: 'K16 在上边四线。' },
    { label: '白棋找右边三线', shape: 'whiteTurn', turn: WHITE, kind: 'place', targets: [[9, 16]], focusMove: true, prompt: '黑棋已在左边四线落子。白方请在第 10 行从右边数第三线落子。', hint: '从右边 T 列开始数：T 是一线，S 是二线，R 是三线。', success: '白棋下在右边三线 R10。' },
    { label: '白棋找右边四线', shape: 'whiteTurn', turn: WHITE, kind: 'place', targets: [[9, 15]], focusMove: true, prompt: '黑棋已在左边四线落子。白方请在第 10 行从右边数第四线落子。', hint: '从右边 T 列开始数，第四线是 Q 列。', success: '白棋下在右边四线 Q10。' }
  ],
  quizzes: [
    { label: '从哪里开始数', shape: 'third', eyes: true, question: '从左边数线时，最外侧的边线算第几线？', answers: ['第一线', '第零线'], correct: 0, explanation: '边线自身算第一线，再向中间依次数。' },
    { label: '三线的位置', shape: 'base', eyes: true, question: '从左边数，三线和四线哪条更靠近左边？', answers: ['四线', '三线'], correct: 1, explanation: '从边线向里数，三线先于四线。' },
    { label: '三线的侧重', shape: 'base', moves: [[9, 2]], question: '与相邻四线相比，三线通常更侧重什么？', answers: ['争取实地', '直接确定全部外势'], correct: 0, explanation: '三线较靠近边线，通常较重视争取实地，但还需要经营。' },
    { label: '四线的侧重', shape: 'base', moves: [[9, 3]], question: '与相邻三线相比，四线通常更侧重什么？', answers: ['已经确定的实地', '向外发展和影响力'], correct: 1, explanation: '四线通常较重视外侧发展，但外势不等于已围成的实地。' },
    { label: '角部数线', shape: 'corner', eyes: true, question: '圈出的左上角 D17，从上边和左边分别数是几线？', answers: ['上边三线、左边四线', '上边四线、左边三线'], correct: 0, explanation: 'D17 距上边三线、距左边四线，数线要说明参照的边。' },
    { label: '落子与地盘', shape: 'base', moves: [[9, 2]], question: '黑棋下在三线后，附近是否立刻都成为黑方实地？', answers: ['是，不需要后续', '不是，仍要看对手和后续'], correct: 1, explanation: '一颗棋并未围住附近所有空点，对手仍可应对。' },
    { label: '如何选择', shape: 'base', question: '实战怎样在三线和四线之间选择？', answers: ['结合双方棋子、目标和全盘', '任何局面都只下同一条线'], correct: 0, explanation: '入门侧重只是参考，具体选择应看当前局面。' }
  ]
};

const territoryStones = [[0, 1], [0, 3], [1, 0], [1, 1], [1, 2], [1, 3], [2, 0], [2, 1], [2, 2], [2, 3]];
const influenceLine = [[3, 3], [15, 15], [9, 3], [9, 6]];
const influenceTerritoryCourse = {
  shapes: {
    empty: { origin: 'corner', stones: [], seed: [9, 9] },
    open: { origin: 'corner', stones: territoryStones.filter(([row, col]) => row !== 0 || col !== 3), seed: [1, 1], eyes: [[0, 0], [0, 2]] },
    territory: { origin: 'corner', stones: territoryStones, seed: [1, 1], eyes: [[0, 0], [0, 2]] },
    side: { origin: 'corner', stones: [[3, 3], [9, 3], [15, 3]], white: [[3, 15], [15, 15]], seed: [9, 9], eyes: [[9, 6]] },
    wall: { origin: 'corner', stones: [[5, 5], [6, 5], [7, 5], [8, 5], [9, 5]], white: [[3, 15], [15, 15]], seed: [5, 5], eyes: [[7, 6]] }
  },
  demos: [
    { label: '认识确定的空点', steps: [
      { shape: 'territory', eyes: true, text: '十九路棋盘上，左上角圈出的两个空点被同一串黑棋和棋盘边界围住。' },
      { shape: 'territory', eyes: true, text: '这串黑棋有两只分开的真眼。在当前局面白棋下入任一眼点都无气且不能提子，黑棋在此局部有活棋的基础。' },
      { shape: 'territory', eyes: true, text: '如果终局确认这些点属于活着的黑棋且没有特殊争议，它们可作为黑方的地。数目时仍要按照所用规则和终局状态计算。' }
    ] },
    { label: '先检查边界', steps: [
      { shape: 'open', eyes: true, text: '左上角有两个圈出的空点。右边空点旁还有一个缺口，不能只看它靠近黑棋就断定已被围住。' },
      { shape: 'open', moves: [[0, 3]], eyes: true, text: '假设轮到黑方，黑棋补上上边缺口。现在两个空点分别被黑棋和棋盘边界围住，形成两只真眼。' },
      { shape: 'open', moves: [[0, 3]], eyes: true, text: '白棋现在不能直接下入这两个眼点；终局计地还应确认整盘状态。补棋只是本例示范，不代表所有局面都必须如此。' }
    ] },
    { label: '认识外势', steps: [
      { shape: 'wall', text: '圈出的黑棋连成一面厚墙，可以向周围产生影响，也可能帮助以后向外发展。' },
      { shape: 'wall', eyes: true, text: '墙外被圈出的空点还没有被黑棋围住，不能因为靠近黑棋就直接算成实地。轮到白方时可以检查这里能否下子。' },
      { shape: 'wall', turn: WHITE, moves: [[7, 6]], focusMove: true, text: '假设白棋在墙旁这个空点落子，这手在本局面合法。它只是演示对手可以行动，不代表白棋安全或这手最好。' }
    ] },
    { label: '边线框架与侵入', steps: [
      { shape: 'side', text: '黑棋在左侧有三颗分散的棋子。它们之间的空间可以作为潜在框架观察，但黑棋尚未把这些空点都围住。' },
      { shape: 'side', eyes: true, text: '轮到白方，圈出的空点仍可尝试落子。黑方不能直接把整个框架当作已经确定的地。' },
      { shape: 'side', turn: WHITE, moves: [[9, 6]], focusMove: true, text: '白棋在这个示例点落子是合法的。后续可能有侵入、消减或其他变化，双方仍要应对。' }
    ] },
    { label: '同盘观察变化', steps: [
      { shape: 'empty', text: '从空棋盘开始，用四手示例观察黑棋的边线着点和白棋的接近。' },
      { shape: 'empty', moves: influenceLine.slice(0, 1), focusMove: true, text: '第一手，黑棋下左上角星位。' },
      { shape: 'empty', moves: influenceLine.slice(0, 2), focusMove: true, text: '第二手，白棋下右下角星位。' },
      { shape: 'empty', moves: influenceLine.slice(0, 3), focusMove: true, text: '第三手，黑棋在左边较远处落子，形成一个尚未封闭的潜在框架。' },
      { shape: 'empty', moves: influenceLine, focusMove: true, text: '第四手，白棋在黑棋附近落子。这个例子不是推荐固定次序，而是提醒我们框架中的空间仍需争夺。' }
    ] }
  ],
  practices: [
    { label: '找黑棋的两只眼', shape: 'territory', kind: 'eyes', prompt: '教学局面中，请依次点击黑棋与棋盘边界围住的两个独立眼点，不需落子。', hint: '观察左上角第一行，两处被黑棋和棋盘边界围住的空点。' },
    { label: '白棋试下眼点', shape: 'territory', kind: 'probe', prompt: '依次点击本例黑棋的两个眼点，观察白棋能否直接下入；这不是实际落子。', hint: '找左上角第一行的两只独立眼，观察白棋是否有气或能提子。' },
    { label: '黑棋补上缺口', shape: 'open', kind: 'place', targets: [[0, 3]], focusMove: true, prompt: '在教学局面中，黑方请补上上边的缺口，让 A19 与 C19 都成为被围住的眼点。', hint: 'C19 右边紧邻的 D19 仍是空点。', success: '黑棋补上缺口，两个点成为同一串黑棋的两只真眼。' },
    { label: '白棋尝试接近', shape: 'side', turn: WHITE, kind: 'place', targets: [[9, 6]], focusMove: true, prompt: '黑棋在左边形成尚未封闭的框架。按示例让白方在 G10 落子。', hint: '找到 G 列与第 10 行的交叉点。', success: '白棋在框架附近合法落子；这不保证白棋安全或这手最好。' },
    { label: '白棋靠近厚墙', shape: 'wall', turn: WHITE, kind: 'place', targets: [[7, 6]], focusMove: true, prompt: '黑棋形成厚墙。按示例让白方在墙旁 G12 落子。', hint: '找到墙上 F12 右边紧邻的空点。', success: '白棋在墙旁合法落子；外势不能直接算作已围住的实地。' },
    { label: '框架附近任选一点', shape: 'side', turn: WHITE, kind: 'place', targets: [[9, 4], [9, 5], [9, 6]], focusMove: true, prompt: '白方请在 E10、F10、G10 中任选一个空点落子，观察这些位置并非已封闭的地。', hint: '黑棋 D10 右侧的 E10、F10、G10 都是本题候选。', success: '这个空点在本局面可合法落子；落子合法不等于一定好或安全。' },
    { label: '交替观察框架', shape: 'empty', kind: 'sequence', sequence: influenceLine, prompt: '按示例交替完成四手：黑 D16、白 Q4、黑 D10、白 G10。', hints: ['黑棋下左上角 D16 星位。', '白棋下右下角 Q4 星位。', '黑棋在左边 D10 落子。', '白棋在黑棋附近 G10 落子。'], success: '白棋合法接近了黑棋的潜在框架；后续仍需要双方应对。' }
  ],
  quizzes: [
    { label: '什么是外势', shape: 'wall', question: '本例黑棋厚墙的外势，主要指什么？', answers: ['向周围的影响与发展潜力', '墙外所有空点已确定为黑地'], correct: 0, explanation: '外势是影响与潜力，不等同于已经确定的实地。' },
    { label: '框架是否已成地', shape: 'side', question: '本例左边尚未封闭的框架能全部直接算成黑地吗？', answers: ['能，只要离黑棋近就行', '不能，对手仍可能接近或侵入'], correct: 1, explanation: '空间是否成为实地要看边界、棋子死活和后续。' },
    { label: '两只真眼', shape: 'territory', eyes: true, question: '本例两只眼所属的黑棋，局部有怎样的状态？', answers: ['同一串黑棋有两只真眼，具有活棋基础', '两处空点都已被白棋占住'], correct: 0, explanation: '同一串黑棋围住两只独立真眼，白棋不能直接下入。' },
    { label: '缺口与地盘', shape: 'open', eyes: true, question: '本例右边圈出的空点旁有缺口，能否只因靠近黑棋就认定是地？', answers: ['能，靠近黑棋就自动成为地', '不能，还要检查边界和后续'], correct: 1, explanation: '右边眼点仍与缺口相通，要先检查双方能否进入及后续。' },
    { label: '棋盘边界', shape: 'territory', eyes: true, question: '围住本例角部两个眼点的边界包括什么？', answers: ['黑棋和棋盘边界', '只有离得较远的白棋'], correct: 0, explanation: '眼点靠近棋盘上边，黑棋与棋盘边界共同围住它们。' },
    { label: '外势和目数', shape: 'wall', question: '是否可以把厚墙周围的空点都立刻数作黑方目数？', answers: ['可以，外势等同于确定实地', '不可以，还要看对手和后续'], correct: 1, explanation: '势力并不是已经确认的空点，不能直接转换为目数。' },
    { label: '实战判断', shape: 'side', question: '比较实地和外势时，还需要看什么？', answers: ['棋子安全、后续和全盘配置', '只看哪方落子比较靠外'], correct: 0, explanation: '两者都需要结合棋子死活、对手的选择和全盘。' }
  ]
};

// Position after move 174 of https://online-go.com/game/28334440.
const weakGame = {
  origin: 'corner',
  stones: [[1,10],[1,13],[1,14],[2,10],[2,14],[2,15],[3,3],[3,10],[3,15],[3,17],[4,7],[4,9],[4,11],[5,7],[5,8],[5,10],[6,4],[6,5],[6,6],[6,8],[6,9],[6,11],[7,2],[7,3],[7,4],[7,6],[7,7],[7,9],[7,10],[7,11],[7,12],[7,18],[8,2],[8,4],[8,6],[8,10],[8,16],[9,2],[9,4],[9,14],[11,11],[11,12],[11,13],[11,14],[12,5],[12,7],[12,9],[12,10],[12,13],[12,15],[12,16],[13,2],[13,5],[13,6],[13,7],[13,8],[14,1],[14,2],[14,7],[14,9],[14,10],[14,11],[15,2],[15,3],[15,7],[15,12],[15,14],[15,15],[16,4],[16,5],[16,7],[16,13],[17,6],[18,5]],
  white: [[1,12],[1,15],[1,16],[2,11],[2,13],[2,16],[3,9],[3,11],[3,12],[3,13],[3,14],[3,16],[4,12],[4,13],[4,14],[4,15],[4,17],[4,18],[5,11],[5,12],[5,14],[5,15],[5,16],[6,12],[6,15],[6,17],[6,18],[7,5],[7,8],[7,13],[7,16],[8,3],[8,5],[8,7],[8,8],[8,9],[8,11],[8,12],[9,3],[9,5],[9,9],[9,10],[10,2],[10,3],[10,4],[10,5],[10,14],[11,3],[11,5],[11,6],[11,7],[11,8],[11,15],[12,2],[12,4],[12,6],[12,8],[12,11],[12,12],[12,14],[13,1],[13,3],[13,4],[13,9],[13,10],[13,11],[13,12],[13,13],[13,14],[13,15],[14,3],[14,4],[14,6],[14,12],[14,13],[14,14],[15,4],[15,5],[15,6],[15,13],[16,6]],
  seed: [13, 9]
};
const weakThreat = [[11, 10], [13, 16]];
const weakStudyCourse = {
  shapes: {
    white: weakGame,
    black: { ...weakGame, seed: [12, 9] },
    upper: { ...weakGame, seed: [9, 9] }
  },
  demos: [
    { label: '先看全盘', steps: [
      { shape: 'white', turn: WHITE, text: '这是十九路真实对局第174手后的全盘局面，轮到白方。开局已经过去，双方在多处交战。先看整盘，再观察圈出的下方白棋。' },
      { shape: 'white', turn: WHITE, liberties: true, text: '圈出的十四颗白棋直接相连，目前只有两口气。它们被黑棋包围，要留意出路和旁边黑棋的弱点。气少是警报，不等于已经死了。' },
      { shape: 'black', turn: WHITE, liberties: true, text: '再看白棋左上方的两颗黑棋：它们也只有两口气。双方都有危险，不能只盯着自己的一块棋。' },
      { shape: 'upper', turn: WHITE, liberties: true, text: '对比上方圈出的白棋串：它有五口气，周围仍有空间。气数只是线索，判断强弱还要看眼位、连接、出路和先后手。' }
    ] },
    { label: '实战：双方被打吃', steps: [
      { shape: 'black', turn: WHITE, liberties: true, text: '回到第174手后。白方先观察两颗黑棋的两口气，以及它们旁边自身的十四颗白棋。' },
      { shape: 'black', turn: WHITE, moves: [[11, 10]], focusMove: true, liberties: true, text: '实战第175手白棋下L8，黑棋只剩K8一口气，被打吃。' },
      { shape: 'white', turn: WHITE, moves: weakThreat, focusMove: true, liberties: true, text: '第176手黑棋下R6，十四颗白棋也只剩Q5一口气。现在轮到白方，双方都处在紧急状态。' }
    ] },
    { label: '比较两种应对', steps: [
      { shape: 'white', turn: WHITE, moves: weakThreat, liberties: true, text: '这是第176手后的局面。白棋大串和左上两颗黑棋各剩一口气。白方必须同时观察双方。' },
      { shape: 'white', turn: WHITE, moves: [...weakThreat, [11, 9]], focusMove: true, liberties: true, text: '教学变化：白棋下K8，提掉两颗黑棋。白棋大串因此多出气，暂时摆脱打吃，但还不能断言已经安全。' },
      { shape: 'white', turn: WHITE, moves: [...weakThreat, [14, 16]], focusMove: true, liberties: true, text: '回到同一局面。实战白棋第177手下R5，大串仍只剩Q5一口气。' },
      { shape: 'black', turn: WHITE, moves: [...weakThreat, [14, 16], [14, 15]], focusMove: true, text: '实战第178手黑棋下Q5，提掉十四颗白棋。这个结果展示了忽略双方弱棋的风险，并不代表每一局都只有一种选择。' }
    ] },
    { label: '气之外还要看什么', steps: [
      { shape: 'white', turn: WHITE, liberties: true, text: '回到第174手后。白棋大串虽然有十四子，但眼位和出路受到周围黑棋限制，不能因为棋子多就认为安全。' },
      { shape: 'black', turn: WHITE, liberties: true, text: '旁边黑棋也没有完全安定。白棋可以利用对方的弱点争取自己的空间，这就是要同时检查双方的原因。' },
      { shape: 'upper', turn: WHITE, text: '实战中还要比较其他棋块、可能的连接、做眼空间与行棋先后。本局只是一个例子，不要把气数当成通用的死活判定。' }
    ] }
  ],
  practices: [
    { label: '发现白棋危险', shape: 'white', turn: WHITE, kind: 'identify', prompt: '第174手后，点击下方被黑棋包围、需要留意的十四子白棋串中的任意一子，不落子。', hint: '从K6向右观察相连的白棋。', success: '这串白棋只有两口气，还要检查出路和双方应对。' },
    { label: '发现黑棋危险', shape: 'black', turn: WHITE, kind: 'identify', prompt: '同一局面，点击白棋左上方需要留意的两子黑棋串中的任意一子，不落子。', hint: '观察K7和L7两颗相连的黑棋。', success: '这两颗黑棋也只有两口气，攻击时仍要看自己的安全。' },
    { label: '白棋的气在哪里', shape: 'white', turn: WHITE, kind: 'liberties', prompt: '第174手后，依次点击圈出白棋串的两口气，不落子。', hint: '沿白棋串外围观察右侧Q5和R6。' },
    { label: '黑棋的气在哪里', shape: 'black', turn: WHITE, kind: 'liberties', prompt: '同一局面，依次点击圈出两子黑棋的两口气，不落子。', hint: '两口气都在这两颗黑棋上方。' },
    { label: '双方危险变化', shape: 'white', turn: WHITE, kind: 'sequence', sequence: weakThreat, prompt: '按实战复盘：白L8打吃黑棋，黑R6打吃白棋。', hints: ['白棋下L8，紧邻两子黑棋的上方。', '黑棋下R6，占住白棋右侧的一口气。'], success: '双方棋串都只剩一口气；下一手要比较双方。' },
    { label: '白棋寻找应对', shape: 'white', turn: WHITE, moves: weakThreat, kind: 'place', targets: [[11, 9]], focusMove: true, prompt: '第176手后白方行棋。请下K8，尝试提掉两颗黑棋，观察白棋大串的气。', hint: '两颗黑棋只剩K8一口气。', success: '白K8提掉两颗黑棋，大串暂时增加到三口气；后续仍需判断。' }
  ],
  quizzes: [
    { label: '先看哪一方', shape: 'white', turn: WHITE, question: '下方白棋危险时，为什么还要观察旁边的黑棋？', answers: ['黑棋也可能有弱点，影响白棋的应对', '只要看白棋的子数即可'], correct: 0, explanation: '本局两子黑棋同样气紧，可以影响白棋的选择。' },
    { label: '棋子多就安全吗', shape: 'white', turn: WHITE, liberties: true, question: '圈出的白棋有十四子，能否仅凭子多认定安全？', answers: ['能，棋子多就一定活', '不能，还要看气、眼位和出路'], correct: 1, explanation: '本例白棋虽多，当前只有两口气。' },
    { label: '双方同时被打吃', shape: 'black', turn: WHITE, moves: weakThreat, liberties: true, question: '第176手后，圈出的两颗黑棋和旁边的白棋大串各剩几口气？', answers: ['各一口气', '黑棋一口，白棋已有两眼'], correct: 0, explanation: '黑棋剩K8，白棋大串剩Q5；双方都需要关注。' },
    { label: '提子与逃生', shape: 'white', turn: WHITE, moves: weakThreat, question: '白方下K8提掉两颗黑棋后，白棋大串怎样变化？', answers: ['立即确定为活棋', '暂时增加气，仍要继续判断'], correct: 1, explanation: '提子让白棋获得更多气，但后续安全仍需计算。' },
    { label: '先后手', shape: 'white', turn: WHITE, moves: weakThreat, question: '第176手后轮到谁先应对？', answers: ['白方', '黑方'], correct: 0, explanation: '第176手是黑棋R6，接下来轮到白棋。' },
    { label: '弱棋不等于死棋', shape: 'upper', turn: WHITE, question: '判断一块棋是否薄弱，除气数外还应看什么？', answers: ['只看棋子的颜色', '眼位、连接、出路、周围棋子和先后手'], correct: 1, explanation: '气数是线索，棋块强弱要结合全盘与后续变化。' }
  ]
};

// Reconstruct the same game at move 160, before the next fourteen moves and two captures.
const attackRemovedBlack = new Set(['15,14', '16,13', '12,15', '11,14', '12,16', '11,12', '11,11']);
const attackRemovedWhite = new Set(['14,14', '15,13', '14,13', '13,15', '13,14', '11,15', '10,14']);
const attackGame = {
  origin: 'corner',
  stones: [...weakGame.stones.filter(([row, col]) => !attackRemovedBlack.has(`${row},${col}`)), [14, 13], [13, 14]],
  white: weakGame.white.filter(([row, col]) => !attackRemovedWhite.has(`${row},${col}`)),
  seed: [14, 13]
};
const attackAtari = [[14, 14]];
const attackCounter = [...attackAtari, [15, 14]];
const attackCapture = [...attackCounter, [15, 13]];
const attackConnect = [...attackCapture, [16, 13], [14, 13]];
const attackJoined = [...attackConnect, [12, 15], [13, 15], [11, 14], [13, 14]];
const attackPressure = [...attackJoined, [12, 16], [11, 15], [11, 12]];
const attackTightened = [...attackPressure, [10, 14], [11, 11]];
const attackBothAtari = [...attackTightened, [11, 10], [13, 16]];

const attackStudyCourse = {
  shapes: {
    left: attackGame,
    right: { ...attackGame, seed: [13, 14] },
    whiteStone: { ...attackGame, seed: [14, 14] },
    whiteGroup: { ...attackGame, seed: [13, 9] },
    blackGroup: { ...attackGame, seed: [12, 9] }
  },
  demos: [
    { label: '一手同时紧气', steps: [
      { shape: 'left', turn: WHITE, liberties: true, text: '这是十九路真实对局第160手后的全盘局面，轮到白方。圈出的O5黑棋只有两口气，在下方的战斗中需要留意。' },
      { shape: 'right', turn: WHITE, liberties: true, text: '再看P6黑棋，也只有两口气。观察两颗黑棋共同相邻的P5空点。' },
      { shape: 'left', turn: WHITE, moves: attackAtari, focusMove: true, liberties: true, text: '实战白棋第161手下P5，O5黑棋只剩O4一口气，被打吃。' },
      { shape: 'right', turn: WHITE, moves: attackAtari, liberties: true, text: '同一手也让P6黑棋只剩Q6一口气。白棋同时攻击两处，但还要看黑棋怎样反击。' }
    ] },
    { label: '对手也会反击', steps: [
      { shape: 'whiteStone', turn: WHITE, moves: attackAtari, liberties: true, text: '白P5打吃两颗黑棋后，看看刚下的白棋自己：它还有P4和Q5两口气。' },
      { shape: 'whiteStone', turn: WHITE, moves: attackCounter, focusMove: true, liberties: true, text: '实战黑棋第162手下P4，反过来打吃P5白棋。白棋只剩Q5一口气，进攻方也可能受到威胁。' },
      { shape: 'whiteGroup', turn: WHITE, moves: attackCapture, focusMove: true, liberties: true, text: '第163手白棋下O4，提掉O5黑棋。圈出的下方白棋串多了一口气；P5白棋也因此多了气。' },
      { shape: 'whiteGroup', turn: WHITE, moves: attackConnect, focusMove: true, liberties: true, text: '实战黑O3后，白棋下O5，把P5白棋连入下方棋串。攻击、提子与连接先后发生，但白棋仍需继续留意。' }
    ] },
    { label: '紧气与出路', steps: [
      { shape: 'whiteGroup', turn: WHITE, moves: attackJoined, liberties: true, text: '继续到第169手：白棋连成十四子，暂时有四口气。黑方仍可从周围继续施压。' },
      { shape: 'whiteGroup', turn: WHITE, moves: attackPressure, focusMove: true, liberties: true, text: '经过黑R7、白Q8，黑棋第172手下N8，白棋大串剩三口气。圈出的仍是白棋，不是刚下的黑棋。' },
      { shape: 'whiteGroup', turn: WHITE, moves: attackTightened, focusMove: true, liberties: true, text: '白P9后，黑棋第174手下M8，白棋只剩Q5和R6两口气。连续紧气缩小了白棋的选择。' },
      { shape: 'whiteGroup', turn: WHITE, moves: attackBothAtari, focusMove: true, liberties: true, text: '白L8打吃两颗黑棋，黑R6再打吃白棋大串。双方各有棋被打吃；接下来必须同时计算两边。' }
    ] },
    { label: '攻击也要看自身', steps: [
      { shape: 'blackGroup', turn: WHITE, moves: attackBothAtari, liberties: true, text: '第176手后，两颗黑棋只剩K8一口气。虽然黑棋刚打吃了白棋，自身也面临被提的危险。' },
      { shape: 'whiteGroup', turn: WHITE, moves: [...attackBothAtari, [11, 9]], focusMove: true, liberties: true, text: '教学变化：白K8提掉两颗黑棋，白棋大串暂时增加到三口气。黑棋的攻击并不保证一定吃到白棋。' },
      { shape: 'whiteGroup', turn: WHITE, moves: [...attackBothAtari, [14, 16]], focusMove: true, liberties: true, text: '回到实战，白棋第177手下R5，没有解除大串的打吃。' },
      { shape: 'blackGroup', turn: WHITE, moves: [...attackBothAtari, [14, 16], [14, 15]], focusMove: true, text: '黑棋第178手下Q5，提掉十四子。这是实战结果，不代表白棋不能选择其他应对。' }
    ] }
  ],
  practices: [
    { label: '找共同紧气点', shape: 'left', turn: WHITE, kind: 'place', targets: [[14, 14]], focusMove: true, prompt: '第160手后白方行棋。按实战在P5落子，同时打吃O5和P6两颗黑棋。', hint: 'P5同时紧邻O5和P6。', success: '白P5使两颗黑棋各剩一口气；还要检查白棋自身的气。' },
    { label: '找O5黑棋的气', shape: 'left', turn: WHITE, kind: 'liberties', prompt: '第160手后，点击圈出的O5黑棋的两口气，不落子。', hint: 'O5下方和右方各有一口气。' },
    { label: '找P6黑棋的气', shape: 'right', turn: WHITE, kind: 'liberties', prompt: '同一局面，点击圈出的P6黑棋的两口气，不落子。', hint: 'P6下方和右方各有一口气。' },
    { label: '复盘攻防三手', shape: 'left', turn: WHITE, kind: 'sequence', sequence: attackCapture, prompt: '依次复盘白P5、黑P4、白O4，观察打吃、反打吃和提子。', hints: ['白P5同时紧两颗黑棋的气。', '黑P4反过来打吃P5白棋。', '白O4提掉O5黑棋。'], success: '白棋提掉一子并获得气，但黑棋仍有后续选择。' },
    { label: '反打吃后的应对', shape: 'whiteStone', turn: WHITE, moves: attackCounter, kind: 'place', targets: [[15, 13]], focusMove: true, prompt: '黑P4反打吃后，轮到白方。按实战下O4提掉O5黑棋。', hint: 'O5黑棋只剩下方O4一口气。', success: '白O4提掉黑棋，使P5白棋增加气；这不是对所有局面的固定答案。' },
    { label: '寻找白棋的反击', shape: 'blackGroup', turn: WHITE, moves: attackBothAtari, kind: 'place', targets: [[11, 9]], focusMove: true, prompt: '第176手后双方都有棋被打吃。白方下K8，提掉两颗黑棋。', hint: '圈出的两颗黑棋只剩K8一口气。', success: '白K8提掉两颗黑棋，白棋大串暂时增加气；后续仍需判断。' }
  ],
  quizzes: [
    { label: '一手两处', shape: 'left', turn: WHITE, question: '第160手后白P5，为什么能同时打吃两颗黑棋？', answers: ['P5是两颗黑棋共同的一口气', '因为P5直接提掉整盘黑棋'], correct: 0, explanation: '白P5后，O5黑棋剩O4，P6黑棋剩Q6。' },
    { label: '攻击方的气', shape: 'whiteStone', turn: WHITE, moves: attackCounter, liberties: true, question: '黑P4反打吃后，圈出的P5白棋还有几口气？', answers: ['两口气', '一口气'], correct: 1, explanation: 'P5白棋此时只剩Q5一口气，也受到威胁。' },
    { label: '提子后的变化', shape: 'whiteGroup', turn: WHITE, moves: attackCapture, liberties: true, question: '白O4提掉O5黑棋后，下方白棋串有什么变化？', answers: ['暂时多了一口气', '立即确定全盘胜负'], correct: 0, explanation: '被提走的O5成为空点，下方白棋串的气增加，但棋局还要继续。' },
    { label: '紧气不等于吃掉', shape: 'whiteGroup', turn: WHITE, moves: attackTightened, liberties: true, question: '第174手后白棋大串只剩两口气，是否已经被提走？', answers: ['已经被提走', '没有，还需看后续应对'], correct: 1, explanation: '白棋仍在棋盘上，双方还要继续行棋。' },
    { label: '关注双方', shape: 'blackGroup', turn: WHITE, moves: attackBothAtari, liberties: true, question: '第176手后黑棋打吃白棋，为什么还不能认定一定吃到？', answers: ['两颗黑棋也被打吃，白棋可以考虑提子', '因为被打吃的棋永远不能被提'], correct: 0, explanation: '本例白K8可提掉两颗黑棋，使白棋大串暂时增加气。' },
    { label: '攻击目标', shape: 'whiteGroup', turn: WHITE, question: '中盘攻击弱棋时，应怎样考虑？', answers: ['只管追杀，不看自己的棋', '同时检查自身安全、对手应对和全盘所得'], correct: 1, explanation: '攻击可能争取空间或迫使应对，也可能被反击；不能只看能否提子。' }
  ]
};

const connectBefore = [...attackCapture, [16, 13]];
const connectBeforeCapture = [...attackConnect, [12, 15]];
const connectBeforeJoin = [...connectBeforeCapture, [13, 15], [11, 14]];

const connectStudyCourse = {
  shapes: {
    group: { ...attackGame, seed: [13, 9] },
    isolated: { ...attackGame, seed: [14, 14] },
    helper: { ...attackGame, seed: [13, 15] },
    black: { ...attackGame, seed: [12, 9] }
  },
  demos: [
    { label: '先观察两块白棋', steps: [
      { shape: 'isolated', turn: WHITE, moves: connectBefore, liberties: true, text: '十九路实战第164手后，轮到白方。圈出的P5白棋和下方其他白棋还没有直接相连；先看它的气与周围黑棋。' },
      { shape: 'group', turn: WHITE, moves: connectBefore, liberties: true, text: '再看圈出的下方白棋串。它和P5白棋分别数气，中间空着的O5同时紧邻两串白棋。' },
      { shape: 'group', turn: WHITE, moves: attackConnect, focusMove: true, liberties: true, text: '实战白棋第165手下O5，把P5、O4和下方白棋接成一串。圈出的是连接后的整串白棋。' },
      { shape: 'group', turn: WHITE, moves: attackConnect, liberties: true, text: '连起来以后，整串共同数气；但现在只有三口气，还不能认定这块棋已经安全。' }
    ] },
    { label: '提子后连接', steps: [
      { shape: 'group', turn: WHITE, moves: connectBeforeCapture, text: '黑棋第166手下Q7后，轮到白棋。P6黑棋只有Q6一口气，观察白棋能否通过提子寻找联络。' },
      { shape: 'helper', turn: WHITE, moves: [...attackConnect, [12, 15], [13, 15]], focusMove: true, liberties: true, text: '实战白棋第167手下Q6，提掉P6黑棋。Q6白棋还没有直接连上下方大串。' },
      { shape: 'helper', turn: WHITE, moves: connectBeforeJoin, liberties: true, text: '黑棋第168手下P8。P6成为Q6白棋与下方白棋之间的连接点，现在仍轮到白方。' },
      { shape: 'group', turn: WHITE, moves: attackJoined, focusMove: true, liberties: true, text: '白棋第169手下P6，两边连成十四子棋串，共有四口气。连接改善了联络，但还要看后续。' }
    ] },
    { label: '连接后继续观察', steps: [
      { shape: 'group', turn: WHITE, moves: attackJoined, liberties: true, text: '第169手后白棋连成一串，有四口气。连接让棋子互相支援，但没有马上形成两只确定的眼。' },
      { shape: 'group', turn: WHITE, moves: attackPressure, focusMove: true, liberties: true, text: '黑R7、白Q8之后，黑棋第172手下N8，白棋大串剩三口气。' },
      { shape: 'group', turn: WHITE, moves: attackTightened, focusMove: true, liberties: true, text: '白P9后黑棋第174手下M8，白棋大串只剩两口气。已经连接的棋仍可能受到攻击。' },
      { shape: 'group', turn: WHITE, moves: attackBothAtari, focusMove: true, liberties: true, text: '白L8、黑R6后白棋大串只剩一口气。此时也要检查附近黑棋的弱点，而不是只看白棋。' }
    ] },
    { label: '防守要看双方', steps: [
      { shape: 'black', turn: WHITE, moves: attackBothAtari, liberties: true, text: '第176手后，两颗黑棋也只剩K8一口气。轮到白方，先观察双方被打吃的棋。' },
      { shape: 'group', turn: WHITE, moves: [...attackBothAtari, [11, 9]], focusMove: true, liberties: true, text: '教学变化：白K8提掉两颗黑棋，使白棋大串暂时增加到三口气。防守不仅有连接，也可能利用对方的弱点。' },
      { shape: 'group', turn: WHITE, moves: [...attackBothAtari, [14, 16]], focusMove: true, liberties: true, text: '回到实战，白棋第177手下R5，原来大串仍只剩Q5一口气。' },
      { shape: 'black', turn: WHITE, moves: [...attackBothAtari, [14, 16], [14, 15]], focusMove: true, text: '黑棋第178手下Q5提掉十四子。这是实际对局的结果，不代表白方只能这样应对。' }
    ] }
  ],
  practices: [
    { label: '找未连通的白棋', shape: 'isolated', turn: WHITE, moves: connectBefore, kind: 'identify', prompt: '第164手后，点击尚未直接连上下方白棋串的P5白棋，不落子。', hint: '查看第5行的P列，旁边O5还是空点。', success: 'P5白棋目前是一颗独立棋串，不能把另一串的气直接加给它。' },
    { label: '找下方白棋串', shape: 'group', turn: WHITE, moves: connectBefore, kind: 'identify', prompt: '同一局面，点击包含K6的下方白棋串中的任意一子，不落子。', hint: '从K6沿上下左右寻找相连的白棋。', success: '这串白棋与P5暂未直接相连，可以观察O5的联络。' },
    { label: '连接两块白棋', shape: 'group', turn: WHITE, moves: connectBefore, kind: 'place', targets: [[14, 13]], focusMove: true, prompt: '第164手后白方行棋。按实战下O5，连接P5、O4与下方白棋串。', hint: 'O5位于P5左边，也是下方白棋串的一口气。', success: '白O5后这些棋连成一串；还要检查共同气和后续。' },
    { label: '复盘黑白两手', shape: 'group', turn: WHITE, moves: attackCapture, kind: 'sequence', sequence: [[16, 13], [14, 13]], prompt: '第163手后按实战完成黑O3、白O5，观察白棋连接。', hints: ['黑棋下O3，位于O4的下方。', '白棋下O5，接通P5、O4与下方白棋。'], success: '白棋连成一串，仍需关注对手的攻击。' },
    { label: '提子准备联络', shape: 'group', turn: WHITE, moves: connectBeforeCapture, kind: 'place', targets: [[13, 15]], focusMove: true, prompt: '第166手后白方行棋。按实战下Q6，提掉P6黑棋。', hint: 'P6黑棋只剩右边Q6一口气。', success: '白Q6提掉P6黑棋；Q6白棋还未直接连接下方大串。' },
    { label: '连接Q6白棋', shape: 'helper', turn: WHITE, moves: connectBeforeJoin, kind: 'place', targets: [[13, 14]], focusMove: true, prompt: '第168手后白方行棋。按实战下P6，将Q6白棋与下方白棋串接起来。', hint: 'P6在Q6左边，紧邻下方白棋。', success: '白P6后连成十四子棋串，暂有四口气，不等于已经做活。' },
    { label: '连接后也要反击', shape: 'black', turn: WHITE, moves: attackBothAtari, kind: 'place', targets: [[11, 9]], focusMove: true, prompt: '第176手后白棋大串被打吃。白方下K8提掉两颗黑棋，观察大串的气。', hint: '圈出的两颗黑棋只剩K8一口气。', success: '白K8提子后大串暂时增加气；这是一种教学变化。' }
  ],
  quizzes: [
    { label: '连接之前', shape: 'isolated', turn: WHITE, moves: connectBefore, question: '第164手后P5白棋与下方白棋串直接相连了吗？', answers: ['没有，O5还是空点', '已经直接相连，可以当成同一串'], correct: 0, explanation: '直接相连要看同色棋子是否上下左右相邻。' },
    { label: '连接之后', shape: 'group', turn: WHITE, moves: attackConnect, liberties: true, question: '白O5连接后，怎样数这串白棋的气？', answers: ['每颗棋单独数，再重复相加', '整串共同数，不重复计算空点'], correct: 1, explanation: '直接连接后的同色棋子成为一串，共同计算不同的气。' },
    { label: '提子和连接', shape: 'helper', turn: WHITE, moves: connectBeforeJoin, question: '第168手后Q6白棋和下方大串之间，实战用哪个点连接？', answers: ['P6', '棋盘之外'], correct: 0, explanation: '白P6同时挨着Q6白棋与下方白棋，把它们连起来。' },
    { label: '连接等于活棋吗', shape: 'group', turn: WHITE, moves: attackJoined, liberties: true, question: '白棋连接成十四子后，是否就能断言它已经活了？', answers: ['能，棋子多就一定活', '不能，还要看眼位、出路和对手应对'], correct: 1, explanation: '本例连接后暂有四口气，随后仍被黑棋继续紧气。' },
    { label: '两边一起看', shape: 'black', turn: WHITE, moves: attackBothAtari, liberties: true, question: '第176手后，防守白棋时为什么也要观察圈出的黑棋？', answers: ['黑棋也被打吃，提子可能改变白棋的气', '黑棋是否安全与应对无关'], correct: 0, explanation: '白K8可以提掉两颗黑棋，让白棋大串暂时增加气。' },
    { label: '防守选择', shape: 'group', turn: WHITE, moves: attackJoined, question: '中盘选择连接防守时，还要考虑什么？', answers: ['只看棋子是否变多', '连接后的眼位、气、周围对手与全盘'], correct: 1, explanation: '连接只是防守的一种方式，是否安全仍要结合后续与全盘。' }
  ]
};

// Position after move 101 of https://online-go.com/game/28396652.
const moyoGame = {
  origin: 'corner',
  stones: [[0,9],[1,6],[1,14],[1,15],[2,3],[2,6],[2,15],[3,11],[3,16],[4,2],[4,6],[5,8],[6,10],[6,16],[7,5],[7,10],[8,7],[8,14],[8,15],[9,0],[9,1],[9,2],[9,4],[9,7],[9,13],[9,16],[9,17],[9,18],[10,0],[10,2],[10,6],[10,13],[10,18],[11,3],[11,12],[12,3],[13,3],[13,12],[14,2],[14,3],[14,10],[14,11],[15,2],[16,11],[16,13],[17,10],[17,13],[17,15],[18,9],[18,10]],
  white: [[2,7],[2,10],[2,11],[2,14],[3,8],[3,14],[4,9],[5,11],[5,14],[6,11],[7,14],[8,12],[8,13],[9,6],[9,14],[10,1],[10,15],[10,16],[10,17],[11,0],[11,5],[11,8],[11,10],[11,18],[12,1],[12,2],[12,17],[13,0],[13,2],[13,5],[13,9],[13,10],[13,15],[14,0],[14,1],[14,9],[15,3],[15,4],[15,5],[15,15],[16,1],[16,2],[16,9],[16,16],[17,7],[17,9],[17,14],[17,16],[18,8],[18,15]],
  seed: [6, 16],
  eyes: [[5,16],[6,17],[7,16],[7,17]]
};
const moyoActual = [[9,15],[7,15],[6,15],[7,17],[5,16],[5,17],[4,16],[4,17],[4,15]];
const moyoVariation = [[7,16],[7,15],[8,16],[7,17],[8,17],[8,18]];

const moyoStudyCourse = {
  shapes: {
    game: moyoGame,
    whiteSide: { ...moyoGame, seed: [9,14] },
    invading: { ...moyoGame, seed: [7,16] },
    whiteRim: { ...moyoGame, seed: [5,16] }
  },
  demos: [
    { label: '从全盘看模样', steps: [
      { shape: 'game', turn: WHITE, text: '这是一盘十九路对局第101手后的全盘局面，轮到白方。先看右边黑棋，再看看附近的白棋和其他地方。' },
      { shape: 'game', turn: WHITE, eyes: true, text: '右边圈出的几个空点靠近黑棋，是观察黑方潜在空间的示例，不是完整边界，也不是已经确定的实地。' },
      { shape: 'whiteSide', turn: WHITE, text: '白棋在右边也有棋子。可以从外围限制黑方空间，称为消减；也可以考虑进入较深处，尝试侵入。两种选择都要看对方应对。' },
      { shape: 'whiteSide', turn: WHITE, moves: moyoActual.slice(0, 1), focusMove: true, text: '实战白棋第102手下Q10，直接连接旁边白棋，并给右侧黑棋施加压力。接下来黑棋也会应对。' }
    ] },
    { label: '实战：逐步消减', steps: [
      { shape: 'whiteSide', turn: WHITE, moves: moyoActual.slice(0, 2), focusMove: true, text: '实战白Q10后，黑棋第103手下Q12。右边还有未确定的空间，接下来轮到白方。' },
      { shape: 'game', turn: WHITE, moves: moyoActual.slice(0, 3), focusMove: true, text: '白棋第104手下Q13，靠近黑R13并继续争夺右边。它也向黑棋附近的断点施压，但不代表已经切断。' },
      { shape: 'whiteRim', turn: WHITE, moves: moyoActual.slice(0, 5), focusMove: true, text: '黑S12后，白棋第106手向右边下R14，继续压缩黑棋可能发展的空间。' },
      { shape: 'whiteRim', turn: WHITE, moves: moyoActual.slice(0, 7), focusMove: true, text: '黑S14后，白棋第108手下R15，与R14白棋直接连接；实战黑棋每次也在旁边应对。' },
      { shape: 'whiteRim', turn: WHITE, moves: moyoActual, focusMove: true, text: '黑S15后，白棋第110手下Q15，与R15、R14白棋直接连接。边界仍需继续判断，不能立即按空点计算最终得失。' }
    ] },
    { label: '教学变化：深入的风险', steps: [
      { shape: 'game', turn: WHITE, eyes: true, text: '回到第101手后的同一局面。下面不是实战，而是假设白方尝试从右边更深入地落子。' },
      { shape: 'invading', turn: WHITE, moves: moyoVariation.slice(0, 1), focusMove: true, liberties: true, text: '教学变化：白R12合法，暂有三口气，但四周有黑棋。合法进入不等于已经做活或成功侵入。' },
      { shape: 'invading', turn: WHITE, moves: moyoVariation.slice(0, 2), focusMove: true, liberties: true, text: '假设黑棋下Q12，白R12剩R11和S12两口气。双方也可以考虑其他应对。' },
      { shape: 'invading', turn: WHITE, moves: moyoVariation.slice(0, 4), focusMove: true, liberties: true, text: '若白R11、黑S12，白棋两子连在一起，却只剩S11一口气，已被打吃。' },
      { shape: 'invading', turn: WHITE, moves: moyoVariation.slice(0, 5), focusMove: true, liberties: true, text: '若白棋再下S11，三颗白棋仍只有T11一口气。连接并不总能摆脱打吃。' },
      { shape: 'game', turn: WHITE, moves: moyoVariation, focusMove: true, text: '若黑棋下T11，就提掉这三颗白棋。这只是双方的一条假设变化，不说明侵入一定失败，也不是双方必须这样走。' }
    ] },
    { label: '两种思路怎么选', steps: [
      { shape: 'whiteSide', turn: WHITE, moves: moyoActual, text: '回看实战：白棋在右边逐步争夺，黑棋连续应对。消减的重点是限制对方潜在空间，不要求进入最深处。' },
      { shape: 'invading', turn: WHITE, moves: moyoVariation.slice(0, 1), focusMove: true, liberties: true, text: '回到同一起点，教学变化的白R12更深入黑棋附近。侵入可能争取内部空间，也可能产生需要照顾的弱棋。' },
      { shape: 'game', turn: WHITE, text: '选择前要比较周围棋子、联络和出路、眼位、对手的攻击，以及全盘还有什么大场。不能只凭一次示例判断所有局面。' }
    ] }
  ],
  practices: [
    { label: '观察右边黑棋', shape: 'game', turn: WHITE, kind: 'identify', prompt: '第101手后，点击右边R13黑棋，观察它与周围空点，不落子。', hint: '在右边找到R列第13行的黑棋。', success: 'R13黑棋附近仍有空点，右边潜在空间还需双方争夺。' },
    { label: '实战白Q10', shape: 'whiteSide', turn: WHITE, kind: 'place', targets: [[9,15]], focusMove: true, prompt: '第101手后白方行棋。按实战在Q10落子，连接右边白棋并施压。', hint: 'Q10位于P10右边、Q9上方。', success: '白Q10直接连接相邻白棋，黑方仍可应对。' },
    { label: '实战白Q13', shape: 'game', turn: WHITE, moves: moyoActual.slice(0, 2), kind: 'place', targets: [[6,15]], focusMove: true, prompt: '白Q10、黑Q12后，按实战下白Q13，继续争夺右边。', hint: 'Q13在黑R13左边。', success: '白Q13靠近黑棋，后续还要看黑方应对。' },
    { label: '实战白R14', shape: 'game', turn: WHITE, moves: moyoActual.slice(0, 4), kind: 'place', targets: [[5,16]], focusMove: true, prompt: '黑S12后轮到白方。按实战下R14，向右边继续消减。', hint: 'R14紧邻黑R13的上方。', success: '白R14进入右边争夺空间；不能据此断定最终地盘。' },
    { label: '实战白Q15', shape: 'whiteRim', turn: WHITE, moves: moyoActual.slice(0, 8), kind: 'place', targets: [[4,15]], focusMove: true, prompt: '黑S15后轮到白方。按实战下Q15，与R15白棋连接。', hint: 'Q15在R15白棋的左边。', success: '白Q15直接连接R15和R14白棋，还需观察后续。' },
    { label: '复盘右边九手', shape: 'game', turn: WHITE, kind: 'sequence', sequence: moyoActual, prompt: '从第101手后开始，按实战交替复盘第102至110手。', hints: ['白Q10连接附近白棋。', '黑Q12回应。', '白Q13靠近黑R13。', '黑S12应对。', '白R14向右边发展。', '黑S14应对。', '白R15向上连接。', '黑S15应对。', '白Q15与R15连接。'], success: '九手实战完成。双方仍需判断右边与全盘，不要把过程当成固定定式。' },
    { label: '假设变化中的提子', shape: 'invading', turn: WHITE, moves: moyoVariation.slice(0, 5), kind: 'place', targets: [[8,18]], focusMove: true, prompt: '教学变化中，白R12、黑Q12、白R11、黑S12、白S11后，黑方请在T11提掉三颗白棋。', hint: '圈出的三颗白棋只剩最右边T11一口气。', success: '黑T11提掉三颗白棋；这是双方各选一种应对的假设变化。' }
  ],
  quizzes: [
    { label: '模样与实地', shape: 'game', turn: WHITE, eyes: true, question: '右边圈出的空点已经确定全是黑方实地了吗？', answers: ['没有，还要看双方后续', '是，靠近黑棋就一定全是黑地'], correct: 0, explanation: '圈出的只是观察潜在空间的示例，边界和归属仍待双方争夺。' },
    { label: '消减的目标', shape: 'whiteRim', turn: WHITE, moves: moyoActual, question: '本例白棋在右边连续发展，可以观察到什么？', answers: ['立即确定黑棋全死', '争夺边界，限制黑方潜在空间'], correct: 1, explanation: '消减着眼于限制潜在空间，结果还取决于后续。' },
    { label: '侵入与消减', shape: 'game', turn: WHITE, question: '通常怎样区分侵入和消减？', answers: ['侵入较深入对方潜在空间；消减常从外围限制', '两者都保证己方一定活棋'], correct: 0, explanation: '这是理解方向的入门区别，实际界限与效果要结合局面判断。' },
    { label: '侵入的安全', shape: 'invading', turn: WHITE, moves: moyoVariation.slice(0, 1), liberties: true, question: '教学变化中白R12合法，能否因此断定白棋已经安全？', answers: ['能，合法就一定做活', '不能，还要看气、联络、眼位与对手应对'], correct: 1, explanation: '合法落子只说明这一步符合规则，不保证后续安全。' },
    { label: '假设变化', shape: 'invading', turn: WHITE, moves: moyoVariation.slice(0, 4), liberties: true, question: '教学变化中白R11、黑S12后，圈出的两颗白棋还有几口气？', answers: ['一口气，位于S11', '两口气，已经安全'], correct: 0, explanation: '两子直接相连，但此时共同只剩S11一口气。' },
    { label: '全盘选择', shape: 'game', turn: WHITE, question: '决定侵入、消减还是先到别处行棋时，应该看什么？', answers: ['只看右边空点的数量', '看双方强弱、后续风险和全盘其他大场'], correct: 1, explanation: '局部可能的收益要和己方安全、对手应对以及全盘机会一起比较。' }
  ]
};

// Position after move 164 of https://online-go.com/game/28425701.
const runGame = {
  origin: 'corner',
  stones: [[1,1],[1,2],[1,3],[1,8],[1,9],[1,12],[2,2],[2,5],[2,9],[2,12],[2,17],[3,11],[3,14],[3,15],[4,10],[4,11],[4,12],[4,13],[4,15],[4,16],[4,17],[5,10],[5,11],[5,15],[6,7],[6,10],[6,12],[6,13],[6,14],[6,16],[7,3],[7,5],[7,10],[7,16],[8,5],[8,7],[8,10],[9,5],[9,9],[9,10],[9,13],[9,14],[9,15],[9,16],[10,2],[10,3],[10,4],[10,6],[10,10],[10,17],[11,4],[11,15],[11,16],[12,5],[12,6],[12,9],[12,10],[12,14],[12,17],[13,7],[13,8],[13,13],[13,14],[14,15],[14,16],[15,5],[15,7],[15,8],[15,13],[15,14],[15,15],[16,5],[16,11],[16,12],[16,14],[17,5],[17,10],[17,12],[17,14],[17,17],[18,10],[18,13]],
  white: [[2,1],[2,3],[2,8],[2,11],[2,13],[3,2],[3,3],[3,8],[3,10],[3,12],[3,13],[3,17],[4,9],[4,18],[5,3],[5,8],[5,16],[5,17],[6,5],[6,8],[6,11],[6,15],[7,4],[7,8],[7,11],[7,14],[7,15],[7,17],[8,2],[8,3],[8,4],[8,9],[8,12],[8,13],[8,16],[9,1],[9,8],[9,12],[10,5],[10,9],[10,12],[10,13],[11,3],[11,8],[11,10],[11,17],[12,3],[12,8],[12,11],[12,12],[13,2],[13,4],[13,5],[13,9],[13,15],[13,16],[13,17],[14,9],[14,11],[14,12],[14,13],[14,14],[14,17],[15,3],[15,12],[15,16],[16,4],[16,7],[16,8],[16,9],[16,10],[16,16],[17,4],[17,9],[17,15],[18,15]],
  seed: [9,8]
};
const runMoves = [[8,8],[7,7],[9,7],[3,1],[10,8],[11,9],[2,6],[2,7],[6,6],[5,5],[7,6],[4,6],[1,7],[3,9],[2,10]];
const runEscape = [...runMoves.slice(0, 3), [10,8]];

const runStudyCourse = {
  shapes: {
    pursued: runGame,
    runner: { ...runGame, seed: [6,5] },
    support: { ...runGame, seed: [2,7] }
  },
  demos: [
    { label: '攻击时先观察', steps: [
      { shape: 'pursued', liberties: true, text: '十九路职业对局第164手后，轮到黑方。圈出的J10白棋有三口气；也要看看周围双方棋块与全盘。' },
      { shape: 'pursued', moves: runMoves.slice(0, 1), focusMove: true, liberties: true, text: '实战黑棋第165手下J11，J10白棋还剩J9和H10两口气。黑棋也在争夺附近棋块之间的联系。' },
      { shape: 'pursued', moves: runMoves.slice(0, 2), focusMove: true, liberties: true, text: '白棋第166手下H12，直接连上J12附近的白棋；J10白棋仍只有两口气。' },
      { shape: 'pursued', moves: runMoves.slice(0, 3), focusMove: true, liberties: true, text: '黑棋第167手下H10，J10白棋只剩J9一口气，被打吃。轮到白方，要同时考虑局部和全盘。' }
    ] },
    { label: '被打吃后的选择', steps: [
      { shape: 'pursued', moves: runMoves.slice(0, 3), liberties: true, text: '第167手后，J10白棋被打吃，轮到白方。可以先比较局部应对与实际对局。' },
      { shape: 'pursued', moves: runEscape, focusMove: true, liberties: true, text: '教学变化：白J9连接下方白棋，形成五子棋串，暂有四口气；仍要观察后续，这不是保证最好的选择。' },
      { shape: 'pursued', moves: runMoves.slice(0, 4), focusMove: true, liberties: true, text: '回到实战，白棋第168手下B16，没有在这里救J10。局部被打吃时，是否应对也要结合全盘。' },
      { shape: 'pursued', moves: runMoves.slice(0, 5), focusMove: true, text: '实战黑棋第169手下J9，提掉J10白一子。这是实际结果，不表示白方无法选择局部逃跑。' }
    ] },
    { label: '向上寻找出路', steps: [
      { shape: 'runner', moves: runMoves.slice(0, 8), liberties: true, text: '实战继续到第172手，先观察F13白棋及上方H17附近的白棋。两处白棋尚未直接相连。' },
      { shape: 'runner', moves: runMoves.slice(0, 9), focusMove: true, liberties: true, text: '黑棋第173手下G13，F13白棋从三口气变成两口气，向上和向左的空间值得留意。' },
      { shape: 'runner', moves: runMoves.slice(0, 10), focusMove: true, liberties: true, text: '白棋第174手下F14，和F13直接连成两子，暂时有四口气；长出后仍要观察黑棋。' },
      { shape: 'runner', moves: runMoves.slice(0, 11), focusMove: true, liberties: true, text: '黑棋第175手下G12，将周围黑棋连成一串，并占住通往右侧白棋附近的空点。' },
      { shape: 'runner', moves: runMoves.slice(0, 12), focusMove: true, liberties: true, text: '白棋第176手下G15，向上方友军方向寻找联络。G15与F14只是斜邻，尚未直接连成一串。' }
    ] },
    { label: '追击之后仍要判断', steps: [
      { shape: 'runner', moves: runMoves.slice(0, 12), text: '第176手后，F13、F14白棋与G15白棋尚未直接连接。逃跑不是一落子就安全，也要看对方如何追击。' },
      { shape: 'support', moves: runMoves.slice(0, 13), focusMove: true, liberties: true, text: '实战黑棋第177手下H18，H17所在的上方白棋串剩三口气。攻击时也在改变周围双方的选择。' },
      { shape: 'support', moves: runMoves.slice(0, 14), focusMove: true, liberties: true, text: '白棋第178手下K16，把H17所在白棋串与L16白棋直接连起来。F13、F14和G15仍不是这串的一部分。' },
      { shape: 'support', moves: runMoves, focusMove: true, liberties: true, text: '黑棋第179手下L17，上方白棋串还有三口气。双方仍需判断后续，攻击也不一定以提子为唯一目标。' }
    ] }
  ],
  practices: [
    { label: '找受攻击的白棋', shape: 'pursued', kind: 'identify', prompt: '第164手后，点击中腹J10白棋，观察它的气，不落子。', hint: '在J列第10行找到白棋。', success: 'J10白棋此时有三口气，后续黑棋可以继续施压。' },
    { label: '实战黑J11', shape: 'pursued', kind: 'place', targets: [[8,8]], focusMove: true, prompt: '第164手后黑方行棋。按实战下J11，减少J10白棋的一口气。', hint: 'J11在J10白棋正上方。', success: '黑J11后，J10白棋还剩两口气。' },
    { label: '实战黑H10', shape: 'pursued', moves: runMoves.slice(0, 2), kind: 'place', targets: [[9,7]], focusMove: true, prompt: '白H12后轮到黑方。按实战下H10，打吃J10白棋。', hint: 'H10在J10白棋左边。', success: 'J10白棋只剩J9一口气，还没有被提走。' },
    { label: '教学变化：白J9', shape: 'pursued', moves: runMoves.slice(0, 3), kind: 'place', targets: [[10,8]], focusMove: true, prompt: '第167手后轮到白方。作为教学变化，请在J9连接下方白棋。', hint: '从被打吃的J10白棋唯一一口气向下走。', success: '白J9连成五子，暂有四口气；这是教学变化，不是实战。' },
    { label: '实战黑J9提子', shape: 'pursued', moves: runMoves.slice(0, 4), kind: 'place', targets: [[10,8]], focusMove: true, prompt: '实战白B16后轮到黑方。请在J9提掉J10白棋。', hint: 'J10白棋只剩下方J9一口气。', success: '黑J9提掉白一子；白方此前也可以考虑其他应对。' },
    { label: '实战白F14长出', shape: 'runner', moves: runMoves.slice(0, 9), kind: 'place', targets: [[5,5]], focusMove: true, prompt: '黑G13后轮到白方。按实战下F14，让F13白棋向上长。', hint: 'F14紧邻F13白棋上方。', success: '白F14与F13直接连成两子，暂有四口气。' },
    { label: '实战白G15', shape: 'runner', moves: runMoves.slice(0, 11), kind: 'place', targets: [[4,6]], focusMove: true, prompt: '黑G12后轮到白方。按实战下G15，向上方友军方向寻找联络。', hint: 'G15在F14白棋的斜上方。', success: '白G15与F14斜邻，尚未直接连接；还要看后续。' },
    { label: '复盘攻逃四手', shape: 'runner', moves: runMoves.slice(0, 8), kind: 'sequence', sequence: runMoves.slice(8, 12), prompt: '第172手后按实战交替完成黑G13、白F14、黑G12、白G15。', hints: ['黑G13紧邻F13白棋右边。', '白F14从F13向上长。', '黑G12位于G13下方。', '白G15位于F14斜上方。'], success: '四手完成：白棋向上寻找联络，但G15与F14尚未直接连接。' },
    { label: '实战白K16连接', shape: 'support', moves: runMoves.slice(0, 13), kind: 'place', targets: [[3,9]], focusMove: true, prompt: '黑H18后轮到白方。按实战下K16，连接上方白棋。', hint: 'K16在J16和L16两颗白棋之间。', success: '白K16把H17所在白棋串和L16白棋直接连起来，仍需判断后续。' }
  ],
  quizzes: [
    { label: '攻击后的气', shape: 'pursued', moves: runMoves.slice(0, 3), liberties: true, question: '黑H10后，圈出的J10白棋怎样了？', answers: ['还在，只剩J9一口气', '已经被提走'], correct: 0, explanation: '被打吃不等于已被提走，轮到白方时还可以考虑应对。' },
    { label: '局部逃跑', shape: 'pursued', moves: runEscape, liberties: true, question: '教学变化白J9后，J10白棋怎样变化？', answers: ['立刻确定活棋', '与下方白棋连成五子，暂有四口气'], correct: 1, explanation: '白棋直接连接并增加气，是否安全仍要看后续。' },
    { label: '实战与变化', shape: 'pursued', moves: runMoves.slice(0, 4), question: '实战第168手白棋选择了什么？', answers: ['下B16，没有立即救J10', '下J9救出J10'], correct: 0, explanation: '白J9是本课教学变化；实战白方下了B16。' },
    { label: '长出的效果', shape: 'runner', moves: runMoves.slice(0, 10), liberties: true, question: '实战白F14后，F13和F14白棋是否直接相连？', answers: ['没有，它们只是斜邻', '是，上下相邻并共同数气'], correct: 1, explanation: 'F13与F14上下相邻，成为一串。' },
    { label: '斜邻与连接', shape: 'runner', moves: runMoves.slice(0, 12), question: '白G15与F14白棋直接连成一串了吗？', answers: ['没有，它们是斜邻', '已经直接相连'], correct: 0, explanation: '斜邻可能有联络作用，但不能当作已经直接连接。' },
    { label: '实战连接', shape: 'support', moves: runMoves.slice(0, 14), question: '白K16后，H17所在白棋串和L16白棋怎样了？', answers: ['仍然完全没有直接连接', '通过K16直接连接'], correct: 1, explanation: 'K16位于J16与L16之间，把这两部分白棋接起来。' },
    { label: '攻逃判断', shape: 'runner', moves: runMoves.slice(0, 12), question: '中盘攻击或逃跑时，除了局部气数还应看什么？', answers: ['联络、出路、眼位、对手应对与全盘', '只看棋子数量，不看其他地方'], correct: 0, explanation: '攻逃双方都要考虑棋块安全、周围支援、所得和全盘。' }
  ]
};

const key = (row, col) => `${row},${col}`;

function absoluteShapePoint(shape, size, [row, col]) {
  return [(shape.origin === 'edge' || shape.origin === 'corner' ? 0 : Math.floor(size / 2)) + row,
    (shape.origin === 'corner' ? 0 : Math.floor(size / 2)) + col];
}

function makeShapeGame(shape, size, surround = false, moves = [], turn = BLACK) {
  const absolute = point => absoluteShapePoint(shape, size, point);
  const board = createEmptyBoard(size);
  for (const point of shape.stones) {
    const [row, col] = absolute(point);
    board[row][col] = BLACK;
  }
  for (const point of shape.white || []) {
    const [row, col] = absolute(point);
    board[row][col] = WHITE;
  }
  if (surround) {
    const eyes = new Set(shape.eyes.map(point => key(...absolute(point))));
    const liberties = (shape.seeds || [shape.seed]).flatMap(seed => getGroupInfo(board, ...absolute(seed)).liberties);
    for (const { row, col } of liberties) {
      if (!eyes.has(key(row, col))) board[row][col] = WHITE;
    }
  }
  const state = createGame(size, { board, turn });
  for (const point of moves) {
    const legal = point === null ? passTurn(state) : playStone(state, ...absolute(point));
    if (!legal) throw new Error('课程演示中有不合法的着法。');
  }
  return state;
}

export function createLifeDirectoryBank() {
  function position(item) {
    if (item.pending) return { anchor: 'top-left', stones: [], positions: { 9: [], 13: [], 19: [] } };
    const shape = lifeCourse.shapes[item.shape];
    const anchor = shape.origin === 'corner' ? 'top-left' : shape.origin === 'edge' ? 'top' : '';
    const positions = Object.fromEntries(BOARD_SIZES.map(size => {
      const { board } = makeShapeGame(shape, size, item.surround, item.moves, item.turn);
      const [row, col] = absoluteShapePoint(shape, size, [0, 0]);
      return [size, board.flatMap((line, r) => line.flatMap((color, c) => color ? [[r - row, c - col, color]] : []))];
    }));
    return { anchor, stones: positions[9], positions };
  }
  return {
    revision: 1,
    demos: lifeCourse.demos.map(demo => ({
      label: demo.label, steps: [{ ...position(demo.steps[0]), text: demo.steps[0].text }]
    })),
    practices: lifeCourse.practices.map(item => ({
      label: item.label, hint: item.hint, ...position(item)
    })),
    quizzes: lifeCourse.quizzes.map(item => ({
      label: item.label, question: item.question, answers: item.answers, correct: item.correct, ...position(item)
    }))
  };
}

export function createShapeStudyLesson({ kind, fixedSize = null, cornerPosition, cornerError = '', setBoard, setFeedback: reportFeedback }) {
  let course = kind === 'pattern' ? patternCourse : kind === 'life' ? lifeCourse : kind === 'twoEyes' ? twoEyesCourse : kind === 'falseEye' ? falseEyeCourse : kind === 'oneEye' ? oneEyeCourse : kind === 'makeEyes' ? makeEyesCourse : kind === 'eyeVital' ? eyeVitalCourse : kind === 'atari' ? atariCourse : kind === 'cut' ? cutCourse : kind === 'hane' ? haneCourse : kind === 'snapback' ? snapbackCourse : kind === 'squeeze' ? squeezeCourse : kind === 'attack' ? attackCourse : kind === 'escape' ? escapeCourse : kind === 'connect' ? connectDefenseCourse : kind === 'seal' ? sealCourse : kind === 'sacrifice' ? sacrificeCourse : kind === 'invasion' ? invasionCourse : kind === 'block' ? blockCourse : kind === 'main' ? mainCourse : kind === 'double-hane' ? doubleHaneCourse : kind === 'compare' ? compareCourse : kind === 'opening' ? openingCourse : kind === 'fourCorners' ? fourCornersCourse : kind === 'cornerSide' ? cornerSideCourse : kind === 'lineStudy' ? lineStudyCourse : kind === 'influenceTerritory' ? influenceTerritoryCourse : kind === 'weakStudy' ? weakStudyCourse : kind === 'attackStudy' ? attackStudyCourse : kind === 'connectStudy' ? connectStudyCourse : kind === 'moyoStudy' ? moyoStudyCourse : kind === 'runStudy' ? runStudyCourse : null;
  if (!course) throw new Error('未知的棋形课程。');
  if (kind === 'life') {
    let shape;
    if (!cornerError) {
      try {
        shape = savedCornerShape(cornerPosition);
      } catch (error) {
        cornerError = `角上的双眼棋局加载失败：${error.message}`;
      }
    }
    course = {
      ...lifeCourse,
      shapes: { ...lifeCourse.shapes, savedCorner: shape },
      demos: [{ ...lifeCourse.demos[0], steps: savedCornerSteps }, ...lifeCourse.demos.slice(1)]
    };
  }
  const prefix = kind;
  const content = document.getElementById(`${prefix}Content`);
  const controls = document.getElementById(`${prefix}Controls`);
  const prompt = document.getElementById(`${prefix}Prompt`);
  const questionElement = document.getElementById(`${prefix}Question`);
  const playButton = controls.querySelector('[data-action="play"]');
  controls.addEventListener('go-pause-lesson', stop);
  const voiceButton = controls.querySelector('[data-action="voice"]');
  const volume = controls.querySelector('[data-setting="volume"]');
  const speed = controls.querySelector('[data-setting="speed"]');
  const speedValue = controls.querySelector('[data-speed-value]');
  const sizeSelect = controls.querySelector('[data-setting="board-size"]');
  if (fixedSize !== null && !BOARD_SIZES.includes(fixedSize)) throw new Error('不支持的棋盘尺寸。');
  if (fixedSize === null && !sizeSelect) throw new Error('缺少棋盘尺寸选择控件。');
  let size = fixedSize ?? 9;
  let mode = 'none';
  let index = 0;
  let step = 0;
  let game;
  let found = new Set();
  let complete = false;
  let practiceStep = 0;
  let playing = false;
  let voice = true;
  let timer = null;
  let sequence = 0;
  let activeSpeech = null;
  let storageWarning = false;
  let savedRecord = null;
  const activeDemo = () => savedRecord || course.demos[index];

  function setFeedback(text, state = '') {
    reportFeedback(`${text}${storageWarning ? '（棋盘设置未能保存到其他页面。）' : ''}`, state);
  }

  function rate() {
    const value = Math.min(10, Math.max(1, Number(speed.value) || 5));
    return value <= 5 ? 0.55 + (value - 1) * (0.45 / 4) : 1 + (value - 5) * (0.6 / 5);
  }

  function absolute(shape, [row, col]) {
    return absoluteShapePoint(shape, size, [row, col]);
  }

  function coordinate(row, col) {
    return `${'ABCDEFGHJKLMNOPQRST'[col]}${size - row}`;
  }

  function makeGame(shape, surround = false, moves = [], turn = BLACK) {
    return makeShapeGame(shape, size, surround, moves, turn);
  }

  function groupOf(shape, state) {
    return getGroupInfo(state.board, ...absolute(shape, shape.seed));
  }

  function draw(shape, state, { focus = [], liberties = false, wrong = null, allGroups = false, selectGroups = true } = {}) {
    const info = groupOf(shape, state);
    const groups = allGroups ? shape.seeds.map(seed => getGroupInfo(state.board, ...absolute(shape, seed))) : [info];
    setBoard({
      size, board: state.board, turn: state.turn, game: state,
      selected: new Set(selectGroups ? groups.flatMap(group => group.stones.map(({ row, col }) => key(row, col))) : []),
      liberties: new Set(liberties ? groups.flatMap(group => group.liberties.map(({ row, col }) => key(row, col))) : []),
      focus: new Set(focus.map(({ row, col }) => key(row, col))),
      incorrect: wrong
    });
    return info;
  }

  function absolutePoints(shape, points) {
    return points.map(point => {
      const [row, col] = absolute(shape, point);
      return { row, col };
    });
  }

  function updateButtons() {
    for (const button of content.querySelectorAll('[data-mode]')) {
      button.setAttribute('aria-pressed', String(button.dataset.mode === mode && Number(button.dataset.index) === index));
    }
    if (sizeSelect) {
      sizeSelect.value = String(size);
      sizeSelect.disabled = mode === 'demo' && Boolean(activeDemo().boardSize);
    }
    playButton.disabled = mode !== 'demo' || Boolean(activeDemo().steps[step].pending);
    controls.querySelector('[data-action="previous"]').disabled = mode !== 'demo' || step === 0;
    controls.querySelector('[data-action="next"]').disabled = mode !== 'demo' || step === activeDemo().steps.length - 1;
  }

  function showDemo() {
    const item = activeDemo().steps[step];
    if (savedRecord) {
      const state = createGame(size, { board: savedRecord.board, turn: savedRecord.record.turn });
      const recordStep = item.recordStep ?? step;
      const moves = [...savedRecord.record.moves.slice(0, recordStep), ...(item.moves || [])];
      for (const move of moves) {
        if (state.turn !== move.color || !(move.pass ? passTurn(state) : playStone(state, move.row, move.col))) {
          throw new Error('棋谱包含非法着法。');
        }
      }
      const focus = state.lastMove ? new Set([key(state.lastMove.row, state.lastMove.col)]) : new Set();
      const selected = new Set();
      if (savedRecord.boardSix && !item.moves && (step === 4 || step === 7)) {
        const [seed, points] = step === 4 ? [[2, 2], [[1, 3], [1, 5]]] : [[6, 0], [[8, 2], [7, 2]]];
        for (const [row, col] of points) focus.add(key(row, col));
        for (const { row, col } of getGroupInfo(state.board, ...seed).stones) selected.add(key(row, col));
      }
      for (const [row, col] of item.focus || []) focus.add(key(row, col));
      for (const seed of item.seeds || []) {
        for (const { row, col } of getGroupInfo(state.board, ...seed).stones) selected.add(key(row, col));
      }
      setBoard({ size, board: state.board, turn: state.turn, game: state, focus, selected });
      setFeedback(`${step + 1} / ${savedRecord.steps.length}：${item.text}`);
      savedRecord.onStep?.(recordStep);
      updateButtons();
      return;
    }
    if (item.pending) {
      stop();
      setBoard({ size, board: createEmptyBoard(size), selected: new Set(), liberties: new Set(), focus: new Set() });
      setFeedback(item.text);
      updateButtons();
      return;
    }
    if (item.shape === 'savedCorner' && cornerError) {
      stop();
      setBoard({ size, board: createEmptyBoard(size), selected: new Set(), liberties: new Set(), focus: new Set() });
      setFeedback(cornerError, 'error');
      updateButtons();
      return;
    }
    const shape = course.shapes[item.shape];
    const state = makeGame(shape, item.surround, item.moves, item.turn);
    if (item.verify || item.verifyEmpty) {
      const groups = (item.allGroups ? shape.seeds : [shape.seed]).map(seed => getGroupInfo(state.board, ...absolute(shape, seed)));
      const emptyEyes = absolutePoints(shape, shape.eyes).filter(({ row, col }) => !state.board[row][col]);
      const eyeKeys = new Set(emptyEyes.map(({ row, col }) => key(row, col)));
      if (groups.some(info => info.liberties.length !== (item.verifyEmpty || 2)
        || info.liberties.length !== emptyEyes.length
        || info.liberties.some(({ row, col }) => !eyeKeys.has(key(row, col))))) {
        throw new Error('眼形示例的剩余气与眼点不符。');
      }
      for (const { row, col } of emptyEyes) {
        const white = createGame(size, { board: state.board, turn: WHITE });
        if (playStone(white, row, col)) throw new Error('双眼示例的眼点应不能被白棋下入。');
      }
    }
    let wrong = null;
    if (item.illegalKo) {
      const [row, col] = absolute(shape, item.illegalKo);
      const trial = createGame(size, { board: state.board, turn: state.turn });
      if (!playStone(trial, row, col) || getPositionKey(trial.board) !== state.previousPositionKey) {
        throw new Error('打劫示例的立即提回应当重复前一局面。');
      }
      wrong = key(row, col);
    }
    const focus = item.focusMove && state.lastMove ? [state.lastMove]
      : item.eyes ? absolutePoints(shape, shape.eyes).filter(({ row, col }) => !state.board[row][col]) : [];
    if (item.eyes && !focus.length && state.lastMove) focus.push(state.lastMove);
    draw(shape, state, { focus, liberties: item.liberties, wrong, allGroups: item.allGroups });
    setFeedback(`${step + 1} / ${activeDemo().steps.length}：${item.text}`);
    updateButtons();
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

  function speak(text, kindOfSpeech, token, onEnd, onError) {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'zh-CN';
    utterance.volume = Number(volume.value) / 100;
    utterance.rate = rate();
    activeSpeech = { text, kind: kindOfSpeech, onError };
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

  function scheduleNext(token) {
    if (!playing || token !== sequence) return;
    if (step === activeDemo().steps.length - 1) {
      stop();
      return;
    }
    timer = window.setTimeout(() => {
      timer = null;
      if (!playing || token !== sequence) return;
      step += 1;
      showDemo();
      narrate();
    }, 900 / rate());
  }

  function narrate() {
    if (activeDemo().steps[step].pending || (activeDemo().steps[step].shape === 'savedCorner' && cornerError)) return;
    const token = sequence;
    const text = activeDemo().steps[step].text;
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
    if (mode !== 'demo') return;
    stop();
    if (step === activeDemo().steps.length - 1) step = 0;
    playing = true;
    playButton.textContent = 'Ⅱ 暂停';
    showDemo();
    narrate();
  }

  function candidates(item, shape, state) {
    if (item.kind === 'identify') return groupOf(shape, state).stones;
    if (item.kind === 'sequence') return absolutePoints(shape, [item.sequence[practiceStep]]);
    if (item.kind === 'place' || item.kind === 'vital') return absolutePoints(shape, item.targets);
    if (item.kind === 'eyes' || item.kind === 'probe' || item.kind === 'capture') return absolutePoints(shape, shape.eyes);
    if (item.kind === 'atari' || item.kind === 'doubleAtari' || item.kind === 'escape') {
      const seeds = (item.kind === 'doubleAtari' ? shape.seeds : [shape.seed]).map(point => absolute(shape, point));
      const targetColor = item.kind === 'escape' ? state.turn : state.turn === BLACK ? WHITE : BLACK;
      if (seeds.some(([row, col]) => state.board[row][col] !== targetColor)) throw new Error('打吃练习的目标棋串不正确。');
      const points = new Map();
      for (const [row, col] of seeds) {
        for (const point of getGroupInfo(state.board, row, col).liberties) points.set(key(point.row, point.col), point);
      }
      return [...points.values()].filter(({ row, col }) => {
        const trial = createGame(size, { board: state.board, turn: state.turn });
        trial.previousPositionKey = state.previousPositionKey;
        if (!playStone(trial, row, col)) return false;
        return seeds.every(([seedRow, seedCol]) => trial.board[seedRow][seedCol] === targetColor
          && (item.kind === 'escape' ? getGroupInfo(trial.board, seedRow, seedCol).liberties.length >= 2
            : getGroupInfo(trial.board, seedRow, seedCol).liberties.length === 1));
      });
    }
    return groupOf(shape, state).liberties;
  }

  function showPractice() {
    const item = course.practices[index];
    const shape = course.shapes[item.shape];
    game = makeGame(shape, item.surround, item.moves, item.kind === 'capture' || item.turn === WHITE ? WHITE : BLACK);
    const targets = candidates(item, shape, game);
    if (!targets.length) throw new Error('棋形练习缺少答案。');
    draw(shape, game, { allGroups: item.allGroups, selectGroups: item.kind !== 'identify' });
    prompt.textContent = item.prompt || (item.kind === 'eyes'
      ? '请点击这串黑棋的两只眼，不需要落子。'
      : '请点击圈出的黑棋整串所有的气，不需要落子。');
    say(prompt.textContent);
    updateButtons();
  }

  function showQuiz() {
    const quiz = course.quizzes[index];
    const shape = course.shapes[quiz.shape];
    const state = makeGame(shape, quiz.surround, quiz.moves, quiz.turn);
    draw(shape, state, { focus: quiz.eyes ? absolutePoints(shape, shape.eyes) : [], liberties: quiz.liberties, allGroups: quiz.allGroups });
    questionElement.replaceChildren();
    const question = document.createElement('p');
    question.textContent = quiz.question;
    questionElement.append(question);
    quiz.answers.forEach((answer, answerIndex) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = answer;
      button.addEventListener('click', () => {
        const correct = answerIndex === quiz.correct;
        for (const option of questionElement.querySelectorAll('button')) option.classList.remove('answer-correct', 'answer-incorrect');
        button.classList.add(correct ? 'answer-correct' : 'answer-incorrect');
        say(`${correct ? '答对了！' : '再想一想。'}${quiz.explanation}`, correct ? 'success' : 'error');
        if (correct) for (const option of questionElement.querySelectorAll('button')) option.disabled = true;
      });
      questionElement.append(button);
    });
    say('请选择一个答案。', '', quizNarration(question.textContent, quiz.answers));
    updateButtons();
  }

  function select(nextMode, nextIndex = 0) {
    stop();
    mode = nextMode;
    index = nextIndex;
    step = 0;
    found = new Set();
    complete = false;
    practiceStep = 0;
    if (mode === 'demo' && course.demos[index].boardSize && size !== course.demos[index].boardSize) {
      size = course.demos[index].boardSize;
      storageWarning = !saveGoSettings(size, defaultKomi(size));
    }
    questionElement.replaceChildren();
    if (mode === 'demo') start();
    else if (mode === 'practice') showPractice();
    else if (mode === 'quiz') showQuiz();
    else {
      setBoard({ size, board: createEmptyBoard(size), selected: new Set(), liberties: new Set(), focus: new Set() });
      prompt.textContent = '选择一道练习。';
      setFeedback('请选择一个动态观察主题，或选择一道练习题。');
      updateButtons();
    }
  }

  for (const [id, items, itemMode] of [
    [`${prefix}Demos`, course.demos, 'demo'], [`${prefix}Practices`, course.practices, 'practice'],
    [`${prefix}Quizzes`, course.quizzes, 'quiz']
  ]) {
    items.forEach((item, itemIndex) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = item.label;
      button.dataset.mode = itemMode;
      button.dataset.index = itemIndex;
      button.addEventListener('click', () => select(itemMode, itemIndex));
      document.getElementById(id).append(button);
    });
  }

  controls.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const action = button.dataset.action;
    if (action === 'reset') select(mode, index);
    else if (action === 'play') {
      if (playing) stop();
      else start();
    } else if ((action === 'previous' || action === 'next') && mode === 'demo') {
      const next = step + (action === 'next' ? 1 : -1);
      if (next < 0 || next >= activeDemo().steps.length) return;
      stop();
      step = next;
      showDemo();
      narrate();
    } else if (action === 'voice') {
      const wasPlaying = playing;
      stop();
      voice = !voice;
      voiceButton.setAttribute('aria-pressed', String(voice));
      voiceButton.textContent = voice ? '语音开' : '语音关';
      if (wasPlaying) {
        playing = true;
        playButton.textContent = 'Ⅱ 暂停';
        showDemo();
        narrate();
      }
    }
  });

  if (fixedSize === null) {
    sizeSelect.addEventListener('change', () => {
      const nextSize = Number(sizeSelect.value);
      if (!BOARD_SIZES.includes(nextSize)) throw new Error('不支持的棋盘尺寸。');
      if (nextSize === size) return;
      size = nextSize;
      storageWarning = !saveGoSettings(size, defaultKomi(size));
      select(mode, index);
    });
  }

  speed.addEventListener('input', () => {
    speedValue.textContent = `${rate().toFixed(2)}x`;
    if (!activeSpeech) return;
    const { text, kind: kindOfSpeech, onError } = activeSpeech;
    const token = ++sequence;
    window.speechSynthesis.cancel();
    activeSpeech = null;
    speak(text, kindOfSpeech, token, kindOfSpeech === 'demo' && playing ? () => scheduleNext(token) : null, () => {
      if (kindOfSpeech === 'feedback') { onError?.(); return; }
      setFeedback(`${text}（语音播放失败，可继续阅读文字。）`);
      if (kindOfSpeech === 'demo' && playing) scheduleNext(token);
    });
  });

  content.addEventListener('click', event => {
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (!action) return;
    if (mode !== 'practice') {
      say('请先选择一道操作练习。');
      return;
    }
    if (complete) {
      say('练习已完成。点击重置可以再试一次。');
      return;
    }
    const item = course.practices[index];
    const shape = course.shapes[item.shape];
    if (action === 'hint') say(`提示：${item.kind === 'sequence' ? item.hints[practiceStep] : item.hint}`);
    else if (action === 'answer') {
      const targets = candidates(item, shape, game);
      draw(shape, game, { focus: targets, allGroups: item.allGroups });
      complete = true;
      prompt.textContent = item.kind === 'sequence' ? '已显示当前一步的参考答案。点击重置可重新练习。' : '已显示参考答案。点击重置可以再试一次。';
      const isMove = ['place', 'sequence', 'vital', 'atari', 'doubleAtari', 'escape'].includes(item.kind);
      const points = targets.map(({ row, col }) => coordinate(row, col)).join(isMove ? ' 或 ' : '、');
      const answer = isMove ? `本题${game.turn === WHITE ? '白' : '黑'}方可任选一点落子` : item.kind === 'capture' ? '白方下入并提子的位置是'
        : item.kind === 'probe' ? (targets.length === 1 ? '白棋不能下入本例的眼点' : '白棋不能下入这两只眼')
          : item.kind === 'eyes' ? '两只眼在' : item.kind === 'identify' ? '需要留意的棋串位于' : '棋串的气在';
      say(`参考答案：${answer} ${points}。`);
    }
  });

  speedValue.textContent = `${rate().toFixed(2)}x`;
  return {
    loadRecord({ board, record, explanation, onStep }) {
      stop();
      size = board.length;
      mode = 'demo';
      step = 0;
      const steps = [{ text: explanation || '观察已保存棋谱的初始局面。' }];
      const boardSix = kind === 'life' && index === 9 && size === 9 && record.turn === BLACK
        && getPositionKey(board) === boardSixRecordKey
        && JSON.stringify(record.moves.map(move => move.pass ? `${move.color}:pass` : `${move.color}:${move.row},${move.col}`))
          === JSON.stringify(boardSixRecordMoves);
      for (const [moveIndex, move] of record.moves.entries()) {
        const color = move.color === BLACK ? '黑棋' : '白棋';
        steps.push({ text: boardSix ? boardSixRecordNarration[moveIndex]
          : `第${moveIndex + 1}手，${color}${move.pass ? '停着' : `下${coordinate(move.row, move.col)}`}。` });
      }
      if (boardSix) {
        steps.push(...boardSixVariations.map(variation => ({ ...variation, recordStep: record.moves.length })));
      }
      savedRecord = { board: structuredClone(board), record: structuredClone(record), steps, onStep, boardSix };
      start();
    },
    clearRecord(nextSize) {
      stop();
      savedRecord = null;
      if (nextSize !== undefined) {
        if (!BOARD_SIZES.includes(nextSize)) throw new Error('不支持的棋盘尺寸。');
        size = nextSize;
      }
    },
    enter() {
      size = fixedSize === null ? loadGoSettings().size : fixedSize;
      storageWarning = false;
      select('none');
    },
    leave: stop,
    handlePoint(row, col) {
      if (mode !== 'practice' || complete) return;
      const item = course.practices[index];
      const shape = course.shapes[item.shape];
      const point = key(row, col);
      const targets = candidates(item, shape, game);
      if (!targets.some(target => key(target.row, target.col) === point)) {
        draw(shape, game, { focus: targets.filter(target => found.has(key(target.row, target.col))), wrong: point, allGroups: item.allGroups, selectGroups: item.kind !== 'identify' });
        say('这个位置不符合题目要求，请再观察。', 'error');
        return;
      }
      if (found.has(point)) {
        say('这个位置已经找到了，请继续寻找其他位置。');
        return;
      }
      if (item.kind === 'identify') {
        draw(shape, game, { liberties: true });
        complete = true;
        prompt.textContent = '练习完成。点击重置可以再试一次。';
        say(`答对了！${item.success}`, 'success');
        return;
      }
      if (item.kind === 'probe') {
        const trial = createGame(size, { board: game.board, turn: WHITE });
        if (playStone(trial, row, col)) throw new Error('练习中的眼点应不能被白棋下入。');
      }
      if (item.kind === 'sequence') {
        if (!playStone(game, row, col)) throw new Error('棋谱练习的正确着法不合法。');
        practiceStep += 1;
        complete = practiceStep === item.sequence.length;
        draw(shape, game, { focus: [{ row, col }] });
        prompt.textContent = complete ? '练习完成。点击重置可以再试一次。'
          : `已完成 ${practiceStep} / ${item.sequence.length} 手，接下来${game.turn === WHITE ? '白' : '黑'}方行棋。`;
        say(complete ? `答对了！${item.success}` : `第 ${practiceStep} 手正确，接下来${game.turn === WHITE ? '白' : '黑'}方行棋。`, 'success');
        return;
      }
      if (item.kind === 'capture') {
        if (!playStone(game, row, col) || game.captures[WHITE] === 0) throw new Error('假眼练习的正确着法应当合法提子。');
        draw(shape, game, { focus: [{ row, col }] });
        complete = true;
        prompt.textContent = '练习完成。点击重置可以再试一次。';
        say(`答对了！${item.success || `白棋下入并提掉 ${game.captures[WHITE]} 颗黑棋。这个位置在本例中是假眼。`}`, 'success');
        return;
      }
      if (item.kind === 'atari' || item.kind === 'doubleAtari' || item.kind === 'escape') {
        if (!playStone(game, row, col)) throw new Error('打吃练习的正确着法不合法。');
        draw(shape, game, { focus: [{ row, col }], liberties: true, allGroups: item.allGroups });
        complete = true;
        prompt.textContent = '练习完成。点击重置可以再试一次。';
        say(item.kind === 'escape' ? '答对了！白棋向外长出，这串棋暂时增加了气，仍要看后续应对。'
          : item.kind === 'doubleAtari' ? '答对了！两串白棋各只剩一口气，都还没有被提走。'
            : '答对了！这串白棋只剩一口气，还没有被提走；白方仍可能应对。', 'success');
        return;
      }
      if (item.kind === 'place' || item.kind === 'vital') {
        if (!playStone(game, row, col)) throw new Error('棋形练习的正确着法不合法。');
        const info = draw(shape, game, { liberties: true, allGroups: item.allGroups, focus: item.resultEyes ? absolutePoints(shape, item.resultEyes) : item.allGroups || item.focusMove ? [{ row, col }] : [] });
        complete = true;
        prompt.textContent = '练习完成。点击重置可以再试一次。';
        say(item.success ? `答对了！${item.success}` : item.kind === 'vital'
          ? '答对了！可以再看动态演示，观察这个局面后续如何做眼。'
          : `答对了！现在这一串有 ${info.stones.length} 颗黑棋和 ${info.liberties.length} 口气。`, 'success');
        return;
      }
      found.add(point);
      complete = found.size === targets.length;
      draw(shape, game, { focus: targets.filter(target => found.has(key(target.row, target.col))) });
      if (complete) prompt.textContent = '练习完成。点击重置可以再试一次。';
      say(complete
        ? `答对了！${item.kind === 'probe' ? '白棋下入这里无气且不能提子，不能落入。' : item.kind === 'eyes' ? '找到了同一串黑棋的两只眼。' : `这串棋共有 ${targets.length} 口气。`}`
        : item.kind === 'probe' ? '白棋下在这里无气且不能提子，不能落入。再试另一只眼。' : `找到 ${found.size} 个，请继续。`, 'success');
    }
  };
}
