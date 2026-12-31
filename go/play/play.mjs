import { BOARD_SIZES, BLACK, WHITE, calculateAreaScore, createGame, finishScoring, getGroupInfo, getGroupStones, playStone, passTurn, undoMove, redoMove, resumeAfterScoring } from '../core.mjs';
import { applyEngineMove, toEnginePosition } from '../ai-adapter.mjs';
import { analyzePosition, getEngineInfo, initializeEngine } from '../engine-dist/go-engine.js?v=ai-panel-1';
import { defaultKomi, KOMI_OPTIONS, loadGoSettings, populateKomiOptions, saveGoSettings } from '../settings.mjs';
import { createGoBoardAudio } from '../board-audio.mjs';
import { coordinateName, renderBoardGrid } from '../board-grid.mjs';

const boardElement = document.getElementById('goBoard');
const boardCoordinates = document.getElementById('boardCoordinates');
const turnIndicator = document.getElementById('turnIndicator');
const turnStone = document.getElementById('turnStone');
const turnText = document.getElementById('turnText');
const gameModeTitle = document.getElementById('gameModeTitle');
const gameStatus = document.getElementById('gameStatus');
const boardSizeSelect = document.getElementById('boardSizeSelect');
const komiSelect = document.getElementById('komiSelect');
const importTurnControl = document.getElementById('importTurnControl');
const importTurnSelect = document.getElementById('importTurnSelect');
const importNotice = document.getElementById('importNotice');
const captureGoalStatus = document.getElementById('captureGoalStatus');
const bankMaterials = document.getElementById('bankMaterials');
const bankExplanation = document.getElementById('bankExplanation');
const blackCaptures = document.getElementById('blackCaptures');
const whiteCaptures = document.getElementById('whiteCaptures');
const moveSection = document.getElementById('moveSection');
const moveCount = document.getElementById('moveCount');
const moveList = document.getElementById('moveList');
const moveNumbersButton = document.getElementById('moveNumbersButton');
const moveNumbersIndicator = document.getElementById('moveNumbersIndicator');
const ruleNote = document.getElementById('ruleNote');
const passButton = document.getElementById('passButton');
const undoButton = document.getElementById('undoButton');
const redoButton = document.getElementById('redoButton');
const manualModeButton = document.getElementById('manualModeButton');
const humanAiModeButton = document.getElementById('humanAiModeButton');
const aiAiModeButton = document.getElementById('aiAiModeButton');
const aiRunButton = document.getElementById('aiRunButton');
const soundButton = document.getElementById('soundButton');
const voiceButton = document.getElementById('voiceButton');
const scorePanel = document.getElementById('scorePanel');
const blackAreaScore = document.getElementById('blackAreaScore');
const whiteAreaScore = document.getElementById('whiteAreaScore');
const neutralAreaScore = document.getElementById('neutralAreaScore');
const scoringHint = document.getElementById('scoringHint');
const confirmScoreButton = document.getElementById('confirmScoreButton');
const resumeGameButton = document.getElementById('resumeGameButton');
const aiPanel = document.getElementById('aiPanel');
const aiEngineStatus = document.getElementById('aiEngineStatus');
const humanAiSettings = document.getElementById('humanAiSettings');
const humanColorSelect = document.getElementById('humanColorSelect');
const humanAiEffort = document.getElementById('humanAiEffort');
const humanAiResume = document.getElementById('humanAiResume');
const aiAiSettings = document.getElementById('aiAiSettings');
const blackAiEffort = document.getElementById('blackAiEffort');
const whiteAiEffort = document.getElementById('whiteAiEffort');
const analysisStatus = document.getElementById('analysisStatus');
const analysisWinRate = document.getElementById('analysisWinRate');
const analysisLead = document.getElementById('analysisLead');
const analysisVisits = document.getElementById('analysisVisits');
const showCandidates = document.getElementById('showCandidates');
const analysisCandidates = document.getElementById('analysisCandidates');
const reanalyzeButton = document.getElementById('reanalyzeButton');
const params = new URLSearchParams(window.location.search);
const editorEmbedded = params.get('embed') === 'editor' && window.parent !== window;
const embedded = (params.get('embed') === 'study' || editorEmbedded) && window.parent !== window;
if (embedded) document.body.classList.add('go-embedded');
if (editorEmbedded) {
  document.body.classList.add('go-editor-embedded', 'go-editor-editing');
  moveSection.hidden = true;
}
const savedSettings = loadGoSettings();
const embeddedSize = Number(params.get('size'));
const initialSettings = embedded && BOARD_SIZES.includes(embeddedSize)
  ? { size: embeddedSize, komi: embeddedSize === savedSettings.size ? savedSettings.komi : defaultKomi(embeddedSize) }
  : savedSettings;
let game = createGame(initialSettings.size);
let komi = initialSettings.komi;
populateKomiOptions(komiSelect);
let mode = 'manual';
let engineInitPromise = null;
let engineReady = false;
let engineError = '';
let aiRequestToken = 0;
let aiAutoplay = false;
let aiTimer = null;
let cancelActiveAiRequest = null;
let requestPurpose = null;
let humanColor = BLACK;
let humanAiPaused = false;
let positionKey = '';
let currentAnalysis = null;
let analysisError = '';
let showMoveNumbers = false;
const searchLimits = {
  quick: { visits: 32, maxTimeMs: 900 },
  standard: { visits: 64, maxTimeMs: 1800 },
  thorough: { visits: 128, maxTimeMs: 3600 }
};
let embeddedActive = !embedded;
let editingPosition = editorEmbedded;
let editorLocked = true;
let editorTarget = null;
let editorGrid = null;
let bankInitialPosition = null;
let bankRecord = null;
let recordPlaybackTimer = null;
let recordPlaybackActive = false;
let captureTarget = null;
let captureInitialPosition = null;
const deadStones = new Set();
let finalScore = null;
const audio = createGoBoardAudio({
  onStatus: message => { ruleNote.textContent = `${ruleNote.textContent} ${message}`; }
});

