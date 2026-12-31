import { getLord } from './lords.js';

export const COMMON_TILES = Object.freeze(['forest', 'village', 'mountain', 'meadow', 'lake', 'ruins']);
export const RARE_TILES = Object.freeze(['crystal', 'spring', 'bog']);
export const BASE_TILES = Object.freeze([...COMMON_TILES, ...RARE_TILES]);
export const RARE_TILE_INTERVAL = 5;
export const RARE_TILE_CHANCES = Object.freeze({ safe: .06, rich: .11, risky: .16 });
export const RARE_EXCHANGE_GOLD = 8;
export const isRareTile = type => RARE_TILES.includes(type);
export const winsUntilRareChoice = domain => RARE_TILE_INTERVAL - domain.victories % RARE_TILE_INTERVAL;
export const DOMAIN_RADIUS = 3;
export const MAX_DOMAIN_RADIUS = 5;
export const domainRadius = domain => domain?.radius === undefined ? DOMAIN_RADIUS : domain.radius;
export function domainCapacity(domain) {
  const radius = domainRadius(domain);
  return 1 + 3 * radius * (radius + 1);
}
const KEEP = '0,0';
const directions = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
const neighbors = new Map();
const distances = new Map();

// An exact key lookup also rejects aliases such as "01,0" and "-0,0".
for (let q = -MAX_DOMAIN_RADIUS; q <= MAX_DOMAIN_RADIUS; q++) {
  for (let r = -MAX_DOMAIN_RADIUS; r <= MAX_DOMAIN_RADIUS; r++) {
    const distance = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
    if (distance > MAX_DOMAIN_RADIUS) continue;
    distances.set(`${q},${r}`, distance);
    neighbors.set(`${q},${r}`, directions.map(([dq, dr]) => `${q + dq},${r + dr}`));
  }
}

const startingPairs = ['mountain', 'ruins', 'village'];

export function createDomain(seed) {
  // Seedless calls restore the original stock for pre-domain saves.
  const stock = Object.fromEntries(BASE_TILES.map(type => [type, type === 'forest' ? 1 : 0]));
  if (seed === undefined) {
    stock.mountain = 1;
    stock.ruins = 1;
  } else {
    const pair = startingPairs[(seed >>> 0) % startingPairs.length];
    stock[pair] = 2;
  }
  return {
    radius: DOMAIN_RADIUS,
    cells: {
      [KEEP]: { type: 'keep' },
      '1,0': { type: 'village' },
      '0,1': { type: 'forest' },
      '-1,0': { type: 'meadow' },
      '-1,1': { type: 'lake' }
    },
    stock,
    wood: 0,
    level: 1,
    victories: 0,
    builds: []
  };
}

function income(gold = 0, wood = 0, xp = 0, ingredients = 0) {
  return { gold, wood, xp, ingredients };
}

const yields = {
  keep: income(4),
  forest: income(0, 1),
  village: income(1),
  mountain: income(1),
  meadow: income(1),
  lake: income(0, 0, 1),
  ruins: income(0, 0, 1),
  crystal: income(2, 0, 1),
  spring: income(0, 1, 2),
  bog: income(1, 2),
  sawmill: income(2, 1),
  forestry: income(0, 2),
  ironwood: income(1, 3),
  city: income(3),
  grove: income(0, 2, 1),
  mine: income(4),
  farm: income(3),
  monastery: income(2, 0, 3),
  crypt: income(2, 0, 1, 2),
  bastion: income(2, 0, 2),
  obelisk: income(2, 0, 1, 1),
  cathedral: income(4, 0, 6),
  necropolis: income(4, 0, 2, 4),
  market: income(3, 0, 2),
  harbor: income(2, 1, 2),
  apiary: income(2, 2),
  forge: income(6, 1, 1),
  baths: income(2, 1, 6),
  herbalist: income(3, 3, 2),
  rangers: income(0, 3, 2),
  observatory: income(3, 0, 5),
  confluence: income(4, 3, 4),
  watchtower: income(1, 1, 2),
  beacon: income(3, 0, 7),
  garden: income(4, 3, 3),
  bonewatch: income(1, 1, 1, 1),
  soulspire: income(3, 0, 2, 4),
  ossuary: income(2, 4, 1, 3)
};

