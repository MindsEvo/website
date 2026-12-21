import { quizNarration } from './quiz-narration.mjs';
import { BLACK, WHITE, createEmptyBoard, createGame, getGroupInfo, playStone } from '../core.mjs';

const examples = [
  {
    label: '中央提一子', anchor: 'center',
    stones: [[0, 0, WHITE], [-1, 0, BLACK], [0, -1, BLACK], [0, 1, BLACK]],
    target: [0, 0], move: [1, 0], count: 1
  },
  {
    label: '边上提一子', anchor: 'top',
    stones: [[0, 0, WHITE], [0, 1, BLACK], [1, 0, BLACK]],
    target: [0, 0], move: [0, -1], count: 1
  },
  {
    label: '角上提一子', anchor: 'corner',
    stones: [[0, 0, WHITE], [0, 1, BLACK]],
    target: [0, 0], move: [1, 0], count: 1
  },
  {
    label: '提两子棋串', anchor: 'center',
    stones: [[0, 0, WHITE], [0, 1, WHITE], [-1, 0, BLACK], [-1, 1, BLACK], [0, -1, BLACK], [1, 0, BLACK], [1, 1, BLACK]],
    target: [0, 0], move: [0, 2], count: 2
  }
];

const demos = [
  { label: '最后一口气', example: 0 },
  { label: '边与角上的提子', examples: [1, 2] },
  { label: '整串一起提', example: 3 }
];

const quizzes = [
  {
    label: '什么时候提子', example: 0,
    question: '什么时候可以把对方棋子提走？',
    answers: ['占住它最后一口气之后', '只要棋子被碰到', '它还有一口气时'],
    correct: 0, explanation: '占住对方棋串最后一口气，这串棋子就被提走。'
  },
  {
    label: '提走几颗', example: 3,
    question: '黑棋占住白棋串的最后一口气后，会提走几颗白棋？',
    answers: ['只提走一颗', '整串两颗都提走', '一颗也不提'],
    correct: 1, explanation: '这两颗白棋上下左右相连，共享气；失去最后一口气时，整串两颗一起提走。'
  },
  {
    label: '角上的提子', example: 2,
    question: '角上的白棋只有一口气，黑棋占住这口气后会怎样？',
    answers: ['白棋被提走', '棋盘外还有气，白棋留在原处'],
    correct: 0, explanation: '棋盘外没有交叉点。黑棋占住最后一口气后，角上的白棋被提走。'
  }
];

const key = (row, col) => `${row},${col}`;

