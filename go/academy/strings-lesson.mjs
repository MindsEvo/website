import { quizNarration } from './quiz-narration.mjs';
import { BLACK, WHITE, BOARD_SIZES, createEmptyBoard, createGame, getGroupInfo, playStone } from '../core.mjs';
import { defaultKomi, loadGoSettings, saveGoSettings } from '../settings.mjs';
import { findConnectionPoints } from './connection-points.mjs';

const single = [[0, 0, BLACK]];
const line = [[0, 0, BLACK], [0, 1, BLACK], [0, 2, BLACK]];
const bend = [[0, 0, BLACK], [0, 1, BLACK], [1, 1, BLACK], [1, 2, BLACK]];
const diagonal = [[0, 0, BLACK], [1, 1, BLACK]];
const mixed = [[0, 0, BLACK], [0, 1, WHITE], [1, 0, BLACK]];

const demos = [
  {
    label: '一颗也是一串', steps: [
      { stones: single, seed: [0, 0], text: '一个棋子也是一个棋串。' },
      { stones: line, seed: [0, 0], group: true, text: '同色棋子直接连在一起， 这三颗黑棋是一串。' }
    ]
  },
  {
    label: '沿棋串找连接', steps: [
      { stones: bend, seed: [0, 0], text: '从圈出的黑棋出发，沿上下左右，即使拐弯也是同一串。' },
      { stones: bend, seed: [0, 0], group: true, text: '这四颗黑棋通过相邻的同色棋子连通，所以是一整串。' }
    ]
  },
  {
    label: '斜向与连接', steps: [
      { stones: diagonal, seed: [0, 0], group: true, text: '这两颗黑棋只斜着相邻，眼下没有通过其他棋子相连，是两串。' },
      { stones: diagonal, move: [0, 1], seed: [0, 0], group: true, text: '黑棋在中间落子后，三颗棋子连通，成为一串。' }
    ]
  },
  {
    label: '不同颜色不相连', steps: [
      { stones: mixed, seed: [0, 0], group: true, text: '两个黑棋是同一串。相邻的白棋颜色不同，不属于这串黑棋。' },
      { stones: mixed, seed: [0, 1], group: true, text: '这一个白棋是白棋的一串。' }
    ]
  },
  {
    label: '整串共同的气', steps: [
      { stones: bend, seed: [0, 0], group: true, text: '先找到整块棋串，再观察这整串周围的空交叉点。' },
      { stones: bend, seed: [0, 0], group: true, liberties: true, emphasizedLiberties: [[1, 0], [0, 2]], text: '棋串周围标出的点都是共同的气。看看红色闪烁的两个空点，同一个空点即使挨着多颗棋子，也只算一口气。' }
    ]
  }
];

const practices = [
  {
    label: '找横向棋串',
    stones: [[0, -1, BLACK], [0, 0, BLACK], [0, 1, BLACK], [2, 1, BLACK], [1, 0, WHITE]],
    seed: [0, 0], hint: '从绿圈棋子出发，沿上下左右找同色棋子；空点和白棋不能算进去。'
  },
  {
    label: '找弯曲棋串',
    stones: [[-1, 0, BLACK], [0, 0, BLACK], [0, 1, BLACK], [1, 1, BLACK], [1, 2, BLACK], [2, -1, BLACK], [1, 0, WHITE]],
    seed: [0, 0], hint: '棋串可以拐弯；逐颗沿同色棋子上下左右继续找。'
  },
  {
    label: '分清斜向棋子',
    stones: [[-1, 0, BLACK], [0, 0, BLACK], [1, 1, BLACK], [2, 1, BLACK], [-1, -1, WHITE]],
    seed: [0, 0], hint: '斜着的黑棋不直接相连；检查中间有没有同色棋子连通。'
  },
  {
    label: '落子连接两串', kind: 'connect', stones: diagonal, seed: [0, 0], other: [1, 1],
    hint: '找一个与两颗黑棋都上下左右相邻的空点；两个方向都可以试一试。'
  },
  {
    label: '找单颗棋串', stones: single, seed: [0, 0],
    hint: '即使只有一颗黑棋，它自己也是一串。'
  },
  {
    label: '分清不同颜色', stones: mixed, seed: [0, 0],
    hint: '只找与绿圈黑棋上下左右相连的黑棋，相邻白棋不属于黑棋串。'
  },
  {
    label: '找共同的气', kind: 'liberties', stones: bend, seed: [0, 0],
    hint: '先看圈出的整串黑棋，点击它上下左右相邻的空点；同一个空点只数一次。'
  }
];