window.addEventListener('go-bank-load-position', event => {
  if (embedded) return;
  const { board, label, turn = BLACK, komi: recordKomi, record, explanation = '' } = event.detail;
  let initialPosition;
  let position;
  try {
    initialPosition = createGame(board.length, { board, turn });
    if (recordKomi !== undefined && !KOMI_OPTIONS.includes(recordKomi)) throw new Error('棋谱贴目无效。');
    position = record ? replayStoredRecord(initialPosition, record) : initialPosition;
    if (record) while (undoMove(position)) {}
  } catch (error) {
    ruleNote.textContent = `无法载入题库局面：${error.message}`;
    return;
  }
  if ((game.moves.length || game.redoStack.length || game.scoring || game.finished)
    && !window.confirm('载入题库棋局会替换当前对局及落子记录，确定继续吗？')) return;
  stopRecordPlayback();
  audio.stop();
  cancelAiWork();
  aiAutoplay = false;
  humanAiPaused = false;
  deadStones.clear();
  finalScore = null;
  game = position;
  if (recordKomi !== undefined) komi = recordKomi;
  bankInitialPosition = { board: structuredClone(initialPosition.board), turn: initialPosition.turn, label };
  bankRecord = record || null;
  bankMaterials.hidden = false;
  bankMaterials.open = false;
  bankExplanation.textContent = explanation || '暂无解说。';
  bankMaterials.open = Boolean(record);
  mode = 'manual';
  importNotice.hidden = false;
  importTurnControl.hidden = false;
  const invalid = game.board.some((row, r) => row.some((stone, c) =>
    stone && getGroupInfo(game.board, r, c).liberties.length === 0));
  importNotice.textContent = `已载入“${label}”的初始示意局面，${colorName(turn)}先，可修改行棋方。之前的劫争历史未知。${invalid ? ' 此局面含无气棋串，AI 结果可能不可靠。' : ''}`;
  render();
  ruleNote.textContent = '已载入题库初始局面，可选择手动、人机或 AI-AI 对弈。';
  event.detail.loaded = true;
});

manualModeButton.addEventListener('click', () => setMode('manual'));
humanAiModeButton.addEventListener('click', () => setMode('human-ai'));
aiAiModeButton.addEventListener('click', () => setMode('ai-ai'));
aiRunButton.addEventListener('click', () => {
  if (mode === 'ai-ai') toggleAiAutoplay();
  else toggleRecordPlayback();
});
moveNumbersButton.addEventListener('click', () => {
  setMoveNumbersVisible(!showMoveNumbers);
});
humanColorSelect.addEventListener('change', () => {
  if (![BLACK, WHITE].includes(humanColorSelect.value)) throw new Error('不支持的棋色。');
  cancelAiWork();
  humanColor = humanColorSelect.value;
  humanAiPaused = false;
  currentAnalysis = null;
  analysisError = '';
  render();
  maybeRequestAiMove();
});
for (const select of [humanAiEffort, blackAiEffort, whiteAiEffort]) {
  select.addEventListener('change', () => {
    if (!Object.hasOwn(searchLimits, select.value)) throw new Error('不支持的 AI 思考量。');
    cancelAiWork();
    currentAnalysis = null;
    analysisError = '';
    render();
    maybeRequestAiMove();
  });
}
humanAiResume.addEventListener('click', () => {
  humanAiPaused = false;
  render();
  maybeRequestAiMove();
});
showCandidates.addEventListener('change', renderAiPanel);
reanalyzeButton.addEventListener('click', () => {
  cancelAiWork();
  currentAnalysis = null;
  analysisError = '';
  render();
});
soundButton.addEventListener('click', () => {
  const enabled = !audio.getSoundEnabled();
  audio.setSoundEnabled(enabled);
  soundButton.setAttribute('aria-pressed', String(enabled));
  soundButton.title = enabled ? '关闭落子音效' : '开启落子音效';
  soundButton.setAttribute('aria-label', soundButton.title);
  soundButton.querySelector('.tool-icon').textContent = enabled ? '🔊' : '🔇';
});
voiceButton.addEventListener('click', () => {
  const enabled = !audio.getVoiceEnabled();
  audio.setVoiceEnabled(enabled);
  voiceButton.setAttribute('aria-pressed', String(enabled));
  voiceButton.title = enabled ? '关闭语音提示' : '开启语音提示';
  voiceButton.setAttribute('aria-label', voiceButton.title);
  voiceButton.querySelector('.tool-icon').textContent = enabled ? '🎤' : '🔇';
});
confirmScoreButton.addEventListener('click', () => {
  if (!game.scoring) return;
  finalScore = calculateAreaScore(game.board, game.size, deadStones, komi);
  finishScoring(game);
  render();
  ruleNote.textContent = resultText(finalScore);
  audio.speak(`对局结束。${ruleNote.textContent}如有争议或遗漏标记死棋，可以点击悔棋，继续对弈。`);
});
resumeGameButton.addEventListener('click', () => {
  if (!resumeAfterScoring(game)) return;
  audio.stop();
  deadStones.clear();
  finalScore = null;
  render();
  ruleNote.textContent = '已恢复对弈；请继续处理有争议的棋局。';
  maybeRequestAiMove();
});

boardSizeSelect.addEventListener('change', () => {
  const size = Number(boardSizeSelect.value);
  if (!BOARD_SIZES.includes(size)) throw new Error('不支持的棋盘尺寸。');
  if (size === game.size) return;
  if (editingPosition) {
    window.parent.postMessage({ type: 'go-editor-size', size }, window.location.origin);
    return;
  }
  stopRecordPlayback();
  audio.stop();
  cancelAiWork();
  aiAutoplay = false;
  humanAiPaused = false;
  deadStones.clear();
  finalScore = null;
  game = createGame(size);
  captureTarget = null;
  captureInitialPosition = null;
  captureGoalStatus.hidden = true;
  bankInitialPosition = null;
  bankRecord = null;
  bankMaterials.hidden = true;
  importNotice.hidden = true;
  importTurnControl.hidden = true;
  komi = defaultKomi(size);
  const saved = embedded || saveGoSettings(size, komi);
  render();
  ruleNote.textContent = `已开始新的 ${size} 路棋局，白贴 ${komi} 目。切换棋盘尺寸会重置当前棋局。${saved ? '' : '设置未能保存到其他页面。'}`;
  if (!embedded) maybeRequestAiMove();
});

komiSelect.addEventListener('change', () => {
  const value = Number(komiSelect.value);
  if (!KOMI_OPTIONS.includes(value)) throw new Error('不支持的贴目设置。');
  if (isKomiLocked()) {
    komiSelect.value = String(komi);
    ruleNote.textContent = '棋局开始后贴目已锁定，请先重新开始棋局。';
    return;
  }
  komi = value;
  const saved = embedded || saveGoSettings(game.size, komi);
  render();
  ruleNote.textContent = `本局白贴 ${komi} 目。${saved ? '' : '设置未能保存到其他页面。'}`;
});

