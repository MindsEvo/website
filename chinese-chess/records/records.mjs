import { AVATARS, CATEGORY_NAMES, createRecordsStore } from './store.mjs';
import { FAMILY_LABELS, loadPuzzleBank, renderPuzzleBank } from '../shared/puzzle-bank.mjs';
import { resolvePuzzleLevels } from '../analysis/statistics.mjs';

const store = createRecordsStore();
const byId = id => document.getElementById(id);
const pageStatus = byId('pageStatus');
const recommendationStatus = byId('recommendationStatus');
const familyNames = { ...CATEGORY_NAMES, unclassified: '未分类' };
const colors = { endgame: '#2686d9', attacking: '#239d48', tactics: '#dc7251', opening: '#8765a6', comprehensive: '#d09932', battle: '#64748b', unclassified: '#64748b' };
let entries = [];
let puzzles = new Map();
let levelErrors = [];
let bankLoaded = false;

function node(tag, text, className) {
  const result = document.createElement(tag);
  if (text != null) result.textContent = text;
  if (className) result.className = className;
  return result;
}
function option(value, text) {
  const item = node('option', text);
  item.value = value;
  return item;
}
function renderTrend(userId) {
  const period = byId('trendPeriod').value;
  const points = store.trend(userId, period);
  const chart = byId('trend');
  chart.replaceChildren();
  chart.classList.toggle('month', period === 'month');
  chart.style.setProperty('--days', points.length);
  const max = Math.max(1, ...points.map(point => point.count));
  for (const point of points) {
    const day = node('div', null, 'trend-day');
    day.title = `${point.label}：${point.count} 次`;
    const bar = node('div', null, 'trend-bar');
    bar.style.height = `${point.count / max * 118}px`;
    day.append(node('span', point.count || '', 'trend-count'), bar, node('span', point.label, 'trend-label'));
    chart.append(day);
  }
  chart.setAttribute('aria-label', points.map(point => `${point.label}：${point.count}次`).join('，'));
  byId('trendStatus').textContent = points.some(point => point.count) ? '' : '暂无学习记录';
}
function renderRecommendations() {
  const list = byId('recommendationList');
  list.replaceChildren();
  for (const { id, family } of store.recommendations()) {
    const puzzle = puzzles.get(id);
    const item = node('li');
    if (puzzle) {
      const link = node('a', puzzle.title);
      const familyQuery = family ? `&family=${encodeURIComponent(family)}` : '';
      link.href = `../play/index.html?question=${encodeURIComponent(id)}${familyQuery}`;
      item.append(link, node('small', id));
    } else item.append(node('span', `${id}（${bankLoaded ? '棋局暂不可用' : '题库加载中'}）`));
    list.append(item);
  }
  if (!list.children.length) list.append(node('li', '暂无选题', 'hint'));
}
function render() {
  try {
    const data = store.read();
    const select = byId('userSelect');
    select.replaceChildren(...data.users.map(user => option(user.id, user.name)));
    select.value = data.activeUser;
    byId('userAvatar').textContent = data.users.find(user => user.id === data.activeUser).avatar;
    const summary = store.summary(data.activeUser);
    const periods = byId('periodStats');
    periods.replaceChildren();
    for (const [label, count] of [['本周学习', summary.week], ['本月学习', summary.month], ['累计学习', summary.total]]) {
      const item = node('div');
      item.append(node('dt', label), node('dd', `${count} 次`));
      periods.append(item);
    }
    const table = byId('categoryStats');
    const distribution = byId('categoryDistribution');
    table.replaceChildren(); distribution.replaceChildren();
    for (const [category, label] of Object.entries(familyNames)) {
      const stats = summary.categories[category];
      if (!stats?.total) continue;
      const row = node('tr');
      for (const value of [label, stats.L1, stats.L2, stats.L3, stats.ungraded, stats.total]) row.append(node('td', value));
      table.append(row);
      const line = node('div', null, 'distribution-row');
      const meter = node('meter');
      meter.min = 0; meter.max = summary.total; meter.value = stats.total;
      meter.setAttribute('aria-label', label);
      meter.style.accentColor = colors[category];
      line.append(node('span', label), meter, node('span', `${stats.total} 次（${(stats.total / summary.total * 100).toFixed(1)}%）`));
      distribution.append(line);
    }
    if (!table.children.length) {
      const cell = node('td', '暂无学习记录'); cell.colSpan = 6;
      const row = node('tr'); row.append(cell); table.append(row);
    }
    if (!distribution.children.length) distribution.append(node('p', '暂无分类数据', 'hint'));
    renderTrend(data.activeUser);
    renderRecommendations();
    pageStatus.textContent = '';
  } catch (error) { pageStatus.textContent = `记录读取失败：${error.message}`; }
}