const quizzes = [
  {
    label: '一颗棋', stones: single, seed: [0, 0],
    question: '一颗没有与其他棋子相连的黑棋，算一串吗？',
    answers: ['算，它自己就是一串', '不算，至少需要两颗'], correct: 0,
    explanation: '一颗独立的棋子也是一串。'
  },
  {
    label: '斜向与绕路', stones: [[0, 0, BLACK], [0, 1, BLACK], [1, 1, BLACK]], seed: [0, 0], focus: [[0, 0], [1, 1]],
    question: '绿圈里的两颗黑棋斜着相邻，它们一定不属于同一串吗？',
    answers: ['一定不属于同一串', '不一定，它们可能通过其他同色棋子相连'], correct: 1,
    explanation: '斜向不是直接连接，但本例通过中间的黑棋上下左右连通，仍是同一串。'
  },
  {
    label: '不同颜色', stones: mixed, seed: [0, 0],
    question: '相邻的黑棋和白棋会组成同一串吗？',
    answers: ['不会，棋串由连通的同色棋子组成', '会，只要相邻就可以'], correct: 0,
    explanation: '棋串只包含上下左右连通的同色棋子。'
  },
  {
    label: '共同的气', stones: bend, seed: [0, 0],
    question: '同一个空点同时挨着同一串里的两颗棋子，应该算几口气？',
    answers: ['两口', '一口'], correct: 1,
    explanation: '气是棋串相邻的空交叉点，同一个空点只计算一次。', liberties: true
  },
  {
    label: '拐弯的棋串', stones: bend, seed: [0, 0],
    question: '同色棋子上下左右相连，即使拐弯，还是同一串吗？',
    answers: ['是，只要沿同色棋子连通', '不是，棋串必须排成直线'], correct: 0,
    explanation: '沿上下左右相连的同色棋子，即使拐弯也属于同一串。'
  }
];

const exerciseGroups = [
  { practices: [4], quizzes: [0] },
  { practices: [0, 1], quizzes: [4] },
  { practices: [2, 3], quizzes: [1] },
  { practices: [5], quizzes: [2] },
  { practices: [6], quizzes: [3] }
];

const key = (row, col) => `${row},${col}`;

