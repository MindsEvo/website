// 序号只在这里按位置生成；课程只提供纯标题，不得自行拼接序号。
const ordinal = index => String(index + 1).padStart(2, '0');

function createTopicMenus({ choicesFor, choose, onRender }) {
  const topics = [];

  function close() {
    for (const { button, menu } of topics) {
      menu.hidden = true;
      button.setAttribute('aria-expanded', 'false');
    }
  }

  function append(container, { id, label, mode, index }) {
    container.classList.add('liberty-topic-list');
    const wrapper = document.createElement('div');
    wrapper.className = 'liberty-topic-menu';
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = `${ordinal(index)} ${label}`;
    button.dataset.mode = mode;
    button.dataset.index = index;
    button.setAttribute('aria-expanded', 'false');
    const menu = document.createElement('div');
    menu.className = 'liberty-topic-options';
    menu.id = id;
    button.setAttribute('aria-controls', id);
    menu.hidden = true;
    button.addEventListener('click', () => {
      const opening = menu.hidden;
      close();
      if (opening) render();
      menu.hidden = !opening;
      button.setAttribute('aria-expanded', String(opening));
    });
    wrapper.append(button, menu);
    container.append(wrapper);
    topics.push({ button, menu, wrapper, mode, index });
  }

  function render() {
    for (const { button, menu, mode, index } of topics) {
      menu.replaceChildren();
      choicesFor(mode, index).forEach((choice, position) => {
        const option = document.createElement('button');
        option.type = 'button';
        option.textContent = `${ordinal(position)}. ${choice.label}`;
        if (choice.index !== undefined) option.dataset.topicChoice = String(choice.index);
        option.addEventListener('click', () => choose(mode, index, choice));
        menu.append(option);
      });
      button.disabled = !menu.children.length;
    }
    onRender?.();
  }

  function focus(mode, index) {
    topics.find(topic => topic.mode === mode && topic.index === index)?.button.focus();
  }

  document.addEventListener('click', event => {
    if (!topics.some(({ wrapper }) => wrapper.contains(event.target))) close();
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const open = topics.find(({ menu }) => !menu.hidden);
    if (open) {
      close();
      open.button.focus();
    }
  });

  return { append, close, focus, render };
}

function createLessonTopicMenus({ prefix, sections, choicesFor, select }) {
  const menus = createTopicMenus({
    choicesFor,
    choose(mode, index, choice) {
      menus.close();
      menus.focus(mode, index);
      select(mode, choice.index);
    }
  });
  for (const { suffix, mode, topics } of sections) {
    const id = `${prefix}${suffix}`;
    const container = document.getElementById(id);
    topics.forEach((item, index) => menus.append(container, {
      id: `${id}Menu${index}`, label: item.label, mode, index
    }));
  }
  menus.render();
  return menus;
}

export function createGroupedTopicMenus({ prefix, demos, practices, quizzes, groups, select }) {
  return createLessonTopicMenus({
    prefix,
    sections: [
      { suffix: 'Demos', mode: 'demo', topics: demos },
      { suffix: 'Practices', mode: 'practice', topics: demos },
      { suffix: 'Quizzes', mode: 'quiz', topics: demos }
    ],
    choicesFor(mode, index) {
      if (mode === 'demo') return [{ label: demos[index].label, index }];
      const key = mode === 'practice' ? 'practices' : 'quizzes';
      const items = mode === 'practice' ? practices : quizzes;
      return groups[index][key].map(itemIndex => ({ label: items[itemIndex].label, index: itemIndex }));
    },
    select
  });
}

export function createDirectTopicMenus({ prefix, demos, practices, quizzes, select, practiceSuffix = 'Practices' }) {
  const items = { demo: demos, practice: practices, quiz: quizzes };
  return createLessonTopicMenus({
    prefix,
    sections: [
      { suffix: 'Demos', mode: 'demo', topics: demos },
      { suffix: practiceSuffix, mode: 'practice', topics: practices },
      { suffix: 'Quizzes', mode: 'quiz', topics: quizzes }
    ],
    choicesFor: (mode, index) => [{ label: items[mode][index].label, index }],
    select
  });
}

export function createPendingTopicMenus({ prefix, topics, modeTopics, publishedChoices, pendingGroups, pendingLabel, select, setSize, getSize, navigation, onUnavailable }) {
  const types = { demo: 'demos', practice: 'practices', quiz: 'quizzes' };
  let entries = { demos: [], practices: [], quizzes: [] };
  let preview = null;
  let selected = null;
  const menus = createTopicMenus({ choicesFor, choose, onRender: updateNavigation });

  function choicesFor(mode, index) {
    const type = types[mode];
    const choices = publishedChoices(mode, index);
    const groups = pendingGroups(mode, index);
    for (const item of entries[type]) {
      if (groups.includes(item.group)) {
        choices.push({
          label: pendingLabel?.(mode, item)
            ?? `${item.displayLabel}${item.changed ? `（原第 ${item.number} 局，修改待配置）` : '（待配置）'}`,
          item
        });
      }
    }
    return choices;
  }

  function updateNavigation() {
    if (!navigation) return;
    const choices = selected?.mode === 'practice' ? choicesFor('practice', selected.index) : [];
    const position = choices.findIndex(choice => selected?.choice.item
      ? choice.item?.group === selected.choice.item.group && choice.item?.number === selected.choice.item.number
      : !choice.item && choice.value === selected?.choice.value);
    navigation.container.hidden = choices.length < 2;
    navigation.previous.disabled = position <= 0;
    navigation.next.disabled = position < 0 || position >= choices.length - 1;
  }

  function choose(mode, index, choice) {
    menus.close();
    menus.focus(mode, index);
    preview?.restore();
    const published = choice.item ? publishedChoices(mode, index)[0] : choice;
    if (published) select(mode, index, published.value);
    selected = { mode, index, choice };
    if (choice.item && !preview?.show(types[mode], choice.item)) {
      selected = published ? { mode, index, choice: published } : null;
      onUnavailable();
    }
    updateNavigation();
  }

  for (const [mode, suffix] of [['demo', 'Demos'], ['practice', 'Practices'], ['quiz', 'Quizzes']]) {
    const id = `${prefix}${suffix}`;
    const container = document.getElementById(id);
    (modeTopics?.[mode] || topics).forEach((topic, index) => menus.append(container, {
      id: `${id}Menu${index}`, label: topic.label, mode, index
    }));
  }
  if (navigation) {
    for (const [button, delta] of [[navigation.previous, -1], [navigation.next, 1]]) {
      button.addEventListener('click', () => {
        if (selected?.mode !== 'practice') return;
        const choices = choicesFor('practice', selected.index);
        const position = choices.findIndex(choice => selected.choice.item
          ? choice.item?.group === selected.choice.item.group && choice.item?.number === selected.choice.item.number
          : !choice.item && choice.value === selected.choice.value);
        const next = choices[position + delta];
        if (position >= 0 && next) choose('practice', selected.index, next);
      });
    }
  }
  menus.render();
  return {
    menuAdapter: {
      setPreview(value) { preview = value; },
      setEntries(value) { entries = value; menus.render(); },
      getSize,
      setSize,
      restoreSelection() {
        if (!selected) return;
        const published = publishedChoices(selected.mode, selected.index)[0];
        if (published) {
          select(selected.mode, selected.index, published.value);
          selected = { ...selected, choice: published };
        } else selected = null;
        updateNavigation();
      }
    },
    reset() { selected = null; menus.close(); updateNavigation(); }
  };
}
