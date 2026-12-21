import { validateLibertiesBank } from './liberties-schema.mjs';

const demoCases = [[0], [1, 2], [3], [4, 5]];

export function validateSuicideBank(bank) {
  validateLibertiesBank(bank);
  if (bank.demos.length !== demoCases.length || bank.practices.length !== 5
    || bank.demos.some((demo, index) => demo.steps.length !== demoCases[index].length * 2)
    || bank.practices.some(practice => practice.steps?.length !== 2)
    || bank.quizzes?.length !== 5
    || bank.quizzes.some(quiz => quiz.steps?.length !== 2)) {
    throw new Error('禁入点题库的题目结构与课程步骤不匹配。');
  }
  return bank;
}
