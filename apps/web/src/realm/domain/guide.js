import {
  BASE_TILES, COMMON_TILES, RARE_TILES, areDomainNeighbors, canPlaceTile, recipePlacements
} from '@empire/game-core';

// Keep a chosen layout fixed while placing its tiles. A missing piece can be
// in stock but out of reach until another neighbor has been placed first.
export function previewStep(domain, { recipe, keys }) {
  const missing = keys.flatMap((key, i) => domain.cells[key] ? [] : [{ key, type: recipe.inputs[i] }]);
  const reachable = missing.filter(({ key }) => canPlaceTile(domain, key));
  const next = reachable.find(({ type }) => domain.stock[type] > 0);
  return { recipe, keys, missing, next, need: (next ?? reachable[0])?.type };
}

// A plot is paid for once, even if it supports several buildings.
function remainingStock(domain, steps) {
  const spare = { ...domain.stock };
  const counted = new Set();
  for (const { recipe, keys } of steps) {
    keys.forEach((key, i) => {
      const type = recipe.inputs[i];
      if (domain.cells[key] || counted.has(key) || !BASE_TILES.includes(type)) return;
      counted.add(key);
      spare[type]--;
    });
  }
  return spare;
}

export function planNeeds(domain, steps) {
  const spare = remainingStock(domain, steps);
  const needs = {};
  for (const type of BASE_TILES) {
    if (spare[type] < 0) needs[type] = -spare[type];
  }
  return needs;
}

// Don't offer to trade away pieces reserved for a later building in the plan.
export function sparePair(domain, steps) {
  const spare = remainingStock(domain, steps);
  return COMMON_TILES.filter(type => spare[type] >= 2).sort((a, b) => spare[b] - spare[a])[0];
}

export function spareRare(domain, steps) {
  const spare = remainingStock(domain, steps);
  return RARE_TILES.filter(type => spare[type] > 0).sort((a, b) => spare[b] - spare[a])[0];
}

// Manual trades and guild orders are allowed to spend planned materials.
// Warn only when the payment would use a copy needed at a later step.
export function spendsPlannedTile(domain, steps, payment) {
  if (!steps?.length) return false;
  const spare = remainingStock(domain, steps);
  return payment.some(type => --spare[type] < 0);
}

// Estimate trades within each tier only. A rare trade also costs gold, so
// report the actual deficit and prefer fewer rare trades for equal totals.
function budget(stock, tiles) {
  const spare = { ...stock };
  for (const type of tiles) spare[type]--;
  let missing = 0;
  let pairs = 0;
  for (const type of COMMON_TILES) {
    if (spare[type] < 0) missing -= spare[type];
    else pairs += Math.floor(spare[type] / 2);
  }
  let rare = 0;
  let singles = 0;
  for (const type of RARE_TILES) {
    if (spare[type] < 0) rare -= spare[type];
    else singles += spare[type];
  }
  const uncovered = Math.max(0, missing - pairs) + Math.max(0, rare - singles);
  return { spare, missing: missing + rare, rare, uncovered };
}

function compareCost(a, b) {
  return a.uncovered - b.uncovered || a.missing - b.missing || a.rare - b.rare;
}

// Thousands of placements reuse at most 90 plots.
const distances = new Map();
function distance(key) {
  if (!distances.has(key)) {
    const [q, r] = key.split(',').map(Number);
    distances.set(key, Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)));
  }
  return distances.get(key);
}

// The core returns an immutable placement list per shape and radius. Index
// just that geometry, never a player's board. On a crowded map this skips
// whole rings of impossible supports during the single-plot recall search.
const byCenter = new WeakMap();
function placements(domain, recipe, sites) {
  const shapes = recipePlacements(recipe.id, domain);
  if (!byCenter.has(shapes)) {
    const centers = new Map();
    for (const keys of shapes) {
      if (!centers.has(keys[0])) centers.set(keys[0], []);
      centers.get(keys[0]).push(keys);
    }
    byCenter.set(shapes, centers);
  }
  const center = recipe.inputs[0];
  const base = BASE_TILES.includes(center);
  const matches = [];
  for (const [key, choices] of byCenter.get(shapes)) {
    const cell = domain.cells[key];
    if (cell?.type === center || (base ? !cell : sites.has(center + ':' + key))) matches.push(...choices);
  }
  return matches;
}

function candidate(domain, recipe, keys, reachablePlots) {
  const tiles = [];
  // For equal-cost sawmills prefer adjacent forests. This leaves the inner
  // approach to the starting meadow free for a future farm and landmark.
  let rank = recipe.kind === 'specialize' && areDomainNeighbors(keys[1], keys[2]) ? 3 : 0;
  let reachable = false;
  let next = false;
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    const type = recipe.inputs[i];
    if (domain.cells[key]?.type === type) rank += 40;
    else if (BASE_TILES.includes(type)) {
      if (domain.cells[key]) return null;
      tiles.push(type);
      if (!reachablePlots.has(key)) reachablePlots.set(key, canPlaceTile(domain, key));
      if (reachablePlots.get(key)) {
        reachable = true;
        if (domain.stock[type]) next = true;
      }
    }
    rank -= distance(key);
  }
  return { step: { recipe, keys }, tiles, rank: rank + (next ? 12 : 0), accessible: !tiles.length || reachable };
}

