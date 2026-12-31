import { quizNarration } from './quiz-narration.mjs?v=quiz-speech-1';
import { createDirectTopicMenus } from './topic-menus.mjs?v=topic-menus-5';
import { BLACK, WHITE, createEmptyBoard, createGame, finishScoring, passTurn, playStone, resumeAfterScoring } from '../core.mjs';
import metadata from './pass-bank.mjs?v=pass-direct-1';
import { loadStoredLibertiesBank } from './liberties-storage.mjs';
import { validateEditorBank } from './editor-bank.mjs';
import { libertyPosition } from './liberties-schema.mjs';

const bankUrl = new URL('./pass-bank.mjs', import.meta.url);
let currentMetadata = metadata;
if (globalThis.location?.protocol?.startsWith('http')) {
  const response = await fetch(bankUrl, { cache: 'no-store' });
  if (!response.ok) throw new Error(`停着与终局题库加载失败（HTTP ${response.status}）。`);
  const source = (await response.text()).trim();
  if (!source.startsWith('export default ') || !source.endsWith(';')) throw new Error('停着与终局题库格式无效。');
  currentMetadata = JSON.parse(source.slice('export default '.length, -1));
}
const lessonBank = await loadStoredLibertiesBank(currentMetadata, bankUrl,
  bank => validateEditorBank(bank, 'pass'));

const demos = [
  { label: '01 停着与终局', stages: [0, 1, 2, 3, 4, 4, 4] }
];

const practices = [];

const quizzes = [
  {
    label: '01 一次停着', stage: 0, result: 1,
    question: '黑方停着一次后，棋局立即结束吗？',
    answers: ['没有结束，轮到白方', '立即结束，直接宣布胜负'], correct: 0
  },
  {
    label: '02 落子后计数', stage: 1, result: 2,
    question: '黑方停着后，白方选择落子，连续停着次数怎样变化？',
    answers: ['清零，棋局继续', '仍然算一次，下一次停着就结束'], correct: 0
  },
  {
    label: '03 连续停着', stage: 3, result: 4,
    question: '黑白双方连续停着后，本系统进入什么阶段？',
    answers: ['立即自动宣布胜负', '进入数子，先确认死活和结果'], correct: 1
  },
  {
    label: '04 死活有争议', stage: 4, result: 6,
    question: '进入数子后，双方对死活有争议，可以怎么办？',
    answers: ['恢复对弈，继续处理', '必须立即确认结果'], correct: 0
  }
];

const key = (row, col) => `${row},${col}`;

export function replayPassRecord(part, record, size) {
  const state = createGame(size, { board: libertyPosition(part, size).board, turn: record.turn });
  for (const move of record.moves) {
    if (!(move.pass ? passTurn(state) : playStone(state, move.row, move.col))) throw new Error('停着课程棋谱包含非法着法。');
  }
  return state;
}

export function passRecordFrames(part, record, size, count = 7) {
  const start = Math.max(0, record.moves.length - count);
  const state = createGame(size, { board: libertyPosition(part, size).board, turn: record.turn });
  for (const move of record.moves.slice(0, start)) {
    if (!(move.pass ? passTurn(state) : playStone(state, move.row, move.col))) throw new Error('停着课程棋谱包含非法着法。');
  }
  return record.moves.slice(start).map((move, index) => {
    if (!(move.pass ? passTurn(state) : playStone(state, move.row, move.col))) throw new Error('停着课程棋谱包含非法着法。');
    const moveNumber = start + index + 1;
    const color = move.color === BLACK ? '黑方' : '白方';
    const action = move.pass ? '停着' : `在 ${'ABCDEFGHJKLMNOPQRST'[move.col]}${size - move.row} 落子`;
    const text = state.scoring
      ? `第 ${moveNumber} 手，${color}${action}。这是双方连续第二次停着，棋局进入数子阶段，先确认死活和双方结果。`
      : move.pass
        ? `第 ${moveNumber} 手，${color}${action}。只停着一次，棋局不会结束；要看下一方是否继续落子或也选择停着。`
        : `第 ${moveNumber} 手，${color}${action}。出现落子后，连续停着计数清零，棋局继续。`;
    return { moveNumber, move, state: structuredClone(state), text };
  });
}

export function passMoveNumbers(record, state, step = record.moves.length - 1) {
  const teachingStart = Math.max(0, record.moves.length - 7);
  const numbers = new Map();
  for (let index = 0; index <= Math.min(teachingStart + step, record.moves.length - 1); index += 1) {
    const move = record.moves[index];
    if (!move.pass && state.board[move.row][move.col] === move.color) {
      numbers.set(key(move.row, move.col), index + 1);
    }
  }
  return numbers;
}