importTurnSelect.addEventListener('change', () => {
  const turn = importTurnSelect.value;
  if (turn === game.turn) return;
  if (!window.confirm('更改行棋方会清除已有棋谱、提子数和劫历史，确定继续吗？')) {
    importTurnSelect.value = game.turn;
    return;
  }
  stopRecordPlayback();
  audio.stop();
  cancelAiWork();
  aiAutoplay = false;
  game = createGame(game.size, { board: game.board, turn });
  bankRecord = null;
  bankMaterials.hidden = true;
  if (bankInitialPosition) bankInitialPosition = { ...bankInitialPosition, board: structuredClone(game.board), turn };
  deadStones.clear();
  finalScore = null;
  importNotice.textContent = editorEmbedded
    ? '已更改行棋方，之前的棋谱和劫历史不可用。点击“编辑摆子”返回原题目。'
    : bankInitialPosition
      ? '已更改行棋方；当前局面成为重新开始的起点，之前的棋谱和劫历史不可用。'
      : '已更改行棋方，之前的棋谱和劫历史不可用。请选择课程或教学内容返回。';
  render();
  ruleNote.textContent = `已改为${colorName(turn)}方行棋。`;
  if (mode === 'human-ai' && engineInitPromise) {
    engineInitPromise.then(() => maybeRequestAiMove()).catch(showEngineError);
  }
});

passButton.addEventListener('click', () => {
  if (isAiControlledTurn() || mode === 'ai-ai') return;
  passTurn(game);
  if (game.scoring) {
    deadStones.clear();
    finalScore = null;
  }
  render();
  ruleNote.textContent = game.scoring
    ? '双方连续停着，进入数子确认。标记死棋后确认结果。'
    : `${colorName(otherColor(game.turn))}方停着，现在轮到${colorName(game.turn)}方。`;
  if (game.scoring) audio.speak(ruleNote.textContent);
  maybeRequestAiMove();
});

undoButton.addEventListener('click', () => {
  audio.stop();
  cancelAiWork();
  if (mode === 'ai-ai') aiAutoplay = false;
  const undoCount = mode === 'human-ai' && game.turn === humanColor && game.history.length > 1 ? 2 : 1;
  let undone = false;
  for (let count = 0; count < undoCount; count += 1) undone = undoMove(game) || undone;
  if (!undone) return;
  if (captureTarget && game.board[captureTarget[0]][captureTarget[1]] === WHITE) captureGoalStatus.hidden = true;
  deadStones.clear();
  finalScore = null;
  if (!embedded) humanAiPaused = isAiTurn();
  render();
  ruleNote.textContent = '已撤销上一步。';
});

redoButton.addEventListener('click', () => {
  audio.stop();
  cancelAiWork();
  if (mode === 'ai-ai') aiAutoplay = false;
  const redoCount = mode === 'human-ai' && game.turn === humanColor && game.redoStack.length > 1 ? 2 : 1;
  let redone = false;
  let redoneStone = false;
  for (let count = 0; count < redoCount; count += 1) {
    const targetWasWhite = captureTarget && game.board[captureTarget[0]][captureTarget[1]] === WHITE;
    const movingColor = game.turn;
    if (redoMove(game)) {
      redone = true;
      redoneStone = Boolean(game.lastMove) || redoneStone;
      reportCaptureGoal(targetWasWhite, movingColor);
    }
  }
  if (!redone) return;
  deadStones.clear();
  finalScore = null;
  humanAiPaused = false;
  render();
  ruleNote.textContent = '已重做一步。';
  if (redoneStone) audio.move();
  maybeRequestAiMove();
});

document.getElementById('resetButton').addEventListener('click', () => {
  stopRecordPlayback();
  audio.stop();
  cancelAiWork();
  aiAutoplay = false;
  humanAiPaused = false;
  deadStones.clear();
  finalScore = null;
  game = captureInitialPosition ? structuredClone(captureInitialPosition) : bankInitialPosition
    ? createGame(game.size, { board: bankInitialPosition.board, turn: bankInitialPosition.turn })
    : createGame(game.size);
  captureGoalStatus.hidden = true;
  importNotice.hidden = !bankInitialPosition && !captureInitialPosition;
  importTurnControl.hidden = !bankInitialPosition && !captureInitialPosition;
  render();
  ruleNote.textContent = captureInitialPosition ? '已恢复本题起始局面。' : bankInitialPosition
    ? `已恢复“${bankInitialPosition.label}”的起始局面。`
    : `已重新开始 ${game.size} 路棋局，黑棋先行。`;
  if (!embedded) maybeRequestAiMove();
});

function setMode(nextMode) {
  if (editingPosition) {
    if (!editorLocked) window.parent.postMessage({ type: 'go-editor-start-play', mode: nextMode }, window.location.origin);
    return;
  }
  if (nextMode === mode) return;
  if ((game.scoring || game.finished) && nextMode !== 'manual') {
    ruleNote.textContent = '请先完成数子或重新开始棋局，再切换 AI 模式。';
    return;
  }
  stopRecordPlayback();
  audio.stop();
  cancelAiWork();
  aiAutoplay = false;
  humanAiPaused = false;
  analysisError = '';
  mode = nextMode;
  render();
  if (mode !== 'manual') {
    ruleNote.textContent = '正在本地加载围棋 AI，首次启动需要载入模型…';
    const loading = ensureEngine();
    if (!embedded) renderAiPanel();
    loading.then(() => {
      if (mode !== nextMode) return;
      announceEngineReady();
      render();
      if (mode === 'human-ai') maybeRequestAiMove();
    }).catch(error => {
      if (mode === nextMode) showEngineError(error);
    });
  } else {
    ruleNote.textContent = '双人手动对弈。';
  }
}

function ensureEngine() {
  if (!engineInitPromise) {
    engineError = '';
    engineInitPromise = initializeEngine().then(() => {
      engineReady = true;
    }).catch(error => {
      engineReady = false;
      engineInitPromise = null;
      throw error;
    });
  }
  return engineInitPromise;
}

function announceEngineReady() {
  ruleNote.textContent = mode === 'ai-ai'
    ? '引擎已就绪，点击开始运行黑白双方。'
    : `引擎已就绪，你执${colorName(humanColor)}，AI 执${colorName(otherColor(humanColor))}。`;
}

function showEngineError(error) {
  engineError = error.message;
  if (mode !== 'manual') ruleNote.textContent = `本地 AI 加载失败：${error.message}`;
  if (!embedded) renderAiPanel();
}

function toggleAiAutoplay() {
  if (mode !== 'ai-ai' || game.finished) return;
  if (aiAutoplay) {
    aiAutoplay = false;
    cancelAiWork();
    render();
    ruleNote.textContent = 'AI 对弈已暂停，可继续或悔棋。';
    return;
  }

  cancelAiWork();
  aiAutoplay = true;
  render();
  ruleNote.textContent = '正在启动 AI 对弈…';
  ensureEngine().then(() => {
    if (mode === 'ai-ai' && aiAutoplay) maybeRequestAiMove();
  }).catch(error => {
    if (mode !== 'ai-ai') return;
    aiAutoplay = false;
    render();
    showEngineError(error);
  });
}