export function tileYield(type) {
  return Object.hasOwn(yields, type) ? { ...yields[type] } : income();
}

export function domainYield(domain) {
  const total = income();
  for (const { type } of Object.values(domain.cells)) {
    const amount = tileYield(type);
    total.gold += amount.gold;
    total.wood += amount.wood;
    total.xp += amount.xp;
    total.ingredients += amount.ingredients;
  }
  return total;
}

function recipe(id, kind, inputs, faction = null) {
  const outputs = kind === 'complex' ? [id, id, id]
    : kind === 'specialize' ? [id, 'forestry', 'forestry']
    : [id, inputs[1], inputs[2]];
  return Object.freeze({ id, kind, faction, inputs: Object.freeze(inputs), outputs: Object.freeze(outputs) });
}

const recipes = [
  recipe('sawmill', 'specialize', ['village', 'forest', 'forest']),
  recipe('city', 'complex', ['village', 'village', 'village']),
  recipe('grove', 'complex', ['forest', 'forest', 'forest']),
  recipe('mine', 'transform', ['village', 'mountain', 'mountain']),
  recipe('farm', 'transform', ['meadow', 'lake', 'meadow']),
  recipe('monastery', 'transform', ['village', 'ruins', 'ruins'], 'empire'),
  recipe('crypt', 'transform', ['village', 'ruins', 'ruins'], 'necropolis'),
  recipe('bastion', 'complex', ['mountain', 'ruins', 'lake'], 'empire'),
  recipe('obelisk', 'complex', ['mountain', 'ruins', 'lake'], 'necropolis'),
  recipe('ironwood', 'transform', ['forestry', 'mountain', 'lake']),
  recipe('cathedral', 'transform', ['monastery', 'sawmill', 'farm'], 'empire'),
  recipe('necropolis', 'transform', ['crypt', 'sawmill', 'farm'], 'necropolis'),
  recipe('market', 'transform', ['village', 'meadow', 'mountain']),
  recipe('harbor', 'transform', ['lake', 'village', 'mountain']),
  recipe('apiary', 'transform', ['meadow', 'forest', 'village']),
  recipe('rangers', 'transform', ['forestry', 'meadow', 'village']),
  recipe('watchtower', 'complex', ['ruins', 'forest', 'mountain'], 'empire'),
  recipe('bonewatch', 'complex', ['ruins', 'forest', 'mountain'], 'necropolis'),
  recipe('forge', 'transform', ['crystal', 'mountain', 'ruins']),
  recipe('baths', 'transform', ['spring', 'forest', 'meadow']),
  recipe('herbalist', 'transform', ['bog', 'meadow', 'lake']),
  recipe('beacon', 'transform', ['crystal', 'ruins', 'lake'], 'empire'),
  recipe('soulspire', 'transform', ['crystal', 'ruins', 'lake'], 'necropolis'),
  recipe('garden', 'transform', ['spring', 'village', 'meadow'], 'empire'),
  recipe('ossuary', 'transform', ['bog', 'village', 'meadow'], 'necropolis'),
  recipe('observatory', 'transform', ['mountain', 'crystal', 'spring']),
  recipe('confluence', 'complex', ['crystal', 'spring', 'bog'])
];

export function domainRecipes(lordId) {
  const lord = getLord(lordId);
  if (!lord) return [];
  const factions = [lord.primaryFaction, ...lord.secondaryFactions];
  return recipes.filter(({ faction }) => faction === null || factions.includes(faction));
}

function connected(cells) {
  if (cells[KEEP]?.type !== 'keep') return false;
  const seen = new Set([KEEP]);
  for (const key of seen) {
    for (const next of neighbors.get(key)) {
      if (neighbors.has(next) && cells[next]) seen.add(next);
    }
  }
  return seen.size === Object.keys(cells).length;
}

export function canPlaceTile(domain, key) {
  return distances.get(key) <= domainRadius(domain) && !domain.cells[key] && neighbors.get(key).some((next) => domain.cells[next]);
}

