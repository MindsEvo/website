import { FAMILY_LABELS, loadPuzzleBank, renderPuzzleBank } from '../shared/puzzle-bank.mjs';
import { resolvePuzzleLevels, summarizeBank } from './statistics.mjs';

const base = new URL('../bank/', import.meta.url);
const tree = document.getElementById('bankTree');
const search = document.getElementById('bankSearch');
const status = document.getElementById('bankStatus');
const familyNames = Object.values(FAMILY_LABELS);
const colors = ['#1685d1', '#239d48', '#dc7251', '#8765a6', '#d09932'];
let manifest;

function renderDirectory() {
  tree.replaceChildren();
  renderPuzzleBank(tree, manifest, search.value, '', (_, item) => {
    window.location.href = `../play/index.html?question=${encodeURIComponent(item.id)}`;
  });
}

function directoryEntries() {
  return [...tree.children].filter(node => node.classList.contains('tree-family')).flatMap(family => {
    const name = family.querySelector(':scope > summary').textContent;
    return [...family.querySelectorAll('[data-puzzle-id]')].map(leaf => {
      const path = [];
      let node = leaf.closest('details');
      while (node && node !== family) {
        const label = node.querySelector(':scope > summary').textContent.replace(/ \(\d+\)$/, '');
        if (!/^L[123] (基础|组合|复杂)$/.test(label) && label !== '未分级') path.unshift(label);
        node = node.parentElement.closest('details');
      }
      return { id: leaf.dataset.puzzleId, family: name, category: path.join(' → ') || '未分类' };
    });
  });
}

function addOverview(label, count) {
  const item = document.createElement('div');
  const title = document.createElement('dt');
  const value = document.createElement('dd');
  title.textContent = label;
  value.textContent = count;
  item.append(title, value);
  document.getElementById('overview').append(item);
}

function renderStatistics(stats) {
  addOverview('总棋局', stats.total);
  for (const [index, family] of familyNames.entries()) {
    const count = stats.counts.get(family) || 0;
    const label = family.replace(/基因 \(.+\)$/, '');
    addOverview(label, count);
    const row = document.createElement('div');
    row.className = 'distribution-row';
    const title = document.createElement('span');
    title.textContent = label;
    const bar = document.createElement('meter');
    bar.min = 0;
    bar.max = stats.total || 1;
    bar.value = count;
    bar.setAttribute('aria-label', label);
    bar.style.setProperty('--bar-color', colors[index]);
    const value = document.createElement('span');
    value.className = 'distribution-value';
    value.textContent = `${count} 局（${(stats.total ? count / stats.total * 100 : 0).toFixed(1)}%）`;
    row.append(title, bar, value);
    document.getElementById('distribution').append(row);
  }
  stats.rows.sort((a, b) => familyNames.indexOf(a.family) - familyNames.indexOf(b.family)
    || a.category.localeCompare(b.category, 'zh-CN') || a.level.localeCompare(b.level));
  const table = document.getElementById('statistics');
  for (const group of stats.rows) {
    const row = document.createElement('tr');
    for (const value of [group.family.replace(/ \(.+\)$/, ''), group.category, group.level, group.count]) {
      const cell = document.createElement('td');
      cell.textContent = value;
      row.append(cell);
    }
    table.append(row);
  }
}

async function initialize() {
  try {
    manifest = await loadPuzzleBank(base.href);
    renderDirectory();
    const entries = directoryEntries();
    const { levels, errors } = await resolvePuzzleLevels(manifest, base);
    const stats = summarizeBank(manifest, entries, levels);
    renderStatistics(stats);
    const messages = [`已统计 ${stats.total} 个棋局。`];
    if (stats.unlisted.length) messages.push(`${stats.unlisted.length} 个棋局未出现在目录：${stats.unlisted.join('、')}。`);
    if (errors.length) messages.push(`${errors.length} 个棋局的级别信息读取失败：${errors.join('；')}。`);
    status.textContent = messages.join(' ');
    status.classList.toggle('error', Boolean(stats.unlisted.length || errors.length));
    search.addEventListener('input', renderDirectory);
  } catch (error) {
    status.textContent = `题库统计载入失败：${error.message}`;
    status.classList.add('error');
  }
}

initialize();