byId('userSelect').addEventListener('change', event => {
  try { store.switchUser(event.target.value); }
  catch (error) { pageStatus.textContent = `切换失败：${error.message}`; }
});
byId('trendPeriod').addEventListener('change', render);
byId('manageUsers').addEventListener('click', () => {
  try {
    const editors = byId('userEditors'); editors.replaceChildren();
    for (const user of store.read().users) {
      const group = node('fieldset', null, 'user-editor'); group.dataset.user = user.id;
      const label = node('label', '用户名');
      const input = node('input'); input.name = 'username'; input.value = user.name; input.required = true; input.maxLength = 40;
      label.append(input); group.append(label);
      const options = node('div', null, 'avatar-options'); options.setAttribute('role', 'group'); options.setAttribute('aria-label', `${user.name}的头像`);
      for (const avatar of AVATARS) {
        const choice = node('label');
        const radio = node('input'); radio.type = 'radio'; radio.name = `avatar-${user.id}`; radio.value = avatar; radio.checked = avatar === user.avatar;
        choice.append(radio, node('span', avatar)); options.append(choice);
      }
      group.append(options); editors.append(group);
    }
    byId('userError').textContent = ''; byId('usersDialog').showModal();
  } catch (error) { pageStatus.textContent = `用户读取失败：${error.message}`; }
});
byId('usersForm').addEventListener('submit', event => {
  event.preventDefault();
  try {
    const users = [...document.querySelectorAll('.user-editor')].map(group => ({
      id: group.dataset.user, name: group.querySelector('[name="username"]').value,
      avatar: group.querySelector('input[type="radio"]:checked').value
    }));
    store.updateUsers(users); byId('usersDialog').close();
  } catch (error) { byId('userError').textContent = `用户保存失败：${error.message}`; }
});
for (const id of ['closeUsers', 'cancelUsers']) byId(id).addEventListener('click', () => byId('usersDialog').close());

function updateSubcategories() {
  const category = byId('recommendCategory').value;
  const names = [...new Set(entries.filter(entry => entry.family === category).map(entry => entry.category))].sort((a, b) => a.localeCompare(b, 'zh-CN'));
  byId('recommendSubcategory').replaceChildren(option('', '全部'), ...names.map(name => option(name, name)));
}
byId('recommendCategory').addEventListener('change', updateSubcategories);
byId('recommendForm').addEventListener('submit', event => {
  event.preventDefault();
  try {
    const count = Number(byId('recommendCount').value);
    if (!Number.isInteger(count) || count < 1 || count > 10) throw new Error('选题数量须为 1 至 10');
    const family = byId('recommendCategory').value;
    const category = byId('recommendSubcategory').value;
    const level = byId('recommendLevel').value;
    if (level && levelErrors.length) throw new Error('部分棋局级别读取失败，暂不能按级别选题');
    const pool = [...new Set(entries.filter(entry => entry.family === family && (!category || entry.category === category) && (!level || entry.level === level)).map(entry => entry.id))];
    if (!pool.length) throw new Error('根据当前条件未找到棋局');
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const ids = pool.slice(0, count);
    store.saveRecommendations(ids, family);
    recommendationStatus.textContent = `已选出 ${ids.length} 个棋局。`;
  } catch (error) { recommendationStatus.textContent = `选题失败：${error.message}`; }
});
byId('clearRecommendations').addEventListener('click', () => {
  if (!window.confirm('确定清空当前用户的选题吗？')) return;
  try { store.saveRecommendations([]); recommendationStatus.textContent = '已清空选题。'; }
  catch (error) { recommendationStatus.textContent = `清空失败：${error.message}`; }
});
window.addEventListener('xiangqi-records-change', render);
window.addEventListener('storage', render);
window.addEventListener('pageshow', render);
render();

async function loadRecommendations() {
  try {
    const base = new URL('../bank/', import.meta.url);
    const manifest = await loadPuzzleBank(base.href);
    puzzles = new Map(manifest.categories.flatMap(category => category.items.map(item => [item.id, item])));
    const tree = node('div');
    renderPuzzleBank(tree, manifest, '', '', () => {});
    const { levels, errors } = await resolvePuzzleLevels(manifest, base);
    levelErrors = errors;
    entries = [...tree.children].flatMap(family => {
      const title = family.querySelector(':scope > summary')?.textContent;
      const familyId = Object.keys(FAMILY_LABELS).find(key => FAMILY_LABELS[key] === title);
      if (!familyId) return [];
      return [...family.querySelectorAll('[data-puzzle-id]')].map(leaf => {
        const path = [];
        let parent = leaf.closest('details');
        while (parent && parent !== family) {
          const label = parent.querySelector(':scope > summary').textContent.replace(/ \(\d+\)$/, '');
          if (!/^L[123] (基础|组合|复杂)$/.test(label) && label !== '未分级') path.unshift(label);
          parent = parent.parentElement.closest('details');
        }
        return { id: leaf.dataset.puzzleId, family: familyId, category: path.join(' → ') || '未分类', level: levels.get(leaf.dataset.puzzleId) || '未分级' };
      });
    });
    bankLoaded = true;
    byId('generateRecommendations').disabled = false;
    byId('recommendCategory').replaceChildren(...Object.keys(FAMILY_LABELS).map(key => option(key, CATEGORY_NAMES[key])));
    updateSubcategories();
    if (errors.length) recommendationStatus.textContent = `部分棋局级别读取失败：${errors.join('；')}`;
    render();
  } catch (error) {
    bankLoaded = true;
    recommendationStatus.textContent = `题库载入失败：${error.message}`;
    render();
  }
}
loadRecommendations();
