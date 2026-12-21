export function quizNarration(question, answers) {
  return `${question} ${answers.map((answer, index) => `选项${index + 1}：${answer}。`).join('')}`;
}