function toggleRecordPlayback() {
  if (!bankRecord || !bankInitialPosition) return;
  if (recordPlaybackActive) {
    stopRecordPlayback();
    render();
    ruleNote.textContent = '棋谱自动播放已暂停。';
    return;
  }

  if (!isStoredRecordContinuation()) {
    if ((game.moves.length || game.redoStack.length || game.scoring || game.finished)
      && !window.confirm('从棋谱起点播放会替换当前对局，确定继续吗？')) return;
    try {
      game = prepareStoredRecord();
    } catch (error) {
      ruleNote.textContent = `无法载入棋谱：${error.message}`;
      return;
    }
  }

  audio.stop();
  cancelAiWork();
  aiAutoplay = false;
  humanAiPaused = false;
  deadStones.clear();
  finalScore = null;
  mode = 'manual';
  recordPlaybackActive = true;
  render();
  ruleNote.textContent = '正在自动播放保存的棋谱…';
  const playNextMove = () => {
    if (!recordPlaybackActive) return;
    if (!redoMove(game)) {
      stopRecordPlayback();
      render();
      ruleNote.textContent = '棋谱自动播放完成。';
      return;
    }
    if (game.lastMove) audio.move();
    render();
    if (game.redoStack.length) {
      recordPlaybackTimer = window.setTimeout(playNextMove, 700);
    } else {
      stopRecordPlayback();
      render();
      ruleNote.textContent = '棋谱自动播放完成。';
    }
  };
  playNextMove();
}

function cancelAiWork() {
  aiRequestToken += 1;
  if (aiTimer !== null) {
    window.clearTimeout(aiTimer);
    aiTimer = null;
  }
  if (!embedded && requestPurpose) currentAnalysis = null;
  cancelActiveAiRequest?.();
  cancelActiveAiRequest = null;
  requestPurpose = null;
}

function isAiTurn() {
  return mode === 'human-ai' && game.turn !== humanColor && !game.finished && !game.scoring;
}

function isAiAiRunning() {
  return mode === 'ai-ai' && aiAutoplay && !game.finished && !game.scoring;
}

function isAiControlledTurn() {
  return isAiTurn() || isAiAiRunning();
}

function isKomiLocked() {
  return game.moves.length > 0 || game.redoStack.length > 0 || game.scoring || game.finished || aiAutoplay || requestPurpose === 'move';
}