export function createStringsLesson({ setBoard, setFeedback: reportFeedback }) {
  const content = document.getElementById('stringsContent');
  const controls = document.getElementById('stringsControls');
  const prompt = document.getElementById('stringsPrompt');
  const questionElement = document.getElementById('stringsQuestion');
  const practicePicker = document.getElementById('stringsPracticePicker');
  const practiceExample = document.getElementById('stringsPracticeExample');
  const quizPicker = document.getElementById('stringsQuizPicker');
  const quizExample = document.getElementById('stringsQuizExample');
  const playButton = controls.querySelector('[data-action="play"]');
  controls.addEventListener('go-pause-lesson', stop);
  const voiceButton = controls.querySelector('[data-action="voice"]');
  const volume = controls.querySelector('[data-setting="volume"]');
  const speed = controls.querySelector('[data-setting="speed"]');
  const speedValue = controls.querySelector('[data-speed-value]');
  const sizeSelect = controls.querySelector('[data-setting="board-size"]');
  let size = 9;
  let mode = 'none';
  let index = 0;
  let step = 0;
  let found = new Set();
  let complete = false;
  let playing = false;
  let voice = true;
  let timer = null;
  let sequence = 0;
  let activeSpeech = null;
  let storageWarning = false;

  function setFeedback(text, state = '') {
    reportFeedback(`${text}${storageWarning ? '（棋盘设置未能保存到其他页面。）' : ''}`, state);
  }

  function rate() {
    const value = Math.min(10, Math.max(1, Number(speed.value) || 5));
    return value <= 5 ? 0.55 + (value - 1) * (0.45 / 4) : 1 + (value - 5) * (0.6 / 5);
  }

  function absolute([row, col]) {
    const middle = Math.floor(size / 2);
    return [middle + row, middle + col];
  }

  function coordinate(point) {
    const [row, col] = absolute(point);
    return `${'ABCDEFGHJKLMNOPQRST'[col]}${size - row}`;
  }

  function makeGame(item) {
    const board = createEmptyBoard(size);
    for (const [row, col, color] of item.stones) {
      const [absoluteRow, absoluteCol] = absolute([row, col]);
      board[absoluteRow][absoluteCol] = color;
    }
    const state = createGame(size, { board, turn: BLACK });
    if (item.move && !playStone(state, ...absolute(item.move))) throw new Error('棋串结构演示的连接着法不合法。');
    return state;
  }

  function groupOf(state, seed) {
    return getGroupInfo(state.board, ...absolute(seed));
  }

  function groupKeys(info) {
    return new Set(info.stones.map(({ row, col }) => key(row, col)));
  }

  function draw(item, { selected = new Set(), liberties = false, markedLiberties = new Set(), emphasizedLiberties = [], wrong = null, focus = null, state = makeGame(item) } = {}) {
    const info = groupOf(state, item.seed);
    const marked = liberties ? new Set(info.liberties.map(({ row, col }) => key(row, col))) : markedLiberties;
    const focused = focus || [item.seed];
    setBoard({
      size, board: state.board, turn: state.turn, game: state,
      selected, liberties: marked, emphasizedLiberties: new Set(emphasizedLiberties.map(point => key(...absolute(point)))), incorrect: wrong,
      focus: new Set(focused.map(point => key(...absolute(point))))
    });
    return info;
  }

  function drawDemo() {
    const item = demos[index].steps[step];
    const state = makeGame(item);
    const info = groupOf(state, item.seed);
    draw(item, { state, selected: item.group ? groupKeys(info) : new Set(), liberties: item.liberties, emphasizedLiberties: item.emphasizedLiberties });
    setFeedback(`${step + 1} / ${demos[index].steps.length}：${item.text}`);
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

  function speak(text, kind, token, onEnd, onError) {
    const utterance = new SpeechSynthesisUtterance(text);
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

  function scheduleNext(token) {
    if (!playing || token !== sequence) return;
    if (step === demos[index].steps.length - 1) {
      stop();
      return;
    }
    timer = window.setTimeout(() => {
      timer = null;
      if (!playing || token !== sequence) return;
      step += 1;
      drawDemo();
      narrate();
    }, 900 / rate());
  }

  function narrate() {
    const token = sequence;
    const text = demos[index].steps[step].text;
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
    if (step === demos[index].steps.length - 1) step = 0;
    playing = true;
    playButton.textContent = 'Ⅱ 暂停';
    drawDemo();
    narrate();
  }

  function updateButtons() {
    for (const button of content.querySelectorAll('[data-mode]')) {
      const activeIndex = mode === 'practice' || mode === 'quiz'
        ? exerciseGroups.findIndex(group => group[mode === 'practice' ? 'practices' : 'quizzes'].includes(index))
        : index;
      button.setAttribute('aria-pressed', String(button.dataset.mode === mode && Number(button.dataset.index) === activeIndex));
    }
    sizeSelect.value = String(size);
    playButton.disabled = mode !== 'demo';
    controls.querySelector('[data-action="previous"]').disabled = mode !== 'demo' || step === 0;
    controls.querySelector('[data-action="next"]').disabled = mode !== 'demo' || step === demos[index].steps.length - 1;
  }

  function practiceInstruction() {
    const item = practices[index];
    if (item.kind === 'liberties') return '请点击圈出的棋串周围所有共同的气，每个空点只数一次。';
    return item.kind === 'connect'
      ? '轮到黑方，请落一子，把绿圈里的黑棋和另一颗黑棋连成一串。'
      : `请点击所有与绿圈 ${coordinate(item.seed)} 属于同一串的黑棋，包括绿圈里的棋子。`;
  }

  function showPractice() {
    const item = practices[index];
    prompt.textContent = practiceInstruction();
    if (item.kind === 'liberties') {
      const state = makeGame(item);
      draw(item, { state, selected: groupKeys(groupOf(state, item.seed)) });
    } else draw(item);
    say(prompt.textContent);
    updateButtons();
  }

  function showQuiz() {
    const quiz = quizzes[index];
    draw(quiz, { focus: quiz.focus });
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
        const state = makeGame(quiz);
        draw(quiz, { state, selected: groupKeys(groupOf(state, quiz.seed)), liberties: quiz.liberties, focus: quiz.focus });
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
    questionElement.replaceChildren();
    for (const [itemMode, picker, example, items, groupKey] of [
      ['practice', practicePicker, practiceExample, practices, 'practices'],
      ['quiz', quizPicker, quizExample, quizzes, 'quizzes']
    ]) {
      picker.hidden = true;
      example.replaceChildren();
      if (mode !== itemMode) continue;
      const group = exerciseGroups.find(entry => entry[groupKey].includes(index));
      picker.hidden = group[groupKey].length < 2;
      group[groupKey].forEach((itemIndex, choiceIndex) => {
        const option = document.createElement('option');
        option.value = String(itemIndex);
        option.textContent = `${String(choiceIndex + 1).padStart(2, '0')}. ${items[itemIndex].label}`;
        example.append(option);
      });
      example.value = String(index);
    }
    if (mode === 'demo') start();
    else if (mode === 'practice') showPractice();
    else if (mode === 'quiz') showQuiz();
    else if (mode === 'observe') {
      const item = practices[1];
      prompt.textContent = '点击任一棋子，观察它所在的棋串和共同气。';
      draw(item, { focus: [] });
      say(prompt.textContent);
      updateButtons();
    } else {
      setBoard({ size, board: createEmptyBoard(size), selected: new Set(), liberties: new Set(), focus: new Set() });
      prompt.textContent = '选择一道练习，观察棋串。';
      setFeedback('请选择一个动态观察主题，或选择一道练习题。');
      updateButtons();
    }
  }

  for (const [id, itemMode] of [
    ['stringsDemos', 'demo'], ['stringsPractices', 'practice'], ['stringsQuizzes', 'quiz']
  ]) {
    demos.forEach((item, itemIndex) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = item.label;
      button.dataset.mode = itemMode;
      button.dataset.index = itemIndex;
      button.addEventListener('click', () => select(itemMode, itemMode === 'demo'
        ? itemIndex : exerciseGroups[itemIndex][itemMode === 'practice' ? 'practices' : 'quizzes'][0]));
      document.getElementById(id).append(button);
    });
  }
  document.getElementById('stringsObserve').addEventListener('click', () => select('observe'));
  practiceExample.addEventListener('change', () => {
    if (mode === 'practice') select('practice', Number(practiceExample.value));
  });
  quizExample.addEventListener('change', () => {
    if (mode === 'quiz') select('quiz', Number(quizExample.value));
  });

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
      if (next < 0 || next >= demos[index].steps.length) return;
      stop();
      step = next;
      drawDemo();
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
        drawDemo();
        narrate();
      }
    }
  });

  sizeSelect.addEventListener('change', () => {
    const nextSize = Number(sizeSelect.value);
    if (!BOARD_SIZES.includes(nextSize)) throw new Error('不支持的棋盘尺寸。');
    if (nextSize === size) return;
    size = nextSize;
    storageWarning = !saveGoSettings(size, defaultKomi(size));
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
    if (action === 'hint') {
      say(complete ? '练习已完成。点击重置可以再试一次。' : `提示：${practices[index].hint}`);
    } else if (action === 'answer') {
      if (complete) {
        say('练习已完成。点击重置可以再试一次。');
        return;
      }
      const item = practices[index];
      const state = makeGame(item);
      if (item.kind === 'connect') {
        const candidates = connectionPoints(item);
        draw(item, { state, focus: candidates });
        say(`参考答案：可以落在 ${candidates.map(coordinate).join(' 或 ')}，任选一处即可把两颗棋连成一串。`);
      } else if (item.kind === 'liberties') {
        const info = groupOf(state, item.seed);
        draw(item, { state, selected: groupKeys(info), liberties: true });
        say(`参考答案：绿色点是整串黑棋共同的气，共 ${info.liberties.length} 口，每个空点只数一次。`);
      } else {
        const info = groupOf(state, item.seed);
        found = groupKeys(info);
        draw(item, { state, selected: found, liberties: true });
        say(`参考答案：圈出的 ${info.stones.length} 颗黑棋属于同一串，绿色点是这串棋的共同气。`);
      }
      complete = true;
      prompt.textContent = '已显示参考答案。点击重置可以再试一次。';
    }
  });

  function connectionPoints(item) {
    const middle = Math.floor(size / 2);
    const candidates = findConnectionPoints(makeGame(item), absolute(item.seed), absolute(item.other))
      .map(({ row, col }) => [row - middle, col - middle]);
    if (!candidates.length) throw new Error('棋串结构练习没有合法连接点。');
    return candidates;
  }

  speedValue.textContent = `${rate().toFixed(2)}x`;
  return {
    enter() {
      ({ size } = loadGoSettings());
      storageWarning = false;
      select('none');
    },
    leave: stop,
    handlePoint(row, col) {
      if (mode === 'observe') {
        const item = practices[1];
        const state = makeGame(item);
        if (!state.board[row][col]) {
          draw(item, { state, wrong: key(row, col), focus: [] });
          say('这个点没有棋子，请点击一颗棋子。', 'error');
          return;
        }
        const info = getGroupInfo(state.board, row, col);
        setBoard({
          size, board: state.board, turn: state.turn, game: state, selected: groupKeys(info),
          liberties: new Set(info.liberties.map(point => key(point.row, point.col))), focus: new Set([key(row, col)])
        });
        say(`这是${state.board[row][col] === BLACK ? '黑' : '白'}方的一串棋，共 ${info.stones.length} 颗棋子、${info.liberties.length} 口气。`, 'success');
        return;
      }
      if (mode !== 'practice' || complete) return;
      const item = practices[index];
      const state = makeGame(item);
      if (item.kind === 'liberties') {
        const info = groupOf(state, item.seed);
        const liberties = new Set(info.liberties.map(point => key(point.row, point.col)));
        const point = key(row, col);
        if (!liberties.has(point)) {
          draw(item, { state, selected: groupKeys(info), markedLiberties: found, wrong: point });
          say('这不是这串黑棋的气，请找与棋串上下左右相邻的空点。', 'error');
          return;
        }
        if (found.has(point)) {
          say('这个空点已经数过了，每个空点只算一次。');
          return;
        }
        found.add(point);
        complete = found.size === liberties.size;
        draw(item, { state, selected: groupKeys(info), markedLiberties: found });
        if (complete) prompt.textContent = '练习完成。点击重置可以再试一次。';
        say(complete ? `太棒了！整串黑棋共有 ${info.liberties.length} 口气。`
          : `找到了 ${found.size} 口气，继续寻找。`, 'success');
        return;
      }
      if (item.kind === 'connect') {
        const legal = playStone(state, row, col);
        const joined = legal && groupKeys(groupOf(state, item.seed)).has(key(...absolute(item.other)));
        if (!joined) {
          draw(item, { wrong: key(row, col) });
          say(legal ? '这手没有把两颗黑棋连成一串，再找找连接点。' : '这里不能落子，请找一个合法的连接点。', 'error');
          return;
        }
        const info = groupOf(state, item.seed);
        draw(item, { state, selected: groupKeys(info), liberties: true });
        complete = true;
        prompt.textContent = '练习完成。点击重置可以再试一次。';
        say(`答对了！两串黑棋连成一串，共 ${info.stones.length} 颗棋子、${info.liberties.length} 口气。`, 'success');
        return;
      }
      const info = groupOf(state, item.seed);
      const group = groupKeys(info);
      const point = key(row, col);
      if (!group.has(point)) {
        draw(item, { state, selected: found, wrong: point });
        say('这不是绿圈棋子所在的棋串。沿上下左右找相连的黑棋。', 'error');
        return;
      }
      if (found.has(point)) {
        draw(item, { state, selected: found });
        say('这颗棋已经找到了，再找找其他同串棋子。');
        return;
      }
      found.add(point);
      complete = found.size === group.size;
      draw(item, { state, selected: found, liberties: complete });
      if (complete) prompt.textContent = '练习完成。点击重置可以再试一次。';
      say(complete
        ? `太棒了！找到整串 ${info.stones.length} 颗黑棋。绿色点是它们共同的气，共 ${info.liberties.length} 口。`
        : `找到了 ${found.size} 颗，继续沿上下左右找同色棋子。`, 'success');
    }
  };
}
