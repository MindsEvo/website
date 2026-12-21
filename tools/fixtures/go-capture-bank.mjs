const sizes = [9, 13, 19];
const examples = [
  { label: '中央提一子', stones: [[0, 0, 'W'], [-1, 0, 'B'], [0, -1, 'B'], [0, 1, 'B']], target: [0, 0], move: [1, 0], count: 1 },
  { label: '边上提一子', anchor: 'top', stones: [[0, 0, 'W'], [0, 1, 'B'], [1, 0, 'B']], target: [0, 0], move: [0, -1], count: 1 },
  { label: '角上提一子', anchor: 'top-left', stones: [[0, 0, 'W'], [0, 1, 'B']], target: [0, 0], move: [1, 0], count: 1 },
  { label: '提两子棋串', stones: [[0, 0, 'W'], [0, 1, 'W'], [-1, 0, 'B'], [-1, 1, 'B'], [0, -1, 'B'], [1, 0, 'B'], [1, 1, 'B']], target: [0, 0], move: [0, 2], count: 2 }
];

function part(example) {
  const { stones, anchor, target, move, count } = example;
  const solutions = Object.fromEntries(sizes.map(size => {
    const row = anchor ? 0 : Math.floor(size / 2);
    const col = anchor === 'top-left' ? 0 : Math.floor(size / 2);
    return [size, { target: [row + target[0], col + target[1]], move: [row + move[0], col + move[1]], count }];
  }));
  return { stones: structuredClone(stones), ...(anchor ? { anchor } : {}), solutions };
}

export default {
  revision: 0,
  demos: [
    { label: '最后一口气', steps: [{ ...part(examples[0]), text: '观察白棋的最后一口气。' }] },
    { label: '边与角上的提子', steps: [
      { ...part(examples[1]), text: '观察边上的提子。' },
      { ...part(examples[2]), text: '观察角上的提子。' }
    ] },
    { label: '整串一起提', steps: [{ ...part(examples[3]), text: '观察整串白棋。' }] }
  ],
  practices: examples.map(example => ({
    label: example.label,
    hint: '先找圈出的白棋串，再找它上下左右紧挨着的空点。',
    examples: [{ ...part(example), label: '例子一', number: 1 }]
  }))
};
