import { validateLibertiesBank } from './liberties-schema.mjs';

const demoSteps = [6, 4, 2, 4];

export function validateSuicideBank(bank) {
  validateLibertiesBank(bank);
  if (bank.demos.length !== demoSteps.length || bank.practices.length !== 9
    || bank.demos.some((demo, index) => demo.steps.length !== demoSteps[index])
    || bank.practices.some(practice => practice.steps?.length !== 2)
    || bank.quizzes?.length !== 5
    || bank.quizzes.some(quiz => quiz.steps?.length !== 2)) {
    throw new Error('禁入点题库的题目结构与课程步骤不匹配。');
  }
  return bank;
}
