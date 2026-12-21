export const courses = [
  ['基础规则', 'basic-rules.html'],
  ['棋形基础', 'shape-basics.html'],
  ['死活', 'life-and-death.html'],
  ['手筋', 'tesuji.html'],
  ['攻防', 'attack-defense.html'],
  ['定式', 'joseki.html'],
  ['布局', 'layout.html'],
  ['中盘', 'middlegame.html'],
  ['官子', 'endgame.html']
];

export const levels = [
  { title: 'L1 动态观察', heading: '动态观察' },
  { title: 'L2 操作练习', heading: '操作练习' },
  { title: 'L3 问答练习', heading: '问答练习' }
];

export async function loadCourseDirectory(tree, status, onLevel) {
  const results = await Promise.allSettled(courses.map(async ([title, file]) => {
    const response = await fetch(new URL(`../academy/${file}`, import.meta.url));
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return { course: { title, file }, doc: new DOMParser().parseFromString(await response.text(), 'text/html') };
  }));
  const failures = [];
  results.forEach((result, index) => {
    try {
      if (result.status === 'rejected') throw result.reason;
      const { course, doc } = result.value;
      const navItems = [...doc.querySelectorAll('.lesson-nav-item')];
      if (!navItems.length) throw new Error('未找到课程小节');
      const group = document.createElement('details');
      const heading = document.createElement('summary');
      heading.textContent = course.title;
      group.append(heading);
      navItems.forEach((nav, lessonIndex) => {
        const copy = nav.cloneNode(true);
        copy.querySelector('span')?.remove();
        const lesson = { title: copy.textContent.trim(), index: lessonIndex, lists: new Map() };
        const topic = document.createElement('details');
        const title = document.createElement('summary');
        title.textContent = lesson.title;
        const choices = document.createElement('div');
        choices.className = 'bank-levels';
        for (const level of levels) {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'bank-level';
          button.textContent = level.title;
          const list = document.createElement('div');
          lesson.lists.set(level.heading, list);
          onLevel({ course, lesson, level, button, list });
          choices.append(button, list);
        }
        topic.append(title, choices);
        group.append(topic);
      });
      tree.append(group);
    } catch (error) {
      failures.push(`${courses[index][0]}：${error.message}`);
    }
  });
  status.textContent = failures.length ? `部分目录加载失败：${failures.join('；')}。请刷新重试。` : '';
}