export function createCaptureLesson({ setBoard, setFeedback }) {
  const content = document.getElementById('captureContent');
  const controls = document.getElementById('captureControls');
  const questionElement = document.getElementById('captureQuestion');
  const prompt = document.getElementById('capturePracticePrompt');
  const playButton = controls.querySelector('[data-action="play"]');
  controls.addEventListener('go-pause-lesson', stop);
  const voiceButton = controls.querySelector('[data-action="voice"]');
  const speed = controls.querySelector('[data-setting="speed"]');
  const volume = controls.querySelector('[data-setting="volume"]');
  const speedValue = controls.querySelector('[data-speed-value]');
  let size = 9;
  let mode = 'none';
  let index = 0;
  let step = 0;
  let game;
  let complete = false;
  let playing = false;
  let voice = true;
  let sequence = 0;
  let timer = null;
  let activeSpeech = null;

  function rate() {
    const value = Math.min(10, Math.max(1, Number(speed.value) || 5));
    return value <= 5 ? 0.55 + (value - 1) * (0.45 / 4) : 1 + (value - 5) * (0.6 / 5);
  }

  function position(example) {
    const middle = Math.floor(size / 2);
    const baseRow = example.anchor === 'center' ? middle : 0;
    const baseCol = example.anchor === 'corner' ? 0 : middle;
    const board = createEmptyBoard(size);
    for (const [row, col, color] of example.stones) board[baseRow + row][baseCol + col] = color;
    const [targetRow, targetCol] = example.target;
    const [moveRow, moveCol] = example.move;
    return { board, target: [baseRow + targetRow, baseCol + targetCol], move: [baseRow + moveRow, baseCol + moveCol] };
  }

  function coordinate([row, col]) {
    return `${'ABCDEFGHJKLMNOPQRST'[col]}${size - row}`;
  }

  function publish(example, after = false, wrong = null, reveal = false) {
    const layout = position(example);
    const group = getGroupInfo(layout.board, ...layout.target);
    const currentGame = createGame(size, { board: layout.board });
    if (after && !playStone(currentGame, ...layout.move)) throw new Error('提子示例落子不合法。');
    const captured = currentGame.captures[BLACK];
    if (after && captured !== example.count) throw new Error('提子示例的提子数量不正确。');
    const marked = after ? [key(...layout.move)] : group.stones.map(point => key(point.row, point.col));
    setBoard({
      size, board: currentGame.board, turn: currentGame.turn, game: currentGame,
      selected: new Set(marked),
      liberties: reveal && !after ? new Set(group.liberties.map(point => key(point.row, point.col))) : new Set(),
      incorrect: wrong
    });
    return layout;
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

  function demoExamples() {
    const demo = demos[index];
    return demo.examples || [demo.example];
  }

  function demoLength() {
    return demoExamples().length * 2;
  }

  function updateButtons() {
    for (const button of content.querySelectorAll('[data-mode]')) {
      button.setAttribute('aria-pressed', String(button.dataset.mode === mode && Number(button.dataset.index) === index));
    }
    for (const button of controls.querySelectorAll('[data-board-size]')) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.boardSize) === size));
    }
    controls.querySelector('[data-action="previous"]').disabled = mode !== 'demo' || step === 0;
    controls.querySelector('[data-action="next"]').disabled = mode !== 'demo' || step === demoLength() - 1;
    playButton.disabled = mode !== 'demo';
  }

  function showDemo() {
    const example = examples[demoExamples()[Math.floor(step / 2)]];
    const after = step % 2 === 1;
    const layout = publish(example, after, null, true);
    const text = after
      ? `黑棋落在 ${coordinate(layout.move)}，占住最后一口气，提走了 ${example.count} 颗白棋。`
      : `观察圈出的白棋${example.count > 1 ? '串' : ''}：只剩 ${coordinate(layout.move)} 一口气。黑棋怎样提子？`;
    setFeedback(`${step + 1} / ${demoLength()}：${text}`);
    updateButtons();
    return text;
  }

  function scheduleNext(token) {
    if (!playing || token !== sequence) return;
    if (step === demoLength() - 1) {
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

  function start(restartAtEnd = true) {
    if (mode !== 'demo') return;
    stop();
    if (restartAtEnd && step === demoLength() - 1) step = 0;
    playing = true;
    playButton.textContent = 'Ⅱ 暂停';
    narrate(showDemo());
  }

  function showPractice() {
    const example = examples[index];
    const layout = position(example);
    game = createGame(size, { board: layout.board });
    complete = false;
    prompt.textContent = '轮到黑方，请找出白棋串的最后一口气并提子。';
    publish(example);
    say(prompt.textContent);
    updateButtons();
  }

  function showQuiz() {
    const quiz = quizzes[index];
    const example = examples[quiz.example];
    publish(example);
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
        const layout = publish(example, true);
        say(`${correct ? '答对了！' : '再想一想。'}${quiz.explanation}黑棋落在 ${coordinate(layout.move)}。`, correct ? 'success' : 'error');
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
    complete = false;
    questionElement.replaceChildren();
    if (mode === 'demo') start();
    else if (mode === 'practice') showPractice();
    else if (mode === 'quiz') showQuiz();
    else {
      setBoard({ size, board: createEmptyBoard(size), turn: BLACK, selected: new Set(), liberties: new Set(), incorrect: null });
      prompt.textContent = '选择一道练习，找出提子的一手。';
      setFeedback('请选择一个动态观察主题，或选择一道练习题。');
      updateButtons();
    }
  }

  for (const [id, items, itemMode] of [
    ['captureDemos', demos, 'demo'], ['capturePractices', examples, 'practice'], ['captureQuizzes', quizzes, 'quiz']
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
    if (button.dataset.boardSize) {
      size = Number(button.dataset.boardSize);
      select(mode, index);
      return;
    }
    const action = button.dataset.action;
    if (action === 'reset') select(mode, index);
    if (action === 'play') {
      if (playing) stop();
      else start();
    }
    if (action === 'previous' || action === 'next') {
      stop();
      step += action === 'next' ? 1 : -1;
      narrate(showDemo());
    }
    if (action === 'voice') {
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
      say('先找圈出的白棋串，再找它上下左右紧挨着的空点。');
    } else if (action === 'answer') {
      const layout = publish(examples[index], true);
      complete = true;
      say(`参考答案：黑棋落在 ${coordinate(layout.move)}，提走 ${examples[index].count} 颗白棋。点击重置可以再试一次。`);
    }
  });

  speedValue.textContent = `${rate().toFixed(2)}x`;
  return {
    enter() {
      size = 9;
      select('none');
    },
    leave: stop,
    handlePoint(row, col) {
      if (mode !== 'practice' || complete) return;
      const example = examples[index];
      const layout = position(example);
      if (row !== layout.move[0] || col !== layout.move[1]) {
        publish(example, false, key(row, col));
        say('这里不能提走目标白棋。请先找出白棋串的最后一口气。', 'error');
        return;
      }
      if (!playStone(game, row, col) || game.captures[BLACK] !== example.count) {
        throw new Error('提子练习的目标落子或提子数量不正确。');
      }
      complete = true;
      publish(example, true);
      say(`答对了！黑棋落在 ${coordinate(layout.move)}，提走 ${example.count} 颗白棋。`, 'success');
    }
  };
}
