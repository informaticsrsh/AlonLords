import { BASE_TILES, expansionOffer, recallTile, recipePlacements, tileYield } from '@empire/game-core';
import { guideRecipe, planNeeds } from './guide.js';
import { recipeGain } from './map.js';

// The opening projects compete for the same village. Include income from
// unplaced inputs so each card compares the whole investment to today's board.
export function openingChoices(domain, recipes) {
  if (domain.builds.length || Object.keys(domain.cells).length !== 5 || domain.cells['1,0']?.type !== 'village') return [];
  const choices = [];
  for (const recipe of recipes) {
    if (recipe.inputs[0] !== 'village' || !recipe.inputs.every(type => BASE_TILES.includes(type))) continue;
    const guide = guideRecipe(domain, recipe, recipes);
    if (!guide || Object.keys(planNeeds(domain, guide)).length) continue;
    const step = guide[0];
    if (!step.keys.includes('1,0')) continue;
    const gain = projectGain(domain, step);
    choices.push({ guide, gain, recipe });
  }
  return choices.length > 1 ? choices : [];
}

export function projectGain(domain, { recipe, keys }) {
  const gain = recipeGain(recipe);
  keys.forEach((key, i) => {
    if (domain.cells[key]) return;
    const extra = tileYield(recipe.inputs[i]);
    for (const resource of Object.keys(gain)) gain[resource] += extra[resource];
  });
  return gain;
}

export function trackedPlan(domain, recipes, remembered) {
  if (!domain.goal) return null;
  if (remembered?.cells === domain.cells && remembered.steps.at(-1).recipe.id === domain.goal) return remembered.steps;
  return guideRecipe(domain, recipes.find(recipe => recipe.id === domain.goal), recipes);
}

// Only an input whose footprint conflicts with one removable tile can
// change a blocked plan. Filter those plots before rerunning the planner.
function recallCandidates(domain, goal, recipes) {
  const sites = new Map();
  const possible = new Set();
  for (const recipe of recipes) {
    const products = recipe.outputs.flatMap((type, i) =>
      !BASE_TILES.includes(type) && goal.inputs.includes(type) ? [i] : []);
    if (recipe !== goal && !products.length) continue;
    if (!recipe.inputs.every(type => BASE_TILES.includes(type))) continue;
    for (const keys of recipePlacements(recipe.id, domain)) {
      let conflict = null;
      let fits = true;
      for (let i = 0; i < keys.length; i++) {
        const cell = domain.cells[keys[i]];
        if (!cell || cell.type === recipe.inputs[i]) continue;
        if (conflict || cell.bound || !BASE_TILES.includes(cell.type)) { fits = false; break; }
        conflict = keys[i];
      }
      if (!fits) continue;
      if (recipe === goal && conflict) possible.add(conflict);
      for (const i of products) {
        const key = recipe.outputs[i] + ':' + keys[i];
        if (!sites.has(key)) sites.set(key, []);
        sites.get(key).push({ keys, conflict });
      }
    }
  }
  if (goal.inputs.every(type => BASE_TILES.includes(type))) return possible;
  for (const keys of recipePlacements(goal.id, domain)) {
    const options = [];
    let fits = true;
    for (let i = 0; i < keys.length; i++) {
      const type = goal.inputs[i];
      const cell = domain.cells[keys[i]];
      if (cell?.type === type) continue;
      if (BASE_TILES.includes(type)) {
        if (!cell) continue;
        if (cell.bound || !BASE_TILES.includes(cell.type)) { fits = false; break; }
        options.push([{ conflict: keys[i] }]);
      } else {
        const choices = sites.get(type + ':' + keys[i])?.filter(site =>
          !site.keys.some(key => key !== keys[i] && keys.includes(key)));
        if (!choices?.length) { fits = false; break; }
        options.push(choices);
      }
    }
    if (!fits) continue;
    // The guide requires disjoint footprints. If two buildings each need
    // their own recall, this layout cannot be unlocked in one move.
    const blocked = options.filter(choices => choices.every(c => c.conflict));
    if (blocked.length > 1) continue;
    for (const choices of blocked.length ? blocked : options) {
      for (const { conflict } of choices) if (conflict) possible.add(conflict);
    }
  }
  return possible;
}

// Only the open book page requests this search. Simulate the real recall
// command so a bridge or a bound support is never recommended.
export function findObstruction(run, recipe, recipes) {
  const candidates = recallCandidates(run.domain, recipe, recipes);
  let best = null;
  for (const key of Object.keys(run.domain.cells)) {
    if (!candidates.has(key)) continue;
    const recalled = recallTile(run, key);
    if (recalled === run) continue;
    const steps = guideRecipe(recalled.domain, recipe, recipes);
    if (!steps) continue;
    const missing = Object.values(planNeeds(recalled.domain, steps)).reduce((sum, n) => sum + n, 0);
    if (!best || missing < best.missing) best = { key, steps, missing };
    if (!missing) break;
  }
  return best;
}

// A single outer ring has no triangle of its own. Quote an expansion from
// the book only when it opens a real layout, optionally after one recall.
export function frontierPlan(run, recipe, recipes) {
  const offer = expansionOffer(run);
  if (!offer) return null;
  const domain = { ...run.domain, radius: offer.radius };
  const steps = guideRecipe(domain, recipe, recipes);
  return steps ? { steps } : findObstruction({ ...run, domain }, recipe, recipes);
}

export function sameLayout(a, b) {
  return a.recipe.id === b.recipe.id && a.keys.every((key, i) => key === b.keys[i]);
}

// Never move the player's preview to another legal center when they click.
export function placementFocus(options, key, hint) {
  const choices = options.filter(option => option.keys.includes(key));
  const option = (hint && choices.find(o => sameLayout(o, hint))) ?? choices[0];
  return option ? { option, scope: key, last: key } : { key };
}

export function relatedOptions(options, focus) {
  if (focus.guide) {
    if (focus.guide.length > 1) return [];
    if (focus.last) return options.filter(o => o.keys.includes(focus.last));
    return options.filter(o => o.recipe.id === focus.guide[0].recipe.id);
  }
  return focus.scope ? options.filter(o => o.keys.includes(focus.scope)) : options;
}

// A free triangle is needed for every three-hex complex. Never warn about
// temporary obstructions from terrain that the player can return to stock.
export function sealsLastTriangle(domain, option) {
  const flexible = key => {
    const cell = domain.cells[key];
    return !cell || (!cell.bound && BASE_TILES.includes(cell.type));
  };
  let hadRoom = false;
  for (const keys of recipePlacements('city', domain)) {
    if (!keys.every(flexible)) continue;
    if (keys.every(key => !option.keys.includes(key))) return false;
    hadRoom = true;
  }
  return hadRoom;
}
