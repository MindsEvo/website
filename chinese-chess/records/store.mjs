import { getCoursePuzzleLevel } from '../academy/course-puzzle-levels.mjs';

export const RECORDS_KEY = 'xiangqi:learning-records:v1';
export const AVATARS = ['帅', '仕', '相', '车', '马', '炮', '兵'];
export const CATEGORY_NAMES = {
  endgame: '残局基因', attacking: '攻杀基因', tactics: '战术基因',
  opening: '开局基因', comprehensive: '综合基因', battle: '自由对弈'
};
const levels = ['L1', 'L2', 'L3'];

function defaults() {
  return {
    version: 1, activeUser: '1',
    users: [{ id: '1', name: '用户1', avatar: '帅' }, { id: '2', name: '用户2', avatar: '车' }, { id: '3', name: '用户3', avatar: '马' }],
    activities: [], recommendations: {}
  };
}

export function createRecordsStore(storage = localStorage, notify = () => window.dispatchEvent(new Event('xiangqi-records-change'))) {
  function read() {
    const raw = storage.getItem(RECORDS_KEY);
    if (!raw) return defaults();
    let data;
    try { data = JSON.parse(raw); } catch { throw new Error('学习记录数据损坏，未覆盖原数据'); }
    if (!data || data.version !== 1 || !Array.isArray(data.users) || !data.users.length ||
        !Array.isArray(data.activities) || !data.users.some(user => user?.id === data.activeUser) ||
        data.users.some(user => !user || !user.id || typeof user.name !== 'string' || !AVATARS.includes(user.avatar)) ||
        data.activities.some(item => !item || typeof item.id !== 'string' || typeof item.userId !== 'string' ||
          !Number.isFinite(Date.parse(item.timestamp)) || typeof item.category !== 'string' ||
          typeof item.difficulty !== 'string' || !Array.isArray(item.moves)) ||
        (data.recommendations !== undefined && (!data.recommendations || Array.isArray(data.recommendations) ||
          typeof data.recommendations !== 'object' || Object.values(data.recommendations).some(items =>
            !Array.isArray(items) || items.some(item => typeof item !== 'string' &&
              (!item || typeof item.id !== 'string' || !CATEGORY_NAMES[item.family] || item.family === 'battle')))))) {
      throw new Error('学习记录格式不正确，未覆盖原数据');
    }
    return data;
  }
  function write(data) {
    storage.setItem(RECORDS_KEY, JSON.stringify(data));
    notify();
  }
  function switchUser(id) {
    const data = read();
    if (!data.users.some(user => user.id === id)) throw new Error('用户不存在');
    data.activeUser = id;
    write(data);
  }
  function updateUsers(users) {
    const data = read();
    data.users = data.users.map(user => {
      const next = users.find(item => item.id === user.id);
      if (!next || typeof next.name !== 'string' || !next.name.trim() || !AVATARS.includes(next.avatar)) {
        throw new Error('请填写用户名并选择头像');
      }
      return { id: user.id, name: next.name.trim(), avatar: next.avatar };
    });
    write(data);
  }
  function begin(puzzle, initialFen) {
    const data = read();
    const category = puzzle?.category || {};
    const family = puzzle?.recordFamily || category.family;
    let candidateLevel = puzzle && getCoursePuzzleLevel(puzzle, category.level);
    if (!levels.includes(candidateLevel)) candidateLevel = puzzle?.difficulty;
    const activity = {
      id: crypto.randomUUID(), userId: data.activeUser, timestamp: new Date().toISOString(),
      questionId: puzzle?.id || null, label: puzzle?.title || '自由对弈',
      category: puzzle ? (CATEGORY_NAMES[family] ? family : 'unclassified') : 'battle',
      difficulty: levels.includes(candidateLevel) ? candidateLevel : '未分级',
      initialFen, moves: [], completed: false
    };
    data.activities.push(activity);
    write(data);
    return activity.id;
  }
  function update(id, patch) {
    const data = read();
    const activity = data.activities.find(item => item.id === id);
    if (!activity) throw new Error('学习记录不存在');
    if (activity.userId !== data.activeUser) throw new Error('当前用户已变更，请重置或重新载入棋局后继续');
    for (const field of ['moves', 'completed', 'difficulty']) {
      if (Object.hasOwn(patch, field)) activity[field] = patch[field];
    }
    write(data);
  }
  function summary(userId, now = new Date()) {
    const end = new Date(now);
    const rows = read().activities.filter(item => item.userId === userId && new Date(item.timestamp) <= end);
    const categories = {};
    for (const row of rows) {
      const count = categories[row.category] ||= { L1: 0, L2: 0, L3: 0, ungraded: 0, total: 0 };
      count.total++;
      if (levels.includes(row.difficulty)) count[row.difficulty]++;
      else count.ungraded++;
    }
    return {
      total: rows.length, week: rows.filter(item => end - new Date(item.timestamp) <= 7 * 86400000).length,
      month: rows.filter(item => end - new Date(item.timestamp) <= 30 * 86400000).length,
      categories, activities: rows
    };
  }
  function trend(userId, period, now = new Date()) {
    const end = new Date(now);
    const rows = summary(userId, end).activities;
    const days = period === 'month' ? 30 : 7;
    return Array.from({ length: days }, (_, index) => {
      const date = new Date(end);
      date.setDate(date.getDate() - (days - 1 - index));
      date.setHours(0, 0, 0, 0);
      const next = new Date(date); next.setDate(next.getDate() + 1);
      return { label: `${date.getMonth() + 1}/${date.getDate()}`, count: rows.filter(item => {
        const time = new Date(item.timestamp); return time >= date && time < next;
      }).length };
    });
  }
  function recommendations() {
    const data = read();
    return (data.recommendations?.[data.activeUser] || []).map(item => typeof item === 'string' ? { id: item } : item);
  }
  function saveRecommendations(ids, family) {
    const data = read();
    if (!Array.isArray(ids) || ids.some(id => typeof id !== 'string') ||
        (ids.length && (!CATEGORY_NAMES[family] || family === 'battle'))) throw new Error('推荐棋局格式不正确');
    data.recommendations ||= {};
    data.recommendations[data.activeUser] = [...new Set(ids)].map(id => ({ id, family }));
    write(data);
  }
  return { read, switchUser, updateUsers, begin, update, summary, trend, recommendations, saveRecommendations };
}
