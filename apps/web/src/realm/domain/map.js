import { canPlaceTile, domainRadius, recipePlacements, tileYield } from '@empire/game-core';

const corners = [[0, -50], [50, -25], [50, 25], [0, 50], [-50, 25], [-50, -25]];
const across = [[1, -1], [1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1]];
export const hexagon = corners.map(point => point.join(',')).join(' ');

// The perimeter follows only exterior edges so a three-hex city has one continuous painting.
export function outline(group) {
  const edges = new Map();
  for (const { x, y, q, r } of group) {
    corners.forEach(([dx, dy], index) => {
      const [dq, dr] = across[index];
      if (group.some(plot => plot.q === q + dq && plot.r === r + dr)) return;
      const [nx, ny] = corners[(index + 1) % 6];
      edges.set([x + dx, y + dy].join(','), [x + nx, y + ny].join(','));
    });
  }
  const [first] = edges.keys();
  const path = [first];
  for (let point = edges.get(first); point && point !== first; point = edges.get(point)) path.push(point);
  return 'M' + path.join('L') + 'Z';
}

// Coordinates are relative to the displayed board. Its interior is the
// previous board translated into the new viewBox, in the same tab order.
const boards = new Map();
export function mapGeometry(domain) {
  const radius = domainRadius(domain);
  if (boards.has(radius)) return boards.get(radius);
  const width = (2 * radius + 1) * 100;
  const height = (1.5 * radius + 1) * 100;
  const plots = [], interior = [], ring = [];
  for (let r = -radius; r <= radius; r++) {
    for (let q = -radius; q <= radius; q++) {
      const distance = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
      if (distance > radius) continue;
      const plot = { q, r, key: q + ',' + r, x: width / 2 + 100 * q + 50 * r, y: height / 2 + r * 75 };
      plots.push(plot);
      (distance === radius ? ring : interior).push(plot);
    }
  }
  const board = { radius, width, height, plots, interior, ring, perimeter: outline(plots), boundary: outline(interior) };
  boards.set(radius, board);
  return board;
}

export function domainPlots(domain) {
  return mapGeometry(domain).plots;
}

export const { width: mapWidth, height: mapHeight, plots } = mapGeometry();

// Only an explicit overview (or the expansion preview) uses tiny cells.
// Leave a little breathing room for the outer stroke and the shadow.
export function mapZoom(board, width, height, zoom, preview = false) {
  const fit = Math.max(1, Math.min((width - 12) * 100 / board.width, (height - 16) * 100 / board.height));
  const steps = fit < 44 ? [fit, 48, 72, 104] : [fit, fit * 1.4, fit * 2, fit * 2.8];
  const level = zoom ?? (fit < 44 && !preview ? 1 : 0);
  return { level, max: steps.length - 1, tileSize: steps[level] };
}

export function adjacentPlot(plots, current, direction, enabled) {
  const [dx, dy] = direction;
  let best = Infinity;
  let next;
  for (const plot of plots) {
    const x = plot.x - current.x, y = plot.y - current.y;
    if (x * dx + y * dy <= 0 || !enabled(plot.key)) continue;
    const distance = Math.abs(x) + Math.abs(y) + 2 * Math.abs(x * dy - y * dx);
    if (distance < best) { best = distance; next = plot; }
  }
  return next;
}

export function mapRegions(cells, domain) {
  const groups = new Map();
  for (const plot of domainPlots(domain)) {
    const cell = cells[plot.key];
    if (!cell) continue;
    const id = cell.group ?? plot.key;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(plot);
  }
  return Array.from(groups, ([id, group]) => {
    const xs = group.map(p => p.x), ys = group.map(p => p.y);
    const x = Math.min(...xs) - 50, y = Math.min(...ys) - 50;
    return { id, group, path: outline(group), type: cells[id].type, x, y,
      width: Math.max(...xs) + 50 - x, height: Math.max(...ys) + 50 - y };
  });
}

export function recipeGain(recipe) {
  const inputs = recipe.inputs.map(tileYield);
  const outputs = recipe.outputs.map(tileYield);
  const result = {};
  for (const key of Object.keys(inputs[0])) {
    result[key] = inputs.reduce((sum, input, i) => sum + outputs[i][key] - input[key], 0);
  }
  return result;
}

// Show exactly where a selected tile would complete a recipe, without applying it.
export function finishingMoves(domain, recipes, type) {
  const moves = new Map();
  if (!type || !domain.stock[type]) return moves;
  for (const recipe of recipes) {
    if (!recipe.inputs.includes(type)) continue;
    for (const keys of recipePlacements(recipe.id, domain)) {
      let slot;
      const fits = keys.every((key, i) => {
        if (domain.cells[key]) return domain.cells[key].type === recipe.inputs[i];
        if (slot || recipe.inputs[i] !== type) return false;
        slot = key;
        return true;
      });
      if (fits && slot && canPlaceTile(domain, slot) && !moves.has(slot)) moves.set(slot, { recipe, keys });
    }
  }
  return moves;
}
