import { validateLibertiesBank } from './liberties-schema.mjs';
import { validateEditorBank } from './editor-bank.mjs?v=score-directory-1';
import { validateBoardBank } from './board-schema.mjs';
import { validateCaptureBank } from './capture-schema.mjs';
import { validateSuicideBank } from './suicide-schema.mjs?v=tiger-04-1';
import { validateKoBank } from './ko-schema.mjs';

export const editorCourses = {
  liberties: { title: '气与棋串', file: 'liberties-bank.mjs', validate: validateLibertiesBank },
  board: { title: '棋盘与落子', file: 'board-bank.mjs', validate: validateBoardBank },
  capture: { title: '提子', file: 'capture-bank.mjs', validate: validateCaptureBank },
  suicide: { title: '禁入点', file: 'suicide-bank.mjs', validate: validateSuicideBank, version: 'tiger-04-1' },
  ko: { title: '打劫', file: 'ko-bank.mjs', validate: validateKoBank },
  score: { title: '数子与胜负', file: 'score-bank.mjs', validate: bank => validateEditorBank(bank, 'score') },
  life: { title: '双眼与经典眼形', group: 'shape-basics.html', file: 'life-bank.mjs', validate: validateLibertiesBank }
};

export const editorCourseGroup = id => editorCourses[id].group || 'basic-rules.html';