function beginAiRequest(purpose) {
  const token = ++aiRequestToken;
  let aborted = false;
  const listeners = new Set();
  cancelActiveAiRequest = () => {
    aborted = true;
    for (const listener of listeners) listener();
    listeners.clear();
  };
  requestPurpose = purpose;
  const signal = {
    get aborted() { return aborted; },
    addAbortListener(listener) {
      if (aborted) {
        listener();
        return () => {};
      }
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };
  return { token, signal };
}

function selectedLimits() {
  const value = mode === 'human-ai' ? humanAiEffort.value : game.turn === BLACK ? blackAiEffort.value : whiteAiEffort.value;
  const limits = searchLimits[value];
  if (!limits) throw new Error('不支持的 AI 思考量。');
  return limits;
}

function maybeRequestAiMove() {
  if (!embeddedActive || !isAiControlledTurn() || !engineReady || cancelActiveAiRequest || humanAiPaused) return;
  const { token, signal } = beginAiRequest('move');
  const key = positionKey;
  ruleNote.textContent = '本地 AI 正在思考…';
  render();
  const movingColor = game.turn;
  const options = embedded ? undefined : {
    ...selectedLimits(),
    onProgress: analysis => {
      if (token !== aiRequestToken || key !== positionKey) return;
      currentAnalysis = analysis;
      renderAiPanel();
    }
  };
  analyzePosition(toEnginePosition(game, komi), signal, options).then(analysis => {
    if (token !== aiRequestToken || !isAiControlledTurn()) return;
    const result = applyEngineMove(game, analysis);
    if (!result) throw new Error('引擎未返回合法着法');
    cancelActiveAiRequest = null;
    requestPurpose = null;
    if (game.scoring) {
      aiAutoplay = false;
      deadStones.clear();
      finalScore = null;
      render();
      ruleNote.textContent = '双方连续停着，进入数子确认。标记死棋后确认结果。';
      audio.speak(ruleNote.textContent);
      return;
    }
    render();
    ruleNote.textContent = mode === 'ai-ai'
      ? `${colorName(movingColor)}方 AI 已${result.pass ? '停着' : '落子'}，搜索 ${analysis.rootVisits} 次。`
      : `本地 AI 已${result.pass ? '停着' : '落子'}（搜索 ${analysis.rootVisits} 次）。`;
    if (!result.pass) audio.move();
    if (mode === 'ai-ai' && aiAutoplay) {
      aiTimer = window.setTimeout(() => {
        aiTimer = null;
        maybeRequestAiMove();
      }, 450);
    }
  }).catch(error => {
    if (token !== aiRequestToken) return;
    cancelActiveAiRequest = null;
    requestPurpose = null;
    if (error?.name === 'KataGoCanceledError') return;
    if (mode === 'ai-ai') aiAutoplay = false;
    if (!embedded) {
      analysisError = error.message;
      if (mode === 'human-ai') humanAiPaused = true;
    }
    render();
    ruleNote.textContent = `本地 AI 分析失败：${error.message}`;
  });
}

function syncAnalysisPosition() {
  const key = JSON.stringify(toEnginePosition(game, komi));
  if (key === positionKey) return;
  if (requestPurpose === 'review') cancelAiWork();
  positionKey = key;
  currentAnalysis = null;
  analysisError = '';
}

function maybeRequestPositionAnalysis() {
  if (embedded || mode === 'manual' || !engineReady || game.scoring || game.finished
    || isAiControlledTurn() || cancelActiveAiRequest || currentAnalysis || analysisError) return;
  const key = positionKey;
  const { token, signal } = beginAiRequest('review');
  renderAiPanel();
  const onProgress = analysis => {
    if (token !== aiRequestToken || key !== positionKey) return;
    currentAnalysis = analysis;
    renderAiPanel();
  };
  analyzePosition(toEnginePosition(game, komi), signal, { ...selectedLimits(), onProgress }).then(analysis => {
    if (token !== aiRequestToken || key !== positionKey) return;
    cancelActiveAiRequest = null;
    requestPurpose = null;
    currentAnalysis = analysis;
    render();
  }).catch(error => {
    if (token !== aiRequestToken) return;
    cancelActiveAiRequest = null;
    requestPurpose = null;
    if (error?.name === 'KataGoCanceledError') return;
    analysisError = error.message;
    render();
  });
}

function renderAiPanel() {
  aiPanel.hidden = embedded || mode === 'manual';
  if (aiPanel.hidden) return;
  humanAiSettings.hidden = mode !== 'human-ai';
  aiAiSettings.hidden = mode !== 'ai-ai';
  humanColorSelect.value = humanColor;
  humanAiResume.hidden = mode !== 'human-ai' || !humanAiPaused || !isAiTurn();
  const info = engineReady ? getEngineInfo() : null;
  aiEngineStatus.textContent = engineError ? `引擎错误：${engineError}`
    : info?.backendNote || '';
  analysisStatus.textContent = analysisError ? `分析失败：${analysisError}` : '';
  const rate = currentAnalysis?.rootWinRate;
  const lead = currentAnalysis?.rootScoreLead;
  const visits = currentAnalysis?.rootVisits;
  analysisWinRate.textContent = Number.isFinite(rate) ? `${(rate * 100).toFixed(1)}%` : '—';
  analysisLead.textContent = Number.isFinite(lead)
    ? lead === 0 ? '均势' : `${lead > 0 ? '黑' : '白'} +${Math.abs(lead).toFixed(1)} 目`
    : '—';
  analysisVisits.textContent = Number.isFinite(visits) ? `${visits} 次` : '—';
  analysisCandidates.hidden = !showCandidates.checked;
  if (showCandidates.checked) {
    const candidates = [...(currentAnalysis?.moves || [])].sort((a, b) => a.order - b.order);
    analysisCandidates.textContent = candidates.length
      ? candidates.map(move => {
        const valid = Number.isInteger(move.x) && Number.isInteger(move.y)
          && move.x >= 0 && move.y >= 0 && move.x < game.size && move.y < game.size;
        const point = valid ? `${coordinateName(move.x)}${game.size - move.y}` : move.x === -1 && move.y === -1 ? '停着' : '无效坐标';
        return `${point}（${move.visits}次）`;
      }).join('、')
      : '暂无候选落点。';
  }
  reanalyzeButton.disabled = !engineReady || game.scoring || game.finished || isAiControlledTurn();
}

function render() {
  if (!embedded) syncAnalysisPosition();
  const scoringSuspects = game.scoring ? findScoringSuspects() : new Set();
  renderBoard(scoringSuspects);
  renderStatus();
  renderMoves();
  blackCaptures.textContent = game.captures[BLACK];
  whiteCaptures.textContent = game.captures[WHITE];
  renderScorePanel(scoringSuspects);
  undoButton.disabled = recordPlaybackActive || game.history.length === 0;
  redoButton.disabled = recordPlaybackActive || game.redoStack.length === 0;
  passButton.disabled = recordPlaybackActive || game.finished || game.scoring || isAiControlledTurn() || mode === 'ai-ai';
  document.getElementById('resetButton').disabled = recordPlaybackActive;
  gameModeTitle.textContent = mode === 'human-ai' ? '人机对弈' : mode === 'ai-ai' ? 'AI 自动对弈' : '对弈练习';
  document.title = `${gameModeTitle.textContent} | MindsEvo 围棋`;
  manualModeButton.classList.toggle('is-active', mode === 'manual');
  manualModeButton.setAttribute('aria-pressed', String(mode === 'manual'));
  humanAiModeButton.classList.toggle('is-active', mode === 'human-ai');
  humanAiModeButton.setAttribute('aria-pressed', String(mode === 'human-ai'));
  humanAiModeButton.disabled = recordPlaybackActive || game.scoring || game.finished;
  humanAiModeButton.title = `使用本地 AI 进行 ${game.size} 路人机对弈`;
  aiAiModeButton.classList.toggle('is-active', mode === 'ai-ai');
  aiAiModeButton.setAttribute('aria-pressed', String(mode === 'ai-ai'));
  aiAiModeButton.disabled = recordPlaybackActive || game.scoring || game.finished;
  updateAutoplayButton();
  boardSizeSelect.value = String(game.size);
  importTurnSelect.value = game.turn;
  komiSelect.value = String(komi);
  komiSelect.disabled = recordPlaybackActive || isKomiLocked();
  komiSelect.title = komiSelect.disabled ? '对局开始后锁定，请重新开始后修改' : '选择白方贴目';
  if (editingPosition) {
    turnStone.hidden = true;
    turnText.textContent = '编辑摆子';
    turnIndicator.setAttribute('aria-label', turnText.textContent);
    gameStatus.textContent = editorLocked ? '请先连接题库服务' : '单击摆子，双击删除';
    for (const control of [document.getElementById('resetButton'), undoButton, redoButton, passButton,
      komiSelect]) control.disabled = true;
    for (const control of [manualModeButton, humanAiModeButton, aiAiModeButton]) control.disabled = editorLocked;
    boardSizeSelect.disabled = editorLocked;
  } else {
    document.getElementById('resetButton').disabled = recordPlaybackActive;
    manualModeButton.disabled = recordPlaybackActive;
    boardSizeSelect.disabled = recordPlaybackActive || editorEmbedded;
  }
  if (!embedded) {
    renderAiPanel();
    queueMicrotask(maybeRequestPositionAnalysis);
  }
  if (embedded) window.parent.postMessage({ type: 'go-play-state', mode, aiDisabled: game.scoring || game.finished }, window.location.origin);
}

function renderBoard(scoringSuspects = game.scoring ? findScoringSuspects() : new Set()) {
  const reuseEditorGrid = editingPosition && editorGrid?.size === game.size;
  if (!reuseEditorGrid) {
    boardElement.replaceChildren();
    boardCoordinates.replaceChildren();
    editorGrid = editingPosition ? { size: game.size, points: [] } : null;
  }
  const moveNumbers = new Map();
  const captureGroup = new Set(captureTarget && game.board[captureTarget[0]][captureTarget[1]] === WHITE
    ? getGroupInfo(game.board, ...captureTarget).stones.map(stone => `${stone.row},${stone.col}`) : []);
  if (showMoveNumbers) {
    game.moves.forEach((move, index) => {
      if (!move.pass) moveNumbers.set(`${move.row},${move.col}`, { color: move.color, number: index + 1 });
    });
  }
  boardElement.style.setProperty('--size', game.size);
  boardElement.setAttribute('aria-label', `${game.size} 路围棋棋盘`);

  if (!reuseEditorGrid) renderBoardGrid(boardElement, boardCoordinates, game.size);

  for (let row = 0; row < game.size; row += 1) {
    for (let col = 0; col < game.size; col += 1) {
      const button = reuseEditorGrid ? editorGrid.points[row * game.size + col] : document.createElement('button');
      if (reuseEditorGrid) button.replaceChildren();
      button.type = 'button';
      button.className = 'intersection';
      button.style.left = `${4 + (92 * col / (game.size - 1))}%`;
      button.style.top = `${4 + (92 * row / (game.size - 1))}%`;
      const key = `${row},${col}`;
      const isDead = deadStones.has(key);
      const isSuspect = scoringSuspects.has(key);
      const stone = game.board[row][col];
      const target = editingPosition && editorTarget?.row === row && editorTarget?.col === col;
      const captureGoal = captureGroup.has(key);
      const recordedMove = moveNumbers.get(key);
      const number = stone && recordedMove?.color === stone ? recordedMove.number : null;
      button.setAttribute('aria-label', `${coordinateName(col)} ${game.size - row}${stone ? `，${colorName(stone)}棋${number ? `，第 ${number} 手` : ''}${isDead ? '，标记为死棋' : ''}${isSuspect ? '，仅剩一气，请确认是否为死棋' : ''}` : '，空位'}${target || captureGoal ? '，目标棋子' : ''}`);
      if (isDead) button.classList.add('dead-selected');
      if (isSuspect) button.classList.add('scoring-suspect');
      if (target) button.classList.add('editor-target');
      if (captureGoal) button.classList.add('capture-target');
      if (target && !stone) button.classList.add('empty-editor-target');
      if (number) button.classList.add('has-move-number');
      button.disabled = editingPosition ? editorLocked : recordPlaybackActive || game.finished || (game.scoring
        ? !game.board[row][col]
        : Boolean(game.board[row][col]) || isAiControlledTurn() || mode === 'ai-ai');
      if (!reuseEditorGrid) {
        button.addEventListener('click', () => handleIntersection(row, col));
        if (editorEmbedded) {
          button.addEventListener('dblclick', () => {
            if (editingPosition && !editorLocked) {
              window.parent.postMessage({ type: 'go-editor-remove', row, col }, window.location.origin);
            }
          });
        }
      }

      if (stone) {
        const stoneElement = document.createElement('span');
        stoneElement.className = `stone ${stone === BLACK ? 'black-stone' : 'white-stone'}`;
        button.append(stoneElement);
      }
      if (game.lastMove?.row === row && game.lastMove?.col === col) {
        const marker = document.createElement('span');
        marker.className = 'last-mark';
        button.append(marker);
      }
      if (number) {
        const numberElement = document.createElement('span');
        numberElement.className = `stone-move-number ${stone === BLACK ? 'on-black' : 'on-white'}${number >= 100 ? ' is-long' : ''}`;
        numberElement.textContent = String(number);
        numberElement.setAttribute('aria-hidden', 'true');
        button.append(numberElement);
      }
      if (isDead) {
        const deadMark = document.createElement('span');
        deadMark.className = 'dead-mark';
        deadMark.textContent = '×';
        button.append(deadMark);
      }
      if (!reuseEditorGrid) {
        boardElement.append(button);
        if (editorGrid) editorGrid.points.push(button);
      }
    }
  }
}

function handleIntersection(row, col) {
  if (editingPosition) {
    if (!editorLocked) window.parent.postMessage({ type: 'go-editor-point', row, col }, window.location.origin);
    return;
  }
  if (game.scoring) {
    toggleDeadGroup(row, col);
    render();
    ruleNote.textContent = '已更新死棋标记；确认结果前可以继续调整。';
    return;
  }
  if (isAiControlledTurn() || mode === 'ai-ai') return;
  const targetWasWhite = captureTarget && game.board[captureTarget[0]][captureTarget[1]] === WHITE;
  const movingColor = game.turn;
  const priorCaptures = game.captures[game.turn];
  if (playStone(game, row, col)) {
    const taken = game.captures[game.turn] - priorCaptures;
    render();
    ruleNote.textContent = taken ? `${colorName(otherColor(game.turn))}方被提 ${taken} 子。` : '落子完成。';
    audio.move();
    reportCaptureGoal(targetWasWhite, movingColor);
    maybeRequestAiMove();
  } else {
    ruleNote.textContent = '此处不能落子：请检查是否已有棋子、自杀禁入或违反劫规则。';
  }
}

function reportCaptureGoal(targetWasWhite, movingColor) {
  if (!targetWasWhite || mode !== 'human-ai' || humanColor !== BLACK || movingColor !== BLACK
    || game.board[captureTarget[0]][captureTarget[1]] === WHITE) return;
  captureGoalStatus.hidden = false;
  captureGoalStatus.textContent = '完成提子！黑棋提走了目标白棋串。';
  audio.speak(captureGoalStatus.textContent);
}

function renderStatus() {
  turnStone.className = `turn-stone ${game.turn === BLACK ? 'black-stone' : 'white-stone'}`;
  turnStone.hidden = game.finished || game.scoring;
  turnText.textContent = game.finished
    ? '本局已结束'
    : game.scoring ? '终局数子'
      : '行棋';
  turnIndicator.setAttribute('aria-label', game.finished || game.scoring ? turnText.textContent : `${colorName(game.turn)}方行棋`);
  gameStatus.textContent = game.finished
    ? finalScore ? finalScore.winner ? `${colorName(finalScore.winner)}方胜` : '和棋' : '本局已结束'
    : game.scoring ? '标记死棋并确认胜负'
    : mode === 'ai-ai' ? aiAutoplay ? '本地 AI 分析中' : 'AI 对弈已暂停'
      : isAiTurn() ? humanAiPaused ? '已暂停，等待 AI 继续' : '本地分析中'
      : game.consecutivePasses === 1 ? '对方已停着' : '';
}

function renderScorePanel(scoringSuspects) {
  const visible = game.scoring || Boolean(finalScore);
  scorePanel.hidden = !visible;
  if (!visible) return;
  const score = finalScore || calculateAreaScore(game.board, game.size, deadStones, komi);
  blackAreaScore.textContent = `${score.blackArea} 目`;
  whiteAreaScore.textContent = `${score.whiteArea} + ${score.komi.toFixed(1)} = ${score.whiteScore.toFixed(1)} 目`;
  neutralAreaScore.textContent = `${score.neutralPoints} 目`;
  scoringHint.hidden = !game.scoring || scoringSuspects.size === 0;
  confirmScoreButton.hidden = !game.scoring;
  resumeGameButton.hidden = !game.scoring;
}

function findScoringSuspects() {
  const board = game.board.map((row, rowIndex) =>
    row.map((stone, colIndex) => deadStones.has(`${rowIndex},${colIndex}`) ? null : stone));
  const visited = new Set();
  const suspects = new Set();
  for (let row = 0; row < game.size; row += 1) {
    for (let col = 0; col < game.size; col += 1) {
      if (!board[row][col] || visited.has(`${row},${col}`)) continue;
      const group = getGroupInfo(board, row, col);
      for (const stone of group.stones) {
        const key = `${stone.row},${stone.col}`;
        visited.add(key);
        if (group.liberties.length === 1) suspects.add(key);
      }
    }
  }
  return suspects;
}

function toggleDeadGroup(row, col) {
  const group = getGroupStones(game.board, row, col);
  if (!group.length) return;
  const groupKeys = group.map(stone => `${stone.row},${stone.col}`);
  const remove = groupKeys.every(key => deadStones.has(key));
  for (const key of groupKeys) {
    if (remove) deadStones.delete(key);
    else deadStones.add(key);
  }
}

function resultText(score) {
  if (!score.winner) return `和棋：黑 ${score.blackScore.toFixed(1)} 目，白 ${score.whiteScore.toFixed(1)} 目。`;
  return `${colorName(score.winner)}方胜 ${score.difference.toFixed(1)} 目（黑 ${score.blackScore.toFixed(1)}，白 ${score.whiteScore.toFixed(1)}，含 ${score.komi.toFixed(1)} 贴目）。`;
}

function renderMoves() {
  const savedMoves = !embedded && !game.moves.length && bankInitialPosition ? bankRecord?.moves : null;
  const moves = savedMoves?.length ? savedMoves : game.moves;
  moveCount.textContent = `${moves.length} 手${savedMoves?.length ? '（棋谱）' : ''}`;
  moveList.replaceChildren();
  if (!moves.length) {
    const empty = document.createElement('li');
    empty.className = 'move-empty';
    empty.textContent = '棋局开始后，落子记录会显示在这里。';
    moveList.append(empty);
  } else {
    moves.forEach((move, index) => {
      const item = document.createElement('li');
      item.className = 'move-item';
      const number = document.createElement('span');
      number.className = 'move-number';
      number.textContent = `${index + 1}.`;
      const color = document.createElement('span');
      color.className = 'move-color';
      color.textContent = move.color === BLACK ? '黑' : '白';
      const coordinate = document.createElement('span');
      coordinate.className = 'move-coordinate';
      coordinate.textContent = move.pass ? '停着' : `${coordinateName(move.col)} ${game.size - move.row}`;
      item.append(number, color, coordinate);
      moveList.append(item);
    });
  }
  moveList.scrollTop = savedMoves?.length ? 0 : moveList.scrollHeight;
  if (editorEmbedded) {
    window.parent.postMessage({
      type: 'go-editor-moves', size: game.size,
      moves: game.moves.map(move => ({ ...move })), showMoveNumbers,
      ...(!game.moves.length && isStoredRecordContinuation() ? { recordMoves: bankRecord.moves.map(move => ({ ...move })) } : {})
    }, window.location.origin);
  }
}

function setMoveNumbersVisible(visible) {
  showMoveNumbers = visible;
  moveNumbersButton.setAttribute('aria-pressed', String(showMoveNumbers));
  moveNumbersButton.title = showMoveNumbers ? '点击隐藏棋子编号' : '点击显示棋子编号';
  moveNumbersIndicator.textContent = showMoveNumbers ? '编号开' : '编号关';
  renderBoard();
}

function colorName(color) {
  return color === BLACK ? '黑' : '白';
}

function otherColor(color) {
  return color === BLACK ? WHITE : BLACK;
}

function replayStoredRecord(initial, record) {
  if (!Array.isArray(record?.moves)) throw new Error('棋谱着法无效。');
  const replay = createGame(initial.size, { board: initial.board, turn: initial.turn });
  for (const move of record.moves) {
    if (replay.turn !== move.color || !(move.pass ? passTurn(replay) : playStone(replay, move.row, move.col))) {
      throw new Error('棋谱包含非法着法。');
    }
  }
  return replay;
}

function prepareStoredRecord() {
  const replay = replayStoredRecord(
    createGame(game.size, { board: bankInitialPosition.board, turn: bankInitialPosition.turn }), bankRecord
  );
  while (undoMove(replay)) {}
  return replay;
}

function isStoredRecordContinuation() {
  if (!bankRecord || !game.redoStack.length) return false;
  const sameMove = (move, index) => {
    const saved = bankRecord.moves[index];
    return move && saved && move.color === saved.color && move.pass === saved.pass
      && (move.pass || (move.row === saved.row && move.col === saved.col));
  };
  if (!game.moves.every(sameMove) || game.moves.length + game.redoStack.length !== bankRecord.moves.length) return false;
  return [...game.redoStack].reverse().every((state, index) =>
    state.moves.length === game.moves.length + index + 1 && sameMove(state.moves.at(-1), state.moves.length - 1));
}

function stopRecordPlayback() {
  if (recordPlaybackTimer !== null) window.clearTimeout(recordPlaybackTimer);
  recordPlaybackTimer = null;
  recordPlaybackActive = false;
}

function updateAutoplayButton() {
  aiRunButton.hidden = editorEmbedded ? mode !== 'ai-ai' : embedded && mode !== 'ai-ai';
  if (mode === 'ai-ai') {
    aiRunButton.disabled = game.finished || game.scoring;
    aiRunButton.title = aiAutoplay ? '暂停 AI 对弈' : '开始或继续 AI 对弈';
    aiRunButton.querySelector('.tool-icon').textContent = aiAutoplay ? 'Ⅱ' : '▶';
  } else {
    aiRunButton.disabled = !bankRecord;
    aiRunButton.title = !bankRecord ? '请先选择包含已保存棋谱的题目'
      : recordPlaybackActive ? '暂停棋谱自动播放'
        : game.redoStack.length && game.moves.length ? '继续播放棋谱' : '自动播放棋谱';
    aiRunButton.querySelector('.tool-icon').textContent = recordPlaybackActive ? 'Ⅱ' : '▶';
  }
  aiRunButton.setAttribute('aria-label', aiRunButton.title);
}

if (embedded) {
  window.addEventListener('go-stop-game-audio', audio.stop);
  window.addEventListener('message', event => {
    if (event.origin !== window.location.origin || event.source !== window.parent) return;
    if (editorEmbedded && event.data?.type === 'go-editor-position') {
      try {
        const position = event.data.game;
        stopRecordPlayback();
        game = createGame(position.size, { board: position.board, turn: position.turn });
        komi = defaultKomi(game.size);
        editorTarget = event.data.target;
        editorLocked = Boolean(event.data.locked);
        bankInitialPosition = null;
        bankRecord = null;
        editingPosition = true;
        document.body.classList.add('go-editor-editing');
        embeddedActive = false;
        cancelAiWork();
        audio.stop();
        aiAutoplay = false;
        humanAiPaused = false;
        mode = 'manual';
        importNotice.hidden = true;
        importTurnControl.hidden = true;
        ruleNote.textContent = '摆子用于编辑题目；可直接选择对弈模式开始对弈。';
        render();
      } catch (error) {
        window.parent.postMessage({ type: 'go-play-position-error', message: error.message }, window.location.origin);
      }
    } else if (editorEmbedded && event.data?.type === 'go-editor-request-snapshot' && embeddedActive && !editingPosition) {
      stopRecordPlayback();
      cancelAiWork();
      audio.stop();
      aiAutoplay = false;
      humanAiPaused = true;
      render();
      window.parent.postMessage({ type: 'go-editor-snapshot', game, komi }, window.location.origin);
    } else if (editorEmbedded && event.data?.type === 'go-editor-request-record' && embeddedActive && !editingPosition) {
      const initial = game.history[0] || game;
      window.parent.postMessage({
        type: 'go-editor-record', initial, moves: game.moves, komi, recordSize: game.size,
        ...(event.data.requestId !== undefined ? { requestId: event.data.requestId } : {})
      }, window.location.origin);
    } else if (editorEmbedded && event.data?.type === 'go-editor-toggle-move-numbers') {
      setMoveNumbersVisible(Boolean(event.data.show));
    } else if (editorEmbedded && event.data?.type === 'go-editor-set-record' && embeddedActive && !editingPosition) {
      try {
        replayStoredRecord(createGame(game.size, { board: bankInitialPosition.board, turn: bankInitialPosition.turn }), event.data.record);
        bankRecord = event.data.record;
        render();
      } catch (error) {
        window.parent.postMessage({ type: 'go-play-position-error', message: error.message }, window.location.origin);
      }
    } else if (event.data?.type === 'go-play-position' && ['manual', 'human-ai', 'ai-ai'].includes(event.data.mode)) {
      const position = event.data.game;
      let prepared = position;
      try {
        createGame(position.size, { board: position.board, turn: position.turn });
        if (![BLACK, WHITE].includes(position.turn) || !Array.isArray(position.moves)
          || !Array.isArray(position.history) || !Array.isArray(position.redoStack)
          || !Number.isInteger(position.captures?.[BLACK]) || !Number.isInteger(position.captures?.[WHITE])
          || !KOMI_OPTIONS.includes(event.data.komi)) {
          throw new Error('棋局历史或贴目无效。');
        }
        const target = event.data.captureTarget;
        if (target != null && (!Array.isArray(target) || target.length !== 2
          || !target.every(value => Number.isInteger(value) && value >= 0 && value < position.size)
          || position.board[target[0]][target[1]] !== WHITE)) {
          throw new Error('提子目标无效。');
        }
        if (editorEmbedded && event.data.record) {
          const hasPositionMoves = position.moves.length || position.history.length || position.redoStack.length;
          if (!hasPositionMoves && (position.previousPositionKey || position.captures.B || position.captures.W)) {
            throw new Error('棋谱与初始局面不匹配。');
          }
          if (!hasPositionMoves) {
            prepared = replayStoredRecord(position, event.data.record);
            while (undoMove(prepared)) {}
          } else {
            const initial = position.history[0] || position;
            if (event.data.record.turn !== initial.turn || event.data.record.komi !== event.data.komi) {
              throw new Error('棋谱与最终局面不匹配。');
            }
            const replayed = replayStoredRecord(createGame(position.size, {
              board: initial.board, turn: event.data.record.turn
            }), event.data.record);
            if (JSON.stringify(replayed.board) !== JSON.stringify(position.board)) {
              throw new Error('棋谱与最终局面不匹配。');
            }
          }
        }
      } catch (error) {
        ruleNote.textContent = `无法导入教学局面：${error.message}`;
        window.parent.postMessage({ type: 'go-play-position-error', message: error.message }, window.location.origin);
        return;
      }
      stopRecordPlayback();
      audio.stop();
      cancelAiWork();
      aiAutoplay = false;
      editingPosition = false;
      if (editorEmbedded) document.body.classList.remove('go-editor-editing');
      game = prepared;
      if (editorEmbedded) {
        const initial = position.history[0] || position;
        bankInitialPosition = { board: structuredClone(initial.board), turn: initial.turn, label: '当前题目' };
        bankRecord = event.data.record || null;
        bankMaterials.hidden = true;
      }
      captureTarget = event.data.captureTarget || null;
      captureInitialPosition = captureTarget ? structuredClone(position) : null;
      captureGoalStatus.hidden = true;
      if (captureTarget) humanColor = BLACK;
      komi = event.data.komi;
      deadStones.clear();
      finalScore = null;
      const resumed = game.scoring || game.finished;
      if (resumed) {
        game.scoring = false;
        game.finished = false;
        game.consecutivePasses = 0;
        game.redoStack = [];
      }
      const invalid = game.board.some((row, r) => row.some((stone, c) =>
        stone && getGroupInfo(game.board, r, c).liberties.length === 0));
      const initialBoard = game.history[0]?.board || game.board;
      const historyUnknown = initialBoard.some(row => row.some(Boolean));
      importNotice.hidden = false;
      importTurnControl.hidden = false;
      importNotice.textContent = [
        editorEmbedded ? '已载入编辑局面；点击“编辑摆子”保留当前局面。' : '已载入教学局面；选择课程或教学内容可返回。',
        resumed ? '原局面处于数子或终局，已恢复为可落子状态。' : '',
        historyUnknown ? '示意局面仅包含示例内棋谱，之前的劫争无法判断；可选择行棋方。' : '',
        invalid ? '示意图含无气棋串，并非合法实战局面，AI 结果可能不可靠。' : ''
      ].filter(Boolean).join(' ');
      embeddedActive = true;
      ruleNote.textContent = '已载入教学局面，可以继续对弈。';
      setMode(event.data.mode);
      render();
      if (mode === 'human-ai' && engineInitPromise) {
        engineInitPromise.then(() => {
          if (embeddedActive && mode === 'human-ai') maybeRequestAiMove();
        }).catch(showEngineError);
      }
    } else if (event.data?.type === 'go-play-suspend') {
      stopRecordPlayback();
      embeddedActive = false;
      aiAutoplay = false;
      cancelAiWork();
      render();
      ruleNote.textContent = '对弈已暂停；返回对弈后可继续。';
    }
  });
  const reportHeight = () => window.parent.postMessage({
    type: 'go-play-height',
    height: editorEmbedded
      ? Math.ceil(document.querySelector('.play-shell').getBoundingClientRect().bottom + window.scrollY)
      : Math.ceil(document.body.scrollHeight)
  }, window.location.origin);
  new ResizeObserver(reportHeight).observe(document.body);
  window.addEventListener('resize', reportHeight);
}
window.addEventListener('pagehide', audio.stop);
render();
if (embedded) window.parent.postMessage({ type: 'go-play-ready' }, window.location.origin);