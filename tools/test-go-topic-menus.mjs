import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';

// 所有围棋教学页的小节序号必须由 topic-menus.mjs 统一生成，课程不得手写或绕过。
const academy = new URL('../go/academy/', import.meta.url);

class FakeElement {
  children = [];
  dataset = {};
  attributes = {};
  listeners = {};
  classList = { add() {} };
  append(...items) { this.children.push(...items); }
  replaceChildren(...items) { this.children = items; }
  setAttribute(name, value) { this.attributes[name] = value; }
  addEventListener(name, listener) { this.listeners[name] = listener; }
  contains() { return true; }
  focus() {}
}

const containers = new Map();
globalThis.document = {
  createElement: () => new FakeElement(),
  getElementById(id) {
    if (!containers.has(id)) containers.set(id, new FakeElement());
    return containers.get(id);
  },
  addEventListener() {}
};

const { createDirectTopicMenus, createGroupedTopicMenus, createPendingTopicMenus } = await import('../go/academy/topic-menus.mjs');
const headings = id => containers.get(id).children.map(({ children: [button] }) => button.textContent);
const options = (id, index) => containers.get(id).children[index].children[1].children.map(option => option.textContent);
const titles = (...labels) => labels.map(label => ({ label }));

const demos = titles('甲', '乙');
createGroupedTopicMenus({
  prefix: 'grouped', demos, practices: titles('练一', '练二', '练三'), quizzes: titles('问一', '问二'),
  groups: [{ practices: [2, 0], quizzes: [1] }, { practices: [1], quizzes: [0] }], select() {}
});
for (const suffix of ['Demos', 'Practices', 'Quizzes']) assert.deepEqual(headings(`grouped${suffix}`), ['01 甲', '02 乙']);
assert.deepEqual(options('groupedPractices', 0), ['01. 练三', '02. 练一']);

createDirectTopicMenus({ prefix: 'direct', demos, practices: titles('练一'), quizzes: titles('问一', '问二'), select() {} });
assert.deepEqual(headings('directQuizzes'), ['01 问一', '02 问二']);
assert.deepEqual(options('directQuizzes', 1), ['01. 问二']);

const pending = createPendingTopicMenus({
  prefix: 'pending', topics: demos, modeTopics: { quiz: titles('问甲') },
  publishedChoices: () => [{ label: '已发布', value: 0 }],
  pendingGroups: (mode, index) => mode === 'practice' ? [`practices:${index}`] : [],
  select() {}, onUnavailable() {}
});
pending.menuAdapter.setEntries({ demos: [], quizzes: [], practices: [
  { group: 'practices:0', number: 7, displayLabel: '新局' },
  { group: 'practices:0', number: 1, displayLabel: '旧局', changed: true }
] });
assert.deepEqual(headings('pendingPractices'), ['01 甲', '02 乙']);
assert.deepEqual(headings('pendingQuizzes'), ['01 问甲']);
assert.deepEqual(options('pendingPractices', 0), ['01. 已发布', '02. 新局（待配置）', '03. 旧局（原第 1 局，修改待配置）']);

const files = (await readdir(academy)).filter(name => name.endsWith('.mjs'));
const lessons = files.filter(name => name.endsWith('-lesson.mjs'));
assert.ok(lessons.length >= 10);
const menuVersions = new Set();
for (const name of files) {
  if (name === 'topic-menus.mjs') continue;
  const source = await readFile(new URL(name, academy), 'utf8');
  assert.doesNotMatch(source, /liberty-topic-(?:menu|options|list)/, `${name} 不得自行创建小节菜单`);
  for (const [, version] of source.matchAll(/topic-menus\.mjs(\?v=[\w-]+)?'/g)) menuVersions.add(version);
  if (!name.endsWith('-lesson.mjs')) continue;
  assert.doesNotMatch(source, /label: *['"`]\d{2}\.? [^路]/, `${name} 的标题不得手写序号`);
  assert.doesNotMatch(source, /padStart\(2/, `${name} 不得自行生成序号`);
  assert.match(source, /create(?:Grouped|Direct|Pending)TopicMenus\(/, `${name} 必须使用共享小节菜单`);
}
assert.equal(menuVersions.size, 1, '所有课程必须引用同一版本的 topic-menus.mjs');

console.log('go topic menus tests passed');
