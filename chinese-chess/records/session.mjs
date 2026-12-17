import { getGameStatus, isTerminalGameStatus } from '../core.mjs';
import { createRecordsStore } from './store.mjs';

export function createLearningSession(restoredId, report, store = createRecordsStore()) {
  let id = restoredId || null;
  function perform(action) {
    try { action(); report(''); }
    catch (error) { report(`学习记录保存失败：${error.message}`); }
  }
  return {
    get id() { return id; },
    start(puzzle, fen) {
      id = null;
      perform(() => { id = store.begin(puzzle, fen); });
    },
    reset(game, puzzle, fen) {
      if (!puzzle) { id = null; report(''); return; }
      perform(() => {
        const data = store.read();
        const activity = data.activities.find(item => item.id === id);
        if (id && !activity) throw new Error('学习记录不存在');
        if (!activity || activity.userId !== data.activeUser) id = store.begin(puzzle, fen);
        store.update(id, { moves: [], completed: isTerminalGameStatus(getGameStatus(game)) });
      });
    },
    sync(game, puzzle, fen) {
      perform(() => {
        if (!id) {
          if (!game.history.length) return;
          id = store.begin(puzzle, fen);
        }
        store.update(id, {
          moves: game.history.map(({ from, to }) => ({ from, to })),
          completed: isTerminalGameStatus(getGameStatus(game))
        });
      });
    },
    setDifficulty(level) {
      if (id && ['L1', 'L2', 'L3'].includes(level)) perform(() => {
        const activity = store.read().activities.find(item => item.id === id);
        if (!activity) throw new Error('学习记录不存在');
        if (activity.difficulty === '未分级') store.update(id, { difficulty: level });
      });
    }
  };
}