export function areDomainNeighbors(a, b) {
  return neighbors.has(a) && neighbors.has(b) && neighbors.get(a).includes(b);
}

export function canRecallTile(domain, key) {
  if (!(distances.get(key) <= domainRadius(domain))) return false;
  const cell = domain.cells[key];
  if (!BASE_TILES.includes(cell?.type) || cell.bound || cell.group) return false;
  const cells = { ...domain.cells };
  delete cells[key];
  return connected(cells);
}

function matches(cells, recipe, keys) {
  const [center, a, b] = keys;
  const ring = neighbors.get(center);
  return a !== b && ring.includes(a) && ring.includes(b)
    && (recipe.kind !== 'complex' || areDomainNeighbors(a, b))
    && recipe.inputs.every((type, i) => cells[keys[i]]?.type === type);
}

// One set of legal shapes for both the map's placement guide and actual builds.
// Direction permutations are equivalent for identical support types.
function* placements({ inputs: [centerType, first, second], kind }) {
  for (const [center, ring] of neighbors) {
    if (center === KEEP) continue;
    for (const a of ring) {
      if (a === KEEP || !neighbors.has(a)) continue;
      if (kind === 'complex' && centerType === first && center > a) continue;
      for (const b of ring) {
        if (b === KEEP || !neighbors.has(b) || a === b || (first === second && a > b)) continue;
        if (kind === 'complex' && !neighbors.get(a).includes(b)) continue;
        yield Object.freeze([center, a, b]);
      }
    }
  }
}

// A geometry depends on contact requirements and symmetry, never on faction.
const shapes = new Map();
const geometry = new Map();
for (const recipe of recipes) {
  const [center, a, b] = recipe.inputs;
  const signature = [recipe.kind === 'complex', center === a, a === b].join('/');
  if (!geometry.has(signature)) {
    const all = [...placements(recipe)];
    const footprints = new Map();
    for (let radius = DOMAIN_RADIUS; radius <= MAX_DOMAIN_RADIUS; radius++) {
      footprints.set(radius, Object.freeze(all.filter(keys => keys.every(key => distances.get(key) <= radius))));
    }
    const sites = new Map();
    for (const triplet of all) {
      if (!sites.has(triplet[0])) sites.set(triplet[0], []);
      sites.get(triplet[0]).push(triplet);
    }
    geometry.set(signature, { footprints, sites });
  }
  shapes.set(recipe.id, geometry.get(signature));
}

export function recipePlacements(id, domain) {
  return shapes.get(id)?.footprints.get(domainRadius(domain)) ?? [];
}

export function domainOptions(domain, lordId) {
  const options = [];
  const entries = Object.entries(domain.cells);
  const radius = domainRadius(domain);
  for (const recipe of domainRecipes(lordId)) {
    // Preserve the order in which players settled the centers, even across reloads.
    for (const [center, cell] of entries) {
      if (cell.type !== recipe.inputs[0]) continue;
      for (const keys of shapes.get(recipe.id).sites.get(center) ?? []) {
        if (recipe.inputs.every((type, i) => domain.cells[keys[i]]?.type === type && distances.get(keys[i]) <= radius)) {
          options.push({ recipe, keys: [...keys] });
        }
      }
    }
  }
  return options;
}

// Only the cells map is written. Existing cell objects may be shared with an earlier run.
function applyBuild(cells, recipe, keys) {
  recipe.outputs.forEach((type, i) => {
    const key = keys[i];
    if (recipe.kind === 'complex') cells[key] = { type, group: keys[0] };
    else if (type !== recipe.inputs[i]) cells[key] = { type };
    else if (BASE_TILES.includes(type)) cells[key] = { type, bound: true };
  });
}

function sameArray(actual, expected) {
  return Array.isArray(actual) && actual.length === expected.length
    && expected.every((value, i) => actual[i] === value);
}

