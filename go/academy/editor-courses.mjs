import { validateLibertiesBank } from './liberties-schema.mjs';
import { validateEditorBank } from './editor-bank.mjs?v=deleted-entries-1';
import { validateBoardBank } from './board-schema.mjs?v=free-placement-1';
import { validateCaptureBank } from './capture-schema.mjs';
import { validateSuicideBank } from './suicide-schema.mjs?v=tiger-04-1';
import { validateKoBank } from './ko-schema.mjs';

export const editorCourses = {
  liberties: { title: '气与连接', file: 'liberties-bank.mjs', validate: validateLibertiesBank },
  board: { title: '棋盘与落子', file: 'board-bank.mjs', validate: validateBoardBank, version: 'free-placement-1' },
  capture: { title: '打吃与提子', file: 'capture-bank.mjs', validate: validateCaptureBank },
  suicide: { title: '禁入点', file: 'suicide-bank.mjs', validate: validateSuicideBank, version: 'tiger-04-1' },
  pass: { title: '停着与终局', file: 'pass-bank.mjs', validate: bank => validateEditorBank(bank, 'pass') },
  score: { title: '数子与胜负', file: 'score-bank.mjs', validate: bank => validateEditorBank(bank, 'score') },
  life: { title: '双眼与经典眼形', group: 'shape-basics.html', file: 'life-bank.mjs', validate: validateLibertiesBank },
  ko: { title: '打劫', group: 'shape-basics.html', file: 'ko-bank.mjs', validate: validateKoBank }
};

export const editorCourseGroup = id => editorCourses[id].group || 'basic-rules.html';