export function createPassLesson({ setBoard, setFeedback, bank: configuredBank = lessonBank }) {
  const content = document.getElementById('passContent');
  const controls = document.getElementById('passControls');
  const aiButton = document.getElementById('passAiExperience');
  const aiPrompt = document.getElementById('passAiPrompt');
  const questionElement = document.getElementById('passQuestion');
  const phaseElement = document.getElementById('passPhase');
  const passCue = document.getElementById('passCue');
  const passStatus = document.getElementById('passStatus');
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
  let playing = false;
  let voice = true;
  let sequence = 0;
  let timer = null;
  let activeSpeech = null;

  function rate() {
    const value = Math.min(10, Math.max(1, Number(speed.value) || 5));
    return value <= 5 ? 0.55 + (value - 1) * (0.45 / 4) : 1 + (value - 5) * (0.6 / 5);
  }

  function point() {
    const middle = Math.floor(size / 2);
    return [middle, middle];
  }

  function catalogPart(nextMode = mode, nextIndex = index) {
    const type = nextMode === 'demo' ? 'demos' : nextMode === 'practice' ? 'practices' : 'quizzes';
    return configuredBank[type]?.[nextIndex]?.steps?.[0] || null;
  }

  function savedDemoRecord() {
    return catalogPart('demo', index)?.records?.[size] || null;
  }

  function demoLength() {
    const record = savedDemoRecord();
    return record ? Math.min(7, record.moves.length) : demos[index].stages.length;
  }

  function coordinate([row, col]) {
    return `${'ABCDEFGHJKLMNOPQRST'[col]}${size - row}`;
  }

  function recordFrames() {
    const record = savedDemoRecord();
    const part = catalogPart('demo', index);
    return passRecordFrames(part, record, size);
  }

  function apply(gameState, action) {
    let ok;
    if (action === 'pass') ok = passTurn(gameState);
    else if (action === 'point') ok = playStone(gameState, ...point());
    else if (action === 'resume') ok = resumeAfterScoring(gameState);
    else if (action === 'confirm') ok = finishScoring(gameState);
    else throw new Error('未知的停着课程操作。');
    if (!ok) throw new Error(`停着课程示例操作不合法：${action}。`);
  }

  function makeGame(stage) {
    const part = catalogPart();
    const initial = part ? libertyPosition(part, size) : null;
    const board = initial?.board || createEmptyBoard(size);
    if (!part) {
      const [row, col] = point();
      board[row][col - 1] = BLACK;
      board[row][col + 1] = WHITE;
    }
    const gameState = createGame(size, { board, turn: part?.turn || BLACK });
    if (stage >= 1) apply(gameState, 'pass');
    if (stage >= 2) apply(gameState, 'point');
    if (stage >= 3) apply(gameState, 'pass');
    if (stage >= 4) apply(gameState, 'pass');
    if (stage === 5) apply(gameState, 'confirm');
    if (stage === 6) apply(gameState, 'resume');
    return gameState;
  }

  function publish(gameState, wrong = null, markPoint = false, moveNumbers = new Map()) {
    const last = gameState.lastMove;
    setBoard({
      size, board: gameState.board, turn: gameState.turn, game: gameState, scoring: gameState.scoring, finished: gameState.finished,
      selected: last ? new Set([key(last.row, last.col)]) : new Set(), liberties: new Set(), incorrect: wrong,
      moveNumbers,
      highlights: { horizontal: null, vertical: null, border: false,
        intersections: markPoint ? new Set([key(...point())]) : new Set(), coordinates: new Set() }
    });
    const phase = gameState.finished ? '已确认结束（示意）' : gameState.scoring ? '数子阶段' : '对弈中';
    phaseElement.innerHTML = `连续停着：<b class="pass-count">${gameState.consecutivePasses}</b> 次 · ${phase}`;
  }

  function description(stage) {
    switch (stage) {
      case 0: return '这是规则示例。轮到黑方，可以落子，也可以选择停着，把这一手让给白方。';
      case 1: return '黑方停着一次，棋局没有结束，现在轮到白方。';
      case 2: return `白方在 ${coordinate(point())} 落子，此时停着次数清零，棋局继续，轮到黑方。`;
      case 3: return '假设双方认为不必继续落子。黑方先停着一次，棋局还没有结束。';
      case 4: return '白方接着停着，双方连续停着两次，进入数子阶段。先确认死活和结果，还没有宣布胜负。';
      case 5: return '假设双方已经确认死活和数子结果。确认结果后，这局棋才正式结束。这里只演示流程，不计算胜负。';
      case 6: return '如果双方对死活有争议，可以恢复对弈，继续处理棋局；连续停着次数重新归零。';
      default: throw new Error('未知的停着课程步骤。');
    }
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
    const record = savedDemoRecord();
    if (record) {
      const frame = recordFrames()[step];
      const { move, state, text } = frame;
      const moveNumbers = passMoveNumbers(savedDemoRecord(), state, step);
      publish(state, null, false, moveNumbers);
      renderPassHistory(step);
      const explanation = `${step === 0 ? '这是一个 AI 对弈的次序和结局。' : ''}${text}`;
      setFeedback(`${step + 1} / ${demoLength()}：${explanation}`);
      updateButtons();
      return explanation;
    }
    const stage = demos[index].stages[step];
    publish(makeGame(stage), null, stage === 2);
    const passColor = step === 1 || step === 3 ? BLACK : step === 4 ? WHITE : null;
    renderPassHistory(step);
    const text = step === 5
      ? '进入数子后，如果双方对死活有争议，可以恢复对弈，继续处理棋局。'
      : step === 6
        ? '如果双方确认了死活和数子结果，就可以确认结束。'
        : description(stage);
    setFeedback(`${step + 1} / ${demos[index].stages.length}：${text}`);
    updateButtons();
    return text;
  }

  function renderPassHistory(active) {
    const record = savedDemoRecord();
    const entries = record
      ? recordFrames().slice(0, active + 1).filter(frame => frame.move.pass)
      : demos[index].stages.slice(0, active + 1).flatMap((_, position) => {
        const color = position === 1 || position === 3 ? BLACK : position === 4 ? WHITE : null;
        return color ? [{ moveNumber: position + 1, move: { color, pass: true } }] : [];
      });
    passCue.replaceChildren(...entries.map(frame => {
      const line = document.createElement('span');
      line.className = 'pass-cue-line';
      line.dataset.color = frame.move.color;
      line.textContent = `${frame.moveNumber}. ${frame.move.color === BLACK ? '黑方' : '白方'}停着（Pass）`;
      return line;
    }));
    passStatus.hidden = entries.length === 0;
  }

  function scheduleNext(token, readingText = '') {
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
    }, (readingText ? Math.max(2400, readingText.length * 140) : 900) / rate());
  }

  function narrate(text) {
    const token = sequence;
    if (!voice) {
      scheduleNext(token, text);
      return;
    }
    if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
      setFeedback(`${text}（当前浏览器不支持语音，可继续阅读文字。）`);
      scheduleNext(token, text);
      return;
    }
    speak(text, 'demo', token, () => scheduleNext(token), () => {
      setFeedback(`${text}（语音播放失败，可继续阅读文字。）`);
      scheduleNext(token, text);
    });
  }

  function start() {
    if (mode !== 'demo') return;
    stop();
    if (step === demoLength() - 1) step = 0;
    playing = true;
    playButton.textContent = 'Ⅱ 暂停';
    narrate(showDemo());
  }

  function showQuiz() {
    const quiz = quizzes[index];
    publish(makeGame(quiz.stage), null, index === 1);
    questionElement.replaceChildren();
    const question = document.createElement('p');
    question.textContent = index === 1 ? `${quiz.question}（${coordinate(point())}）` : quiz.question;
    questionElement.append(question);
    quiz.answers.forEach((answer, answerIndex) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = answer;
      button.addEventListener('click', () => {
        const correct = answerIndex === quiz.correct;
        for (const option of questionElement.querySelectorAll('button')) option.classList.remove('answer-correct', 'answer-incorrect');
        button.classList.add(correct ? 'answer-correct' : 'answer-incorrect');
        publish(makeGame(quiz.result));
        say(`${correct ? '答对了！' : '再想一想。'}${description(quiz.result)}`, correct ? 'success' : 'error');
        if (correct) for (const option of questionElement.querySelectorAll('button')) option.disabled = true;
      });
      questionElement.append(button);
    });
    say('请选择一个答案。', '', quizNarration(question.textContent, quiz.answers));
    updateButtons();
  }

  function select(nextMode, nextIndex = 0) {
    stop();
    passStatus.hidden = true;
    passCue.replaceChildren();
    mode = nextMode;
    index = nextIndex;
    step = 0;
    questionElement.replaceChildren();
    if (mode === 'demo') start();
    else if (mode === 'quiz') showQuiz();
    else {
      setBoard({ size, board: createEmptyBoard(size), turn: BLACK, selected: new Set(), liberties: new Set(), incorrect: null });
      phaseElement.textContent = '请选择学习内容';
      setFeedback('请选择一个动态观察主题，或选择一道练习题。');
      updateButtons();
    }

  }

  const topicMenus = createDirectTopicMenus({ prefix: 'pass', demos, practices, quizzes, select });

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
  aiButton.addEventListener('click', () => {
    const message = '请前往围棋对弈练习页面，选择九路棋盘，启动 AI 自动对弈，完整体验一局对弈直到双方停着并进入数子。';
    aiPrompt.textContent = message;
    aiPrompt.hidden = false;
    say(message);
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
      if (kind === 'demo' && playing) scheduleNext(token, text);
    });
  });

  speedValue.textContent = `${rate().toFixed(2)}x`;
  return {
    enter() {
      size = 9;
      select('none');
    },
    leave() {
      stop();
      passStatus.hidden = true;
      passCue.replaceChildren();
    },
    handlePoint() {}
  };
}