export function activateRecipe(run, option) {
  if (run.phase !== 'hub' || !option?.recipe) return run;
  const candidate = option.recipe;
  const match = domainOptions(run.domain, run.lordId).find(({ recipe, keys }) =>
    recipe.id === candidate.id && recipe.kind === candidate.kind && recipe.faction === candidate.faction
    && sameArray(candidate.inputs, recipe.inputs) && sameArray(candidate.outputs, recipe.outputs)
    && sameArray(option.keys, keys));
  if (!match) return run;
  const { recipe, keys } = match;
  const cells = { ...run.domain.cells };
  applyBuild(cells, recipe, keys);
  const builds = [...run.domain.builds, { id: recipe.id, keys }];
  return { ...run, domain: { ...run.domain, cells, builds } };
}

function count(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

export function placeTile(run, type, key) {
  if (run.phase !== 'hub' || !BASE_TILES.includes(type) || !canPlaceTile(run.domain, key)) return run;
  const { cells, stock } = run.domain;
  if (!count(stock[type]) || stock[type] < 1) return run;
  return {
    ...run,
    domain: {
      ...run.domain,
      cells: { ...cells, [key]: { type } },
      stock: { ...stock, [type]: stock[type] - 1 }
    }
  };
}

export function recallTile(run, key) {
  if (run.phase !== 'hub' || !canRecallTile(run.domain, key)) return run;
  const cells = { ...run.domain.cells };
  const { type } = cells[key];
  delete cells[key];
  const { stock } = run.domain;
  if (!count(stock[type] + 1)) return run;
  return { ...run, domain: { ...run.domain, cells, stock: { ...stock, [type]: stock[type] + 1 } } };
}

export function exchangeTiles(run, type, target) {
  if (run.phase !== 'hub' || type === target || !BASE_TILES.includes(type) || !BASE_TILES.includes(target)) return run;
  const rare = isRareTile(type);
  if (rare !== isRareTile(target)) return run;
  if (rare && (!count(run.gold) || run.gold < RARE_EXCHANGE_GOLD)) return run;
  const { stock } = run.domain;
  const payment = rare ? 1 : 2;
  if (!count(stock[type]) || stock[type] < payment || !count(stock[target] + 1)) return run;
  const next = { ...stock, [type]: stock[type] - payment, [target]: stock[target] + 1 };
  return { ...run, ...(rare && { gold: run.gold - RARE_EXCHANGE_GOLD }), domain: { ...run.domain, stock: next } };
}

export function salvageTile(run, type) {
  if (run.phase !== 'hub' || !COMMON_TILES.includes(type)) return run;
  const { stock, wood } = run.domain;
  if (!count(stock[type]) || stock[type] < 1 || !count(wood + 1)) return run;
  return { ...run, domain: { ...run.domain, wood: wood + 1, stock: { ...stock, [type]: stock[type] - 1 } } };
}

export function keepCost(domain) {
  return 8 + 4 * (domain.level - 1);
}

// The new frontier opens space, never free income. Occupancy is checked only
// at purchase so recalling an unbound plot later cannot shrink the map.
const frontiers = new Map([
  [4, { level: 2, plots: 18, wood: 12, gold: 35 }],
  [5, { level: 4, plots: 48, wood: 24, gold: 140 }]
]);

export function expansionOffer(run) {
  const { domain, gold } = run;
  const radius = domainRadius(domain) + 1;
  const price = frontiers.get(radius);
  if (!price) return null;
  const settled = Object.keys(domain.cells).length;
  const capacity = domainCapacity({ radius });
  const ready = run.phase === 'hub' && domain.level >= price.level && settled >= price.plots &&
    count(domain.wood) && domain.wood >= price.wood && count(gold) && gold >= price.gold;
  return { ...price, radius, capacity, added: capacity - domainCapacity(domain), settled, ready };
}

export function expandDomain(run, radius) {
  const offer = expansionOffer(run);
  if (!offer?.ready || offer.radius !== radius) return run;
  return {
    ...run, gold: run.gold - offer.gold,
    domain: { ...run.domain, radius, wood: run.domain.wood - offer.wood }
  };
}

// From level III, a guild can supply half the wood for a specific set of
// spare tiles and a fee. The order stays fixed until the keep levels up.
const orders = ['farm', 'mine', 'grove', 'bastion', 'city', 'monastery', 'sawmill']
  .map(id => recipes.find(recipe => recipe.id === id).inputs);

export function keepOrder(run) {
  const { domain, seed } = run;
  if (domain.level < 3) return null;
  const cost = keepCost(domain);
  const index = ((seed >>> 0) % orders.length + domain.level - 3) % orders.length;
  const tiles = orders[index];
  const available = { ...domain.stock };
  const missing = tiles.filter(type => --available[type] < 0);
  const wood = cost / 2;
  const gold = cost * 2;
  return { tiles, missing, wood, gold, ready: !missing.length && run.gold >= gold && domain.wood >= wood };
}

export function upgradeKeep(run, method = 'wood') {
  if (run.phase !== 'hub') return run;
  const { domain, lordProgress } = run;
  const order = method === 'guild' ? keepOrder(run) : null;
  if (method !== 'wood' && !order?.ready) return run;
  const cost = order?.wood ?? keepCost(domain);
  if (!count(domain.wood) || domain.wood < cost || !count(lordProgress.skillPoints + 1)) return run;
  const stock = order ? { ...domain.stock } : domain.stock;
  if (order) for (const type of order.tiles) stock[type]--;
  return {
    ...run,
    ...(order && { gold: run.gold - order.gold }),
    domain: { ...domain, stock, wood: domain.wood - cost, level: domain.level + 1 },
    lordProgress: { ...lordProgress, skillPoints: lordProgress.skillPoints + 1 }
  };
}

// Store the goal by ID only. The guide derives legal sites from the live map.
export function trackRecipe(run, id) {
  if (run.phase !== 'hub' || run.domain.goal === id) return run;
  if (id != null && !domainRecipes(run.lordId).some(recipe => recipe.id === id)) return run;
  const domain = { ...run.domain };
  if (id == null) delete domain.goal;
  else domain.goal = id;
  return { ...run, domain };
}

function record(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function requireValid(condition, reason) {
  if (!condition) throw new Error(`Invalid domain: ${reason}`);
}

export function validateDomain(domain, lordId) {
  requireValid(getLord(lordId), 'unknown lord');
  requireValid(record(domain) && record(domain.cells) && record(domain.stock) && Array.isArray(domain.builds), 'shape');
  const { cells, stock, builds, level, victories, wood } = domain;
  const radius = domainRadius(domain);
  requireValid(radius === DOMAIN_RADIUS || (frontiers.has(radius) && level >= frontiers.get(radius).level), 'radius');
  requireValid(count(level) && level >= 1 && count(keepCost(domain)) && count(victories) && count(wood), 'progress');
  requireValid(Object.keys(stock).length === BASE_TILES.length && BASE_TILES.every((type) => count(stock[type])), 'stock');
  for (const [key, cell] of Object.entries(cells)) {
    requireValid(distances.get(key) <= radius && record(cell), 'cell');
  }
  requireValid(connected(cells), 'keep or connectivity');

  // Every built cell and every support stays on the board. Its first use must
  // start from base terrain. Later uses must follow the actual previous output.
  const replay = { [KEEP]: { type: 'keep' } };
  const allowed = domainRecipes(lordId);
  requireValid(!Object.hasOwn(domain, 'goal') || allowed.some(recipe => recipe.id === domain.goal), 'recipe goal');
  for (const build of builds) {
    const recipe = allowed.find(({ id }) => id === build?.id);
    requireValid(recipe && Array.isArray(build.keys) && build.keys.length === 3, 'build');
    const { keys } = build;
    for (const [i, type] of recipe.inputs.entries()) {
      const key = keys[i];
      requireValid(neighbors.has(key) && Object.hasOwn(cells, key), 'missing build cell');
      if (!replay[key]) {
        requireValid(BASE_TILES.includes(type), 'missing prerequisite');
        replay[key] = { type };
      }
    }
    requireValid(matches(replay, recipe, keys), 'build inputs or geometry');
    applyBuild(replay, recipe, keys);
  }

  for (const [key, cell] of Object.entries(cells)) {
    const expected = replay[key] ?? (BASE_TILES.includes(cell.type) && { type: cell.type });
    requireValid(expected && Object.keys(cell).length === Object.keys(expected).length
      && Object.entries(expected).every(([field, value]) => cell[field] === value), 'cell does not match builds');
  }
}
