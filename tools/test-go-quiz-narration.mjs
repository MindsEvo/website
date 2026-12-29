import assert from 'node:assert/strict';
import { quizNarration } from '../go/academy/quiz-narration.mjs';

assert.equal(
  quizNarration('棋子有几口气？', ['2口', '3口', '4口']),
  '棋子有几口气？ 选项一，二口。选项二，三口。选项三，四口。'
);
assert.equal(
  quizNarration('九路棋盘有多少交叉点？', ['81 个', '36 个', '169 个']),
  '九路棋盘有多少交叉点？ 选项一，八十一 个。选项二，三十六 个。选项三，一百六十九 个。'
);

console.log('Go quiz narration passed: option labels and numeric answers use Chinese speech text.');
