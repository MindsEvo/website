export function coordinateName(col) {
  return String.fromCharCode(65 + col + (col >= 8 ? 1 : 0));
}

export function starLines(size) {
  return size === 9 ? [2, 4, 6] : size === 13 ? [3, 6, 9] : [3, 9, 15];
}

export function renderBoardGrid(board, coordinates, size) {
  const grid = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  grid.classList.add('go-grid');
  grid.setAttribute('viewBox', '0 0 1000 1000');
  grid.setAttribute('aria-hidden', 'true');
  const margin = 40;
  const step = (1000 - margin * 2) / (size - 1);
  const addLine = (x1, y1, x2, y2) => {
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    for (const [name, value] of Object.entries({ x1, y1, x2, y2, stroke: '#59492f', 'stroke-width': '2.2' })) line.setAttribute(name, value);
    grid.append(line);
  };
  const addCoordinate = (text, left, top) => {
    const label = document.createElement('span');
    label.className = 'board-coordinate';
    label.style.left = left;
    label.style.top = top;
    label.textContent = text;
    coordinates.append(label);
  };
  for (let index = 0; index < size; index += 1) {
    const offset = margin + index * step;
    addLine(margin, offset, 1000 - margin, offset);
    addLine(offset, margin, offset, 1000 - margin);
    const position = `${4 + (92 * index / (size - 1))}%`;
    addCoordinate(coordinateName(index), position, '-10px');
    addCoordinate(coordinateName(index), position, 'calc(100% + 10px)');
    addCoordinate(size - index, '-10px', position);
    addCoordinate(size - index, 'calc(100% + 10px)', position);
  }
  const stars = starLines(size);
  for (const row of stars) {
    for (const col of stars) {
      const star = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      star.setAttribute('cx', margin + col * step);
      star.setAttribute('cy', margin + row * step);
      star.setAttribute('r', size === 19 ? '7' : '8');
      star.setAttribute('fill', '#3d3324');
      grid.append(star);
    }
  }
  board.append(grid);
}
