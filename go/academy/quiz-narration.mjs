const DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

function chineseNumber(value) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 0) return value;
  if (number < 10) return DIGITS[number];
  const digits = String(number).split('').map(digit => Number(digit));
  const units = ['', '十', '百', '千', '万'];
  let result = '';
  let zero = false;
  for (let index = 0; index < digits.length; index += 1) {
    const digit = digits[index];
    const unit = units[digits.length - index - 1];
    if (digit === 0) {
      zero = result.length > 0;
      continue;
    }
    if (zero) result += DIGITS[0];
    result += DIGITS[digit] + unit;
    zero = false;
  }
  return number >= 10 && number < 20 ? result.replace(/^一十/, '十') : result;
}

function speechText(value) {
  return String(value).replace(/\d+/g, chineseNumber);
}

export function quizNarration(question, answers) {
  return `${question} ${answers.map((answer, index) =>
    `选项${chineseNumber(index + 1)}，${speechText(answer)}。`).join('')}`;
}