// Rank potential buildings once per request. Only the selected lord's recipes
// are eligible. A sawmill can produce forestry at either of its support plots.
function prerequisiteSites(domain, goal, recipes, reachablePlots) {
  const sites = new Map();
  for (const recipe of recipes) {
    if (!recipe.inputs.every(type => BASE_TILES.includes(type))) continue;
    const products = recipe.outputs.flatMap((type, i) =>
      goal.inputs.includes(type) && !BASE_TILES.includes(type) ? [i] : []);
    if (!products.length) continue;
    for (const keys of placements(domain, recipe)) {
      const choice = candidate(domain, recipe, keys, reachablePlots);
      if (!choice) continue;
      for (const i of products) {
        const index = recipe.outputs[i] + ':' + keys[i];
        if (!sites.has(index)) sites.set(index, { key: keys[i], choices: [], minimum: [...choice.tiles] });
        const group = sites.get(index);
        group.choices.push(choice);
        if (choice.accessible) group.accessible = true;
        // Keep the multiset intersection, including duplicate forests or ruins.
        if (choice.tiles.length === recipe.inputs.length && group.choices[0].step.recipe === recipe) continue;
        const available = [...choice.tiles];
        group.minimum = group.minimum.filter(type => {
          const slot = available.indexOf(type);
          if (slot < 0) return false;
          available.splice(slot, 1);
          return true;
        });
      }
    }
  }
  for (const { choices } of sites.values()) choices.sort((a, b) => b.rank - a.rank);
  return sites;
}

// With disjoint prerequisite footprints a reachable building never blocks
// another one. Choose the order once per layout, without copying the board or
// searching all permutations. Each footprint is internally connected.
function buildOrder(choices) {
  const remaining = [...choices];
  const steps = [];
  while (remaining.length) {
    const index = remaining.findIndex(({ accessible, step }) => accessible || steps.some(previous =>
      previous.keys.some(a => step.keys.some(b => areDomainNeighbors(a, b)))));
    if (index === -1) return null;
    steps.push(remaining.splice(index, 1)[0].step);
  }
  return steps;
}

// Each group has reserved its minimum. Replacing that minimum with an actual
// footprint can only increase the cost. Stop as soon as the lower bound wins.
function connect(layout, chosen, cost, limit) {
  const { groups, step } = layout;
  const group = groups[chosen.length];
  if (!group) {
    const steps = buildOrder(chosen);
    return steps && { cost, steps: [...steps, step] };
  }
  const stock = { ...cost.spare };
  for (const type of group.minimum) stock[type]++;
  const mustStart = !chosen.some(choice => choice.accessible)
    && !groups.some((item, i) => i > chosen.length && item.accessible);
  let best = null;
  for (const choice of group.choices) {
    if (mustStart && !choice.accessible) continue;
    // Only the requested product can overlap the goal. All other plots must
    // stay free for the remaining buildings, including their target plots.
    if (choice.step.keys.some(key => key !== group.key && (step.keys.includes(key)
      || chosen.some(other => other.step.keys.includes(key))))) continue;
    const next = budget(stock, choice.tiles);
    if (limit && compareCost(next, limit) >= 0) continue;
    chosen.push(choice);
    const result = connect(layout, chosen, next, limit);
    chosen.pop();
    if (!result) continue;
    best = result;
    limit = best.cost;
    if (compareCost(cost, limit) === 0) break;
  }
  return best;
}

export function guideRecipe(domain, goal, recipes) {
  if (!recipes.includes(goal)) return null;
  const reachablePlots = new Map();
  const sites = goal.inputs.every(type => BASE_TILES.includes(type))
    ? null : prerequisiteSites(domain, goal, recipes, reachablePlots);
  const layouts = [];
  let best = null;
  for (const keys of placements(domain, goal, sites)) {
    const groups = [];
    if (sites) {
      const fits = keys.every((key, i) => {
        const type = goal.inputs[i];
        if (domain.cells[key]?.type === type || BASE_TILES.includes(type)) return true;
        const group = sites.get(type + ':' + key);
        if (group) groups.push(group);
        return Boolean(group);
      });
      if (!fits) continue;
    }
    const choice = candidate(domain, goal, keys, reachablePlots);
    if (!choice) continue;
    // Most recipes are single-step. Keep their best accessible site in one
    // pass instead of collecting and sorting thousands of candidate layouts.
    if (!groups.length) {
      if (!choice.accessible) continue;
      const cost = budget(domain.stock, choice.tiles);
      const delta = best && compareCost(cost, best.cost);
      if (!best || delta < 0 || (!delta && choice.rank > best.rank)) {
        best = { cost, rank: choice.rank, steps: [choice.step] };
      }
      continue;
    }
    if (!groups.some(group => group.accessible)) continue;
    groups.sort((a, b) => b.choices[0].rank - a.choices[0].rank);
    const rank = choice.rank + groups.reduce((sum, group) => sum + group.choices[0].rank / 4, 0);
    const cost = budget(domain.stock, [...choice.tiles, ...groups.flatMap(group => group.minimum)]);
    layouts.push({ groups, step: choice.step, rank, cost });
  }
  layouts.sort((a, b) => compareCost(a.cost, b.cost) || b.rank - a.rank);
  for (const layout of layouts) {
    if (best && compareCost(layout.cost, best.cost) >= 0) break;
    const result = connect(layout, [], layout.cost, best?.cost);
    if (result) best = result;
  }
  if (!best) return null;
  // Prerequisites occupy disjoint plots. An immediately playable one can
  // safely move to the front without breaking any later step's connectivity.
  const steps = best.steps;
  const first = steps.slice(0, -1).findIndex(step => {
    const { missing, next } = previewStep(domain, step);
    return !missing.length || next;
  });
  if (first > 0) steps.unshift(...steps.splice(first, 1));
  return steps;
}
