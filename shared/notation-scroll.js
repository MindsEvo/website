globalThis.scrollNotationIntoView = function (container, target) {
  if (!target) return;
  const containerBounds = container.getBoundingClientRect();
  const targetBounds = target.getBoundingClientRect();
  const top = containerBounds.top + container.clientTop;
  const bottom = top + container.clientHeight;
  if (targetBounds.top < top) container.scrollTop -= top - targetBounds.top;
  else if (targetBounds.bottom > bottom) container.scrollTop += targetBounds.bottom - bottom;
};
