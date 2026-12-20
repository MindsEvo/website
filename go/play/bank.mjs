const embedded = new URLSearchParams(window.location.search).get('embed') === 'study' && window.parent !== window;

if (!embedded) {
  const courses = [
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
  const levels = [
    { title: 'L1 动态观察', heading: '动态观察' },
    { title: 'L2/L3 操作练习', heading: '操作练习' }
  ];
  const tree = document.getElementById('bankTree');
  const status = document.getElementById('bankStatus');
  const host = document.getElementById('bankFrameHost');
  const frameStatus = document.getElementById('bankFrameStatus');
  const gameNotice = document.getElementById('bankGameNotice');
  const gameSections = document.querySelectorAll('.game-sidebar > section');
  let currentCourse = null;
  let currentLesson = -1;
  let frame = null;
  let framePromise = null;
  let cancelLoad = null;
  let resizeObserver = null;
  let activeLesson = null;
  let sequence = 0;

  function removeFrame() {
    cancelLoad?.();
    cancelLoad = null;
    resizeObserver?.disconnect();
    resizeObserver = null;
    frame?.remove();
    frame = null;
    framePromise = null;
    currentCourse = null;
    currentLesson = -1;
    activeLesson = null;
  }

  function loadCourse(course) {
    if (currentCourse === course && framePromise) return framePromise;
    removeFrame();
    currentCourse = course;
    frame = document.createElement('iframe');
    frame.className = 'bank-frame';
    frame.title = `${course.title}互动课程`;
    const loadingFrame = frame;
    framePromise = new Promise((resolve, reject) => {
      const finish = (error, doc) => {
        window.clearTimeout(timer);
        if (cancelLoad === cancel) cancelLoad = null;
        if (error) reject(error);
        else resolve(doc);
      };
      const cancel = () => finish(new Error('课程已切换'));
      const timer = window.setTimeout(() => finish(new Error('课程加载超时')), 15000);
      cancelLoad = cancel;
      loadingFrame.addEventListener('load', () => {
        if (loadingFrame !== frame) {
          finish(new Error('课程已切换'));
          return;
        }
        const doc = loadingFrame.contentDocument;
        const shell = doc?.querySelector('.rules-shell');
        const content = doc?.querySelector('.lesson-content');
        if (!shell || !content || !doc.querySelector('.lesson-nav')) {
          finish(new Error('课程内容不可用'));
          return;
        }
        content.addEventListener('click', event => {
          const button = event.target.closest('.liberty-section .liberty-buttons:not(.liberty-help) > button');
          if (!button || !activeLesson) return;
          const heading = button.closest('.liberty-section').querySelector('h3')?.textContent.trim();
          const level = levels.find(item => item.heading === heading);
          const siblings = [...button.parentElement.querySelectorAll(':scope > button')];
          const list = activeLesson.lesson.lists.get(heading);
          tree.querySelectorAll('.bank-item[aria-pressed="true"]').forEach(item => item.setAttribute('aria-pressed', 'false'));
          list?.children[siblings.indexOf(button)]?.setAttribute('aria-pressed', 'true');
          frameStatus.textContent = `${activeLesson.course.title} · ${activeLesson.lesson.title} · ${level?.title || heading}`;
        });
        const style = doc.createElement('link');
        style.rel = 'stylesheet';
        style.href = new URL('./bank-lesson.css', import.meta.url).href;
        const resize = () => {
          if (loadingFrame === frame) loadingFrame.style.height = `${Math.ceil(shell.getBoundingClientRect().height) + 4}px`;
        };
        style.addEventListener('load', () => {
          if (loadingFrame !== frame) {
            finish(new Error('课程已切换'));
            return;
          }
          resizeObserver = new ResizeObserver(resize);
          resizeObserver.observe(shell);
          resize();
          finish(null, doc);
        }, { once: true });
        style.addEventListener('error', () => {
          finish(new Error('课程布局加载失败'));
        }, { once: true });
        doc.head.append(style);
      }, { once: true });
      loadingFrame.addEventListener('error', () => {
        finish(new Error('课程加载失败'));
      }, { once: true });
    });
    loadingFrame.src = `../academy/${course.file}`;
    host.append(loadingFrame);
    return framePromise;
  }

  function activeSection(doc, level) {
    return [...doc.querySelectorAll('.lesson-content .liberty-section')].find(section =>
      !section.closest('[hidden]') && section.querySelector('h3')?.textContent.trim() === level.heading
    );
  }

  async function openItem(course, lesson, level, list, selectedIndex = 0) {
    const request = ++sequence;
    if (host.hidden) {
      host.hidden = false;
      document.body.classList.add('bank-active');
      gameNotice.hidden = false;
      gameSections.forEach(section => { section.inert = true; });
      window.dispatchEvent(new CustomEvent('go-bank-visibility', { detail: { open: true } }));
    }
    frameStatus.textContent = `正在打开${course.title} · ${lesson.title}…`;
    try {
      const doc = await loadCourse(course);
      if (request !== sequence) return;
      if (currentLesson !== lesson.index) {
        const nav = doc.querySelectorAll('.lesson-nav-item')[lesson.index];
        if (!nav) throw new Error('找不到对应课程小节');
        nav.click();
        currentLesson = lesson.index;
      }
      activeLesson = { course, lesson };
      const section = activeSection(doc, level);
      const buttons = section ? [...section.querySelectorAll('.liberty-buttons:not(.liberty-help) > button')] : [];
      tree.querySelectorAll('.bank-item[aria-pressed="true"]').forEach(item => item.setAttribute('aria-pressed', 'false'));
      list.replaceChildren();
      if (!buttons.length) {
        const empty = document.createElement('p');
        empty.className = 'bank-empty';
        empty.textContent = '本小节暂未提供此类内容。';
        list.append(empty);
        frameStatus.textContent = `${course.title} · ${lesson.title}：暂无${level.heading}。`;
        if (window.matchMedia('(max-width: 1100px)').matches) host.scrollIntoView({ block: 'start' });
        return;
      }
      if (!buttons[selectedIndex]) throw new Error('找不到对应题目');
      buttons.forEach((source, index) => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'bank-item';
        item.textContent = source.textContent.trim();
        item.setAttribute('aria-pressed', String(index === selectedIndex));
        item.addEventListener('click', () => openItem(course, lesson, level, list, index));
        list.append(item);
      });
      buttons[selectedIndex].click();
      frameStatus.textContent = `${course.title} · ${lesson.title} · ${level.title}`;
      if (window.matchMedia('(max-width: 1100px)').matches) host.scrollIntoView({ block: 'start' });
    } catch (error) {
      if (request !== sequence) return;
      removeFrame();
      frameStatus.textContent = `无法打开课程：${error.message}。请重新选择。`;
    }
  }

  function renderCourse(course, doc) {
    const navItems = [...doc.querySelectorAll('.lesson-nav-item')];
    if (!navItems.length) throw new Error('未找到课程小节');
    const group = document.createElement('details');
    const heading = document.createElement('summary');
    heading.textContent = course.title;
    group.append(heading);
    navItems.forEach((nav, index) => {
      const copy = nav.cloneNode(true);
      copy.querySelector('span')?.remove();
      const lesson = { title: copy.textContent.trim(), index, lists: new Map() };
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
        button.addEventListener('click', () => openItem(course, lesson, level, list));
        choices.append(button, list);
      }
      topic.append(title, choices);
      group.append(topic);
    });
    tree.append(group);
  }

  document.getElementById('bankReturn').addEventListener('click', () => {
    sequence += 1;
    removeFrame();
    host.hidden = true;
    frameStatus.textContent = '';
    tree.querySelectorAll('.bank-item[aria-pressed="true"]').forEach(item => item.setAttribute('aria-pressed', 'false'));
    document.body.classList.remove('bank-active');
    gameNotice.hidden = true;
    gameSections.forEach(section => { section.inert = false; });
    window.dispatchEvent(new CustomEvent('go-bank-visibility', { detail: { open: false } }));
  });

  Promise.allSettled(courses.map(async ([title, file]) => {
    const response = await fetch(`../academy/${file}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
    return { course: { title, file }, doc };
  })).then(results => {
    const failures = [];
    results.forEach((result, index) => {
      try {
        if (result.status === 'rejected') throw result.reason;
        renderCourse(result.value.course, result.value.doc);
      } catch (error) {
        failures.push(`${courses[index][0]}：${error.message}`);
      }
    });
    status.textContent = failures.length ? `部分目录加载失败：${failures.join('；')}。请刷新重试。` : '';
  });
}
