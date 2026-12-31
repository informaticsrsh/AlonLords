import { getUnit, units } from './catalog.js';
import { unitMaxHp } from './actions.js';
import { getRecruitmentCost } from './balance.js';
import { COMMON_TILES, RARE_TILES, RARE_TILE_CHANCES, createDomain, domainYield, isRareTile, winsUntilRareChoice } from './domain.js';
import { addLordExperience, createLordProgress, experienceToNextLordLevel, getBattleLordStats, getLord, getLordStarterUnitIds, LORD_ATTRIBUTE_UPGRADES, normalizeLordProgress } from './lords.js';

const enemyProfiles = {
  safe: {
    leadership: 4, growth: 1, maxUnits: 2, label: 'Легкий загін',
    commander: { id: 'enemy_lord_vanguard', name: 'Капітан авангарду', battlePower: 2, vitality: 2, crystalRegenSpeed: 6 }
  },
  rich: {
    leadership: 8, growth: 2, maxUnits: 4, label: 'Середній загін',
    commander: { id: 'enemy_lord_legionary', name: 'Легіонний трибун', battlePower: 3, vitality: 3, crystalRegenSpeed: 8 }
  },
  risky: {
    leadership: 12, growth: 3, maxUnits: 6, label: 'Важкий загін',
    commander: { id: 'enemy_lord_warlord', name: 'Воєначальник перевалу', battlePower: 4, vitality: 4, crystalRegenSpeed: 10 }
  }
};

export const PATH_TILE_COUNTS = Object.freeze({ safe: 2, rich: 3, risky: 4 });
const routeIds = Object.keys(PATH_TILE_COUNTS);

export const HARD_BATTLE_VICTORIES_PER_UNIT_UNLOCK = 3;
const ENEMY_TACTICS = 17;

// This is deliberately a list of stable faction ids rather than a collection
// of unit ids.  When a new faction receives combat-ready units in the
// catalog, add its id here (or pass `enemyFactionIds` to generateEnemyArmy)
// and its eligible units immediately participate in enemy compositions.
// Unknown or not-yet-authored factions are simply empty, so they can be
// prepared in configuration before their unit data ships.
export const DEFAULT_ENEMY_FACTION_IDS = Object.freeze(['empire', 'necropolis']);

/**
 * Returns the deployment formation unlocked by a lord's tactics attribute.
 * Columns are always the frontline width; rows extend toward the backline.
 */
export function getTacticsFormation(tactics) {
  const value = Math.max(0, Number(tactics) || 0);
  if (value <= 2) return { rows: 2, columns: 2 };
  if (value <= 4) return { rows: 2, columns: 3 };
  if (value <= 8) return { rows: 2, columns: 4 };
  if (value <= 16) return { rows: 3, columns: 4 };
  return { rows: 3, columns: 5 };
}

// Difficulty now advances by half a point per battle. Keep the defeat rollback
// expressed in battles as well: a loss still removes roughly five battles of progress.
const DIFFICULTY_GAIN_PER_VICTORY = 0.5;
const DIFFICULTY_LOSS_ON_DEFEAT = 2.5;

const EVOLUTION_GOLD_COST_BY_TIER = Object.freeze({
  1: 10,
  2: 20,
  3: 35
});

function usesNecromancyIngredients(unit) {
  return unit?.faction === 'necropolis' && ['zombie', 'skeleton'].includes(unit.line);
}

function hasNecropolisFactionBonus(run) {
  const lord = getLord(run.lordId);
  const gate = lord?.factionBonusGate ?? [lord?.primaryFaction];
  return gate.includes('necropolis');
}

function hasNecromancyIngredientResource(run) {
  return getRecruitmentFactionIds(run).has('necropolis');
}

export function getEvolutionRequirements(unit) {
  if (!unit?.combat?.evolutions?.length) return null;

  return {
    experience: unit.combat.expToUpgrade ?? 100,
    gold: EVOLUTION_GOLD_COST_BY_TIER[unit.tier] ?? 0
  };
}

export function getUnitExperienceCap(unit) {
  return getEvolutionRequirements(unit)?.experience ?? 0;
}

export function getUnitExperienceMultiplier(unit) {
  return 1 / 2 ** Math.max(0, (unit?.tier ?? 1) - 1);
}

function createRunRng(seed) {
  let state = Number(seed) >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function getEnemyLeadershipBudget(pathId, difficulty) {
  const profile = enemyProfiles[pathId] ?? enemyProfiles.safe;
  // Army compositions require an integer leadership budget. Difficulty itself
  // may use half-steps, so round the resulting capacity down.
  return Math.floor(profile.leadership + (difficulty - 1) * profile.growth);
}

function getLordStarterUnits(run) {
  return getLordStarterUnitIds(run.lordId).filter((unitId) => getUnit(unitId));
}

function getRecruitmentFactionIds(run) {
  const lord = getLord(run.lordId);
  return new Set([lord?.primaryFaction ?? 'empire', ...(lord?.secondaryFactions ?? [])]);
}

function getUnlockableUnitIds(run) {
  const starterUnitIds = new Set(getLordStarterUnits(run));
  // The current recruitment roster consists of tier-1 units. Higher tiers are
  // obtained through unit evolution, rather than recruited directly.
  return units
    .filter((unit) => unit.tier === 1 && getRecruitmentFactionIds(run).has(unit.faction) && !starterUnitIds.has(unit.id))
    .map((unit) => unit.id);
}

function getUnlockedUnitIds(run) {
  const starterUnitIds = getLordStarterUnits(run);
  const allowedUnitIds = new Set([...starterUnitIds, ...getUnlockableUnitIds(run)]);
  const savedUnitIds = Array.isArray(run.unlockedUnitIds) ? run.unlockedUnitIds : starterUnitIds;
  return [...new Set([...starterUnitIds, ...savedUnitIds])].filter((unitId) => allowedUnitIds.has(unitId));
}

export function getRecruitableUnits(run) {
  const unlockedUnitIds = new Set(getUnlockedUnitIds(run));
  return units.filter((unit) => unit.tier === 1 && unlockedUnitIds.has(unit.id));
}

export function getUnitUnlockProgress(run) {
  const unlockedUnitIds = new Set(getUnlockedUnitIds(run));
  const remainingUnitIds = getUnlockableUnitIds(run).filter((unitId) => !unlockedUnitIds.has(unitId));
  const hardBattleVictories = Math.max(0, Number(run.hardBattleVictories) || 0);
  return {
    hardBattleVictories,
    victoriesUntilNextUnlock: remainingUnitIds.length === 0
      ? 0
      : HARD_BATTLE_VICTORIES_PER_UNIT_UNLOCK - (hardBattleVictories % HARD_BATTLE_VICTORIES_PER_UNIT_UNLOCK),
    remainingUnitIds
  };
}

function selectUnitUnlock(run, hardBattleVictories, unlockedUnitIds) {
  const candidates = getUnlockableUnitIds(run).filter((unitId) => !unlockedUnitIds.includes(unitId));
  if (candidates.length === 0 || hardBattleVictories % HARD_BATTLE_VICTORIES_PER_UNIT_UNLOCK !== 0) return null;
  const rng = createRunRng(Number(run.seed) + hardBattleVictories * 7919);
  return candidates[Math.floor(rng() * candidates.length)];
}

function shuffledCopy(candidates, rng) {
  const shuffled = [...candidates];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(rng() * (index + 1));
    [shuffled[index], shuffled[randomIndex]] = [shuffled[randomIndex], shuffled[index]];
  }
  return shuffled;
}

function createEnemyCompositions(candidates, leadershipBudget, maxUnits, formation, limit = 128) {
  const compositions = [];
  // For each suffix of the shuffled pool, bound what can still be spent
  // with the remaining slots and at most two copies of any one soldier.
  const capacity = Array.from({ length: candidates.length + 1 }, () => Array(maxUnits + 1).fill(0));
  for (let i = candidates.length - 1; i >= 0; i--) {
    const cost = candidates[i].combat.leadershipCost;
    const rest = capacity[i + 1];
    for (let slots = 1; slots <= maxUnits; slots++) {
      capacity[i][slots] = Math.max(rest[slots], cost + rest[slots - 1], slots >= 2 ? 2 * cost + rest[slots - 2] : 0);
    }
  }

  function collect(startIndex, remaining, units) {
    const slots = maxUnits - units.length;
    for (let index = startIndex; index < candidates.length; index++) {
      if (capacity[index][slots] < remaining) break;
      const unit = candidates[index];
      const cost = unit.combat.leadershipCost;
      // Try pairs first to preserve the original seeded traversal order.
      for (let copies = Math.min(2, slots); copies > 0; copies--) {
        const left = remaining - copies * cost;
        if (left < 0 || left > capacity[index + 1][slots - copies]) continue;
        const next = copies === 2 ? [...units, unit, unit] : [...units, unit];
        if (left > 0) collect(index + 1, left, next);
        else if (canPlaceEnemyComposition(next, formation)) compositions.push(next);
        if (compositions.length >= limit) return;
      }
    }
  }

  // A late campaign can exceed the most expensive legal formation. Use the
  // strongest affordable total instead of presenting an empty battlefield.
  const ceiling = Math.min(leadershipBudget, capacity[0][maxUnits]);
  for (let total = ceiling; total > 0 && !compositions.length; total--) collect(0, total, []);
  return compositions;
}

function fitsEnemyPlacement(occupied, footprint, position, formation) {
  if (position.row + footprint.rows > formation.rows || position.column + footprint.columns > formation.columns) return false;
  for (let row = position.row; row < position.row + footprint.rows; row += 1) {
    for (let column = position.column; column < position.column + footprint.columns; column += 1) {
      if (occupied.has(`${row}:${column}`)) return false;
    }
  }
  return true;
}

function isEnemyFrontliner(unit) {
  return unit.role === 'melee';
}

function formationColumnOrder(seed, unit, columns) {
  // A centered formation is easier to protect. The deterministic mirror keeps
  // two otherwise identical enemy armies from always leaning to the left.
  const identity = `${seed}:${unit.id}`.split('').reduce((sum, character) => sum + character.charCodeAt(0), 0);
  const center = (columns - 1) / 2;
  const mirrored = identity % 2 !== 0;
  return Array.from({ length: columns }, (_, column) => column)
    .sort((left, right) => Math.abs(left - center) - Math.abs(right - center)
      || (mirrored ? right - left : left - right));
}

function placeEnemyUnit(unit, occupied, seed, formation) {
  const footprint = unit.gridFootprint ?? { rows: 1, columns: 1 };
  // Melee troops claim the front line; ranged and support troops stay behind
  // it. Rows are still tried in order so a packed army remains deployable.
  const rows = Array.from({ length: formation.rows }, (_, row) => row);
  if (!isEnemyFrontliner(unit)) rows.reverse();
  for (const row of rows) {
    for (const column of formationColumnOrder(seed, unit, formation.columns)) {
      const position = { row, column };
      if (!fitsEnemyPlacement(occupied, footprint, position, formation)) continue;
      for (let occupiedRow = row; occupiedRow < row + footprint.rows; occupiedRow += 1) {
        for (let occupiedColumn = column; occupiedColumn < column + footprint.columns; occupiedColumn += 1) occupied.add(`${occupiedRow}:${occupiedColumn}`);
      }
      return position;
    }
  }
  return null;
}

function createEnemyFormation(composition, seed, formation) {
  const occupied = new Set();
  const placements = new Map();
  const deploymentOrder = composition
    .map((unit, index) => ({ unit, index }))
    // Large frontliners reserve their legal space first. This avoids putting a
    // cavalry footprint behind an archer just because it appeared later.
    .sort((left, right) => Number(isEnemyFrontliner(right.unit)) - Number(isEnemyFrontliner(left.unit))
      || ((right.unit.gridFootprint?.rows ?? 1) * (right.unit.gridFootprint?.columns ?? 1)) - ((left.unit.gridFootprint?.rows ?? 1) * (left.unit.gridFootprint?.columns ?? 1))
      || left.index - right.index);
  for (const { unit, index } of deploymentOrder) {
    const position = placeEnemyUnit(unit, occupied, seed, formation);
    if (!position) return null;
    placements.set(index, position);
  }
  return composition.map((unit, index) => ({ ...unit, position: placements.get(index) }));
}

function canPlaceEnemyComposition(composition, formation) {
  return Boolean(createEnemyFormation(composition, 1, formation));
}

function createEnemyLord(pathId, difficulty, leadershipUsed) {
  const profile = enemyProfiles[pathId] ?? enemyProfiles.safe;
  const level = Math.max(1, Math.ceil(Number(difficulty) || 1));
  const scale = level - 1;
  const commander = profile.commander;
  const crystalVolume = 40 + leadershipUsed * 2 + scale * 5;
  const crystalRegenSpeed = commander.crystalRegenSpeed + Math.ceil(leadershipUsed / 3) + scale * 2;
  return {
    id: commander.id,
    name: commander.name,
    level,
    leadership: Math.max(leadershipUsed, getEnemyLeadershipBudget(pathId, difficulty)),
    tactics: ENEMY_TACTICS,
    battlePower: commander.battlePower + Math.floor(scale * 0.75),
    vitality: commander.vitality + Math.floor(scale * 0.5),
    crystalVolume,
    crystalRegenSpeed,
    primaryFaction: 'empire',
    secondaryFactions: [],
    signatureSkill: {
      id: 'enemy_command',
      name: 'Командна присутність',
      summary: 'Підсилює загін характеристиками його командира.',
      scalesWithLevel: true
    }
  };
}

/** Створює армію Імперії з командиром і рольовою бойовою формацією. */
export function generateEnemyArmy({ pathId, difficulty = 1, seed = 1, enemyFactionIds = DEFAULT_ENEMY_FACTION_IDS }) {
  const profile = enemyProfiles[pathId] ?? enemyProfiles.safe;
  const leadershipBudget = getEnemyLeadershipBudget(pathId, difficulty);
  const maxTier = difficulty >= 7 ? 3 : difficulty >= 3 ? 2 : 1;
  const rng = createRunRng(seed);
  const candidates = getEnemyPoolUnits(enemyFactionIds, maxTier);
  const formation = getTacticsFormation(ENEMY_TACTICS);
  const compositions = createEnemyCompositions(shuffledCopy(candidates, rng), leadershipBudget, profile.maxUnits, formation);
  const selectedComposition = compositions[Math.floor(rng() * compositions.length)] ?? [];
  const army = selectedComposition.map((unit, index) => ({ ...unit, id: `enemy-${unit.id}-${index + 1}`, unitId: unit.id }));
  const units = createEnemyFormation(army, seed, formation) ?? [];
  const leadershipUsed = units.reduce((total, unit) => total + unit.combat.leadershipCost, 0);
  const lord = createEnemyLord(pathId, difficulty, leadershipUsed);
  // The commander owns the enemy crystal, so his profile is the single source
  // for both the unit formulas and the shared mana pool in battle.
  const crystal = {
    manaMax: lord.crystalVolume,
    manaRegen: lord.crystalRegenSpeed / 5
  };
  return { label: profile.label, leadershipBudget, leadershipUsed, lord, crystal, formation, units };
}

/**
 * Resolves a faction-based enemy pool against the complete unit catalog.
 * Keeping this generic means the generator does not need an update for every
 * new faction: only its data and an id in the pool are required.
 */
export function getEnemyPoolUnits(factionIds = DEFAULT_ENEMY_FACTION_IDS, maxTier = 4) {
  const enabledFactionIds = new Set(
    (Array.isArray(factionIds) ? factionIds : DEFAULT_ENEMY_FACTION_IDS)
      .filter((factionId) => typeof factionId === 'string' && factionId.length > 0)
  );
  return units.filter((unit) => enabledFactionIds.has(unit.faction)
    && unit.tier <= maxTier
    && unit.combat);
}

/**
 * A new recruit starts with useful, event-aware tactics. The player may later
 * reorder these actions and tune the health/crystal thresholds in the UI.
 */
export function createDefaultTactics(unit) {
  const priority = (action) => {
    if (action.targetRule?.selection === 'corpse_of_dead_ally') return 0;
    if (action.effectKind === 'heal') return 1;
    if (action.effectKind === 'buff') return 2;
    if (action.effectKind === 'control') return 3;
    if (action.manaCost) return 4;
    if (action.effectKind === 'damage') return 5;
    return 6;
  };
  const actions = [...unit.combat.actions].sort((left, right) => priority(left) - priority(right));
  return {
    actionPriority: actions.map((action) => action.id),
    actionRules: Object.fromEntries(actions.map((action) => {
      const isRevive = action.targetRule?.selection === 'corpse_of_dead_ally';
      const isStatusSkill = ['buff', 'debuff', 'control'].includes(action.effectKind) && !isRevive;
      return [action.id, {
        allyHealth: action.effectKind === 'heal' && !isRevive ? 'any_below' : 'any',
        healthThreshold: 65,
        enemyHealth: 'any',
        enemyHealthThreshold: 65,
        effectState: isStatusSkill ? 'missing' : 'any',
        crystal: action.manaCost && action.effectKind !== 'summon' ? 'at_least' : 'enough',
        crystalValue: action.manaCost ?? 0,
        ingredient: action.ingredientCost || action.ingredientAltCast ? 'auto' : 'enough',
        ingredientReserve: 0,
        ingredientHealthThreshold: 35
      }];
    })),
    // An untouched target order deliberately uses the target rule authored
    // for each skill (for example, a sniper keeps "lowest HP").
    targetPriority: {}
  };
}

// Promotion can replace every action ID. Retain priorities between shared
// skills, but insert newly learned skills at their normal default ranks.
// In particular, a new conditional heal must come before a repeatable strike.
export function tacticsForRank(unit, previous) {
  const defaults = createDefaultTactics(unit);
  if (!previous) return defaults;
  const saved = Array.isArray(previous.actionPriority) ? previous.actionPriority : [];
  const shared = [...new Set(saved.filter(id => defaults.actionPriority.includes(id)))];
  let index = 0;
  const order = defaults.actionPriority.map(id => shared.includes(id) ? shared[index++] : id);
  const actionRules = Object.fromEntries(order.map(id => [
    id, { ...defaults.actionRules[id], ...previous.actionRules?.[id] }
  ]));
  return { ...defaults, ...previous, actionPriority: order, actionRules };
}

function createRunSeed() {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi?.getRandomValues) {
    const values = new Uint32Array(1);
    cryptoApi.getRandomValues(values);
    return values[0] || 1;
  }
  return Math.floor(Math.random() * 0xffffffff) + 1;
}

export function createRun({ lordId = 'empire_lord_henrik', seed = createRunSeed() } = {}) {
  const lord = getLord(lordId) ?? getLord('empire_lord_henrik');
  return {
    lordId: lord.id,
    lordProgress: createLordProgress(),
    seed,
    lives: 3,
    gold: 20,
    difficulty: 1,
    economicLimit: lord.leadership,
    mines: 0,
    domain: createDomain(seed),
    necromancyIngredients: lord.primaryFaction === 'necropolis' ? 10 : 0,
    unlockedUnitIds: getLordStarterUnitIds(lord.id),
    hardBattleVictories: 0,
    lastUnlockedUnitId: null,
    army: [],
    nextUnitNumber: 1,
    phase: 'hub'
  };
}

/** Combines a lord definition with the saved campaign-specific progression. */
export function getRunLord(run) {
  const lord = getLord(run.lordId) ?? getLord('empire_lord_henrik');
  const progress = normalizeLordProgress(run.lordProgress);
  const upgradedStats = Object.fromEntries(Object.entries(LORD_ATTRIBUTE_UPGRADES).map(([attribute, upgrade]) => [
    attribute,
    lord[attribute] + progress.attributes[attribute] * upgrade.amount
  ]));
  return {
    ...lord,
    ...progress,
    ...upgradedStats,
    experienceToNextLevel: experienceToNextLordLevel(progress.level)
  };
}

// Keep the number of HP lost to wounds when the lord raises the health cap.
// A recruit with null HP already uses the current maximum. Fallen soldiers
// must go through their own recovery rules, even if the lord just levelled up.
function applyHealthGrowth(run, lordProgress, army) {
  const before = getBattleLordStats(getRunLord(run));
  const after = getBattleLordStats(getRunLord({ ...run, lordProgress }));
  return army.map(member => {
    if (!(member.hp > 0)) return member;
    const unit = getUnit(member.unitId);
    const oldMax = unitMaxHp(unit, before);
    const newMax = unitMaxHp(unit, after);
    if (newMax <= oldMax) return member;
    return { ...member, hp: newMax - Math.max(0, oldMax - member.hp) };
  });
}

export function spendLordAttributePoint(run, attribute) {
  if (run.phase !== 'hub') return run;
  if (!LORD_ATTRIBUTE_UPGRADES[attribute]) return run;
  const progress = normalizeLordProgress(run.lordProgress);
  if (progress.skillPoints < 1) return { ...run, lordProgress: progress };
  const lordProgress = {
    ...progress,
    skillPoints: progress.skillPoints - 1,
    attributes: { ...progress.attributes, [attribute]: progress.attributes[attribute] + 1 }
  };
  const army = attribute === 'vitality' ? applyHealthGrowth(run, lordProgress, run.army) : run.army;
  return { ...run, lordProgress, army };
}

export function recruitUnit(run, unitId) {
  if (run.phase !== 'hub') return run;
  const unit = getUnit(unitId);
  if (!unit?.combat || !getUnlockedUnitIds(run).includes(unitId)) return run;
  const cost = getRecruitmentCost(unit);
  // Leadership determines the force that can be fielded, rather than the
  // number of units a lord may keep in reserve. Recruitment is limited by
  // gold only; deployment applies the leadership budget before a battle.
  const ingredientRecruitment = usesNecromancyIngredients(unit);
  if (ingredientRecruitment ? (run.necromancyIngredients ?? 0) < cost : run.gold < cost) return run;

  const member = {
    instanceId: `${unitId}-${run.nextUnitNumber}`,
    unitId,
    faction: unit.faction,
    raceType: unit.raceType,
    hp: null,
    exp: 0,
    position: null,
    tactics: createDefaultTactics(unit)
  };
  return {
    ...run,
    ...(ingredientRecruitment ? { necromancyIngredients: run.necromancyIngredients - cost } : { gold: run.gold - cost }),
    army: [...run.army, member], nextUnitNumber: run.nextUnitNumber + 1
  };
}

export function updateArmyMember(run, instanceId, update) {
  return {
    ...run,
    army: run.army.map((member) => member.instanceId === instanceId ? { ...member, ...update } : member)
  };
}

// Use the same whole-gold quote for the garrison and the debit. Multiple
// living keepers provide the best available rate to the entire roster.
export function getRecoveryCost(run, member, maxHp) {
  if (!member || member.hp == null || member.hp >= maxHp) return 0;
  const base = member.hp === 0 ? 10 : Math.ceil((maxHp - member.hp) / 10);
  if (getUnit(member.unitId)?.raceType !== 'undead') return base;
  let discount = 0;
  for (const keeper of run.army) {
    if (keeper.hp === 0) continue;
    const passive = getUnit(keeper.unitId)?.combat?.passives?.find(item => item.id === 'crypt_upkeep');
    discount = Math.max(discount, passive?.recoveryDiscount ?? 0);
  }
  return Math.ceil(base * (1 - discount));
}

export function healUnit(run, instanceId, maxHp) {
  if (run.phase !== 'hub') return run;
  const member = run.army.find((item) => item.instanceId === instanceId);
  if (!member || member.hp === null || member.hp <= 0 || member.hp >= maxHp) return run;
  const cost = getRecoveryCost(run, member, maxHp);
  if (run.gold < cost) return run;
  return { ...updateArmyMember(run, instanceId, { hp: maxHp }), gold: run.gold - cost };
}

export function reviveUnit(run, instanceId, maxHp) {
  if (run.phase !== 'hub') return run;
  const member = run.army.find((item) => item.instanceId === instanceId);
  const cost = getRecoveryCost(run, member, maxHp);
  if (!member || member.hp !== 0 || run.gold < cost) return run;
  return { ...updateArmyMember(run, instanceId, { hp: Math.ceil(maxHp / 2) }), gold: run.gold - cost };
}

/**
 * Permanently removes a fallen member from the reserve. Necropolis-capable
 * lords turn the body into 3^tier necromancy ingredients; other lords may still
 * clear the reserve, but do not have that resource to receive.
 */
export function discardDeadUnit(run, instanceId) {
  if (run.phase !== 'hub') return run;
  const member = run.army.find((item) => item.instanceId === instanceId);
  if (!member || member.hp !== 0) return run;

  const receivesIngredient = hasNecromancyIngredientResource(run);
  const unit = getUnit(member.unitId);
  const ingredientReward = 3 ** Math.max(1, Number(unit?.tier) || 1);
  return {
    ...run,
    army: run.army.filter((item) => item.instanceId !== instanceId),
    ...(receivesIngredient ? { necromancyIngredients: Math.max(0, Number(run.necromancyIngredients) || 0) + ingredientReward } : {})
  };
}

export function evolveUnit(run, instanceId, targetUnitId) {
  if (run.phase !== 'hub') return run;
  const member = run.army.find((item) => item.instanceId === instanceId);
  if (!member || member.hp === 0) return run;
  const source = getUnit(member.unitId);
  const target = getUnit(targetUnitId);
  const requirements = getEvolutionRequirements(source);
  const ingredientEvolution = usesNecromancyIngredients(source);
  if (!source?.combat?.evolutions.includes(targetUnitId) || !target?.combat || !requirements || member.exp < requirements.experience || (ingredientEvolution ? (run.necromancyIngredients ?? 0) < requirements.gold : run.gold < requirements.gold)) return run;
  return {
    ...updateArmyMember(run, instanceId, { unitId: targetUnitId, faction: target.faction, raceType: target.raceType, hp: null, exp: 0, position: null, tactics: tacticsForRank(target, member.tactics) }),
    ...(ingredientEvolution ? { necromancyIngredients: run.necromancyIngredients - requirements.gold } : { gold: run.gold - requirements.gold })
  };
}

export function choosePath(run, path) {
  if (run.phase !== 'hub' || run.army.length === 0 || run.army.every((member) => member.hp === 0)) return run;
  return { ...run, phase: 'battle', selectedPath: path, lastUnlockedUnitId: null };
}

// Independent of enemy/combat RNG and difficulty, which can roll back on defeat.
function rewardRng(run, stream) {
  const key = `${run.seed}:${stream}:${run.domain.victories}`;
  let seed = 2166136261;
  for (const char of key) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
  // Mix the entire counter before seeding the linear game RNG. Otherwise
  // neighboring victory numbers produce almost fixed third/fourth tile offsets.
  seed = Math.imul(seed ^ (seed >>> 16), 0x7feb352d);
  seed = Math.imul(seed ^ (seed >>> 15), 0x846ca68b);
  return createRunRng(seed ^ (seed >>> 16));
}

function rollTiles(run, id, rewardVersion = 2) {
  // Roll the original six-terrain sequence first, even on guaranteed drops.
  const rng = rewardRng(run, id);
  const tiles = Array.from({ length: PATH_TILE_COUNTS[id] }, () => COMMON_TILES[Math.floor(rng() * COMMON_TILES.length)]);
  if (rewardVersion === 1) return tiles;
  const guaranteed = winsUntilRareChoice(run.domain) === 1;
  if (guaranteed || rng() < RARE_TILE_CHANCES[id]) {
    // A shared permutation assigns each route a unique type regardless of
    // which routes rolled a drop or the order in which they were queried.
    const rares = shuffledCopy(RARE_TILES, rewardRng(run, 'rare'));
    tiles[tiles.length - 1] = rares[routeIds.indexOf(id)];
  }
  return tiles;
}

// Scouts reveal one actual tile per route. Prefer different leads when possible
// without changing the roll, its order, or a pending battle's stored rewards.
export function getRouteScouts(run) {
  const [safe, rich, risky] = routeIds.map(id => {
    const tiles = rollTiles(run, id);
    const last = tiles.at(-1);
    return isRareTile(last) ? [last] : tiles;
  });
  let best;
  let variety = 0;
  for (const a of safe) {
    for (const b of rich) {
      for (const c of risky) {
        const distinct = new Set([a, b, c]).size;
        if (distinct <= variety) continue;
        best = { safe: a, rich: b, risky: c };
        if (distinct === 3) return best;
        variety = distinct;
      }
    }
  }
  return best;
}

/** Both the replay report and the commit use the same pre-battle snapshot. */
export function getBattleRewards(run, { outcome, battleExperienceReward = 0, defeatedEnemyCount = 0 }, rewardVersion) {
  const victory = outcome === 'victory';
  const path = victory ? run.selectedPath : null;
  const awardsTiles = path?.reward?.type === 'tiles';
  // A pending pre-domain battle keeps its original payout, including existing mines.
  const legacy = awardsTiles ? null : path;
  const income = awardsTiles ? domainYield(run.domain) : { gold: 0, wood: 0, xp: 0, ingredients: 0 };
  const domainIncome = { ...income, gold: income.gold + (victory ? run.mines : 0) };
  const killExperience = Math.max(0, Number(battleExperienceReward) || 0);
  return {
    tileRewards: awardsTiles ? rollTiles(run, path.id, rewardVersion) : [],
    domainIncome,
    battleExperienceReward: killExperience,
    lordExperienceReward: killExperience + domainIncome.xp + (legacy?.lordExperienceReward ?? 0),
    goldReward: domainIncome.gold + (legacy?.goldReward ?? 0),
    ingredientReward: domainIncome.ingredients + (victory ? Math.max(0, Number(defeatedEnemyCount) || 0) : 0),
    skillPointReward: legacy?.skillPointReward ?? 0,
    mineReward: legacy?.mineReward ?? 0,
    economicLimitReward: legacy?.economicLimitReward ?? 0
  };
}

function collectDomainIncome(domain, { tileRewards, domainIncome }) {
  if (!tileRewards.length) return domain;
  const stock = { ...domain.stock };
  for (const tile of tileRewards) stock[tile] += 1;
  return { ...domain, stock, victories: domain.victories + 1, wood: domain.wood + domainIncome.wood };
}

export function finishBattle(run, { victory, outcome = victory ? 'victory' : 'defeat', army = run.army, battleExperienceReward = 0, participatedInstanceIds = army.map((member) => member.instanceId), necromancyIngredients = run.necromancyIngredients ?? 0, defeatedEnemyCount = 0, maxHpByInstance = {} }, rewardVersion) {
  // The simulator may end at the round cap with both armies alive.  Keep that
  // draw distinct from a defeat: it preserves the battle state and earned
  // kill experience, but neither grants path rewards nor penalizes the run.
  const isVictory = outcome === 'victory';
  const isDefeat = outcome === 'defeat';
  const nextDifficulty = isVictory
    ? run.difficulty + DIFFICULTY_GAIN_PER_VICTORY
    : isDefeat ? Math.max(1, run.difficulty - DIFFICULTY_LOSS_ON_DEFEAT) : run.difficulty;
  const lives = isDefeat ? run.lives - 1 : run.lives;
  const rewards = getBattleRewards(run, { outcome, battleExperienceReward, defeatedEnemyCount }, rewardVersion);
  const participants = new Set(participatedInstanceIds);
  const survivors = army.filter((member) => participants.has(member.instanceId) && (member.hp === null || member.hp === undefined || Number(member.hp) > 0));
  const experiencePerSurvivor = survivors.length > 0 ? rewards.battleExperienceReward / survivors.length : 0;
  const experiencedArmy = army.map((member) => {
    // Reserve units neither fight nor receive battle experience.
    if (!participants.has(member.instanceId)) return member;
    const unit = getUnit(member.unitId);
    const experienceCap = getUnitExperienceCap(unit);
    const currentExperience = Math.min(experienceCap, Math.max(0, Number(member.exp) || 0));
    const isSurvivor = member.hp === null || member.hp === undefined || Number(member.hp) > 0;
    const gainedExperience = isSurvivor ? experiencePerSurvivor * getUnitExperienceMultiplier(unit) : 0;

    return {
      ...member,
      exp: Math.min(experienceCap, currentExperience + gainedExperience)
    };
  });
  const experiencedLordProgress = addLordExperience(run.lordProgress, rewards.lordExperienceReward);
  const lordProgress = isVictory
    ? { ...experiencedLordProgress, skillPoints: experiencedLordProgress.skillPoints + rewards.skillPointReward }
    : experiencedLordProgress;
  const isHardBattleVictory = isVictory && run.selectedPath?.id === 'risky';
  const hardBattleVictories = Math.max(0, Number(run.hardBattleVictories) || 0) + (isHardBattleVictory ? 1 : 0);
  const unlockedUnitIds = getUnlockedUnitIds(run);
  const lastUnlockedUnitId = isHardBattleVictory
    ? selectUnitUnlock(run, hardBattleVictories, unlockedUnitIds)
    : null;
  const levelledArmy = lordProgress.level > (run.lordProgress?.level ?? 1)
    ? applyHealthGrowth(run, lordProgress, experiencedArmy) : experiencedArmy;
  let recoveredArmy = levelledArmy.map((member) => {
    const before = run.army.find((previous) => previous.instanceId === member.instanceId);
    const wasLostThisBattle = before?.hp !== 0 && member.hp === 0;
    const unit = getUnit(member.unitId);
    const maxHp = maxHpByInstance instanceof Map ? maxHpByInstance.get(member.instanceId) : maxHpByInstance[member.instanceId];
    if (wasLostThisBattle && hasNecropolisFactionBonus(run) && unit?.faction === 'necropolis' && unit.raceType === 'undead' && Number.isFinite(maxHp)) {
      return { ...member, hp: Math.ceil(maxHp / 2) };
    }
    return member;
  });
  // A remaining life promises another attempt. If this defeat exhausted the
  // whole company, the field infirmary returns ONE existing fallen fighter.
  // No recruitment, gold, ingredients, EXP or additional life is awarded.
  let exhaustionRecovery = null;
  if (isDefeat && lives > 0 && recoveredArmy.length > 0 && recoveredArmy.every((member) => member.hp === 0)) {
    const recoverable = recoveredArmy
      .filter((member) => Number.isFinite(maxHpByInstance instanceof Map ? maxHpByInstance.get(member.instanceId) : maxHpByInstance[member.instanceId]))
      .sort((left, right) => getUnit(left.unitId).combat.leadershipCost - getUnit(right.unitId).combat.leadershipCost || left.instanceId.localeCompare(right.instanceId))[0];
    if (recoverable) {
      const maxHp = maxHpByInstance instanceof Map ? maxHpByInstance.get(recoverable.instanceId) : maxHpByInstance[recoverable.instanceId];
      const hp = Math.max(1, Math.ceil(maxHp / 2));
      recoveredArmy = recoveredArmy.map((member) => member.instanceId === recoverable.instanceId ? { ...member, hp, position: null } : member);
      exhaustionRecovery = { instanceId: recoverable.instanceId, hp };
    }
  }
  return {
    ...run,
    lives,
    difficulty: nextDifficulty,
    domain: collectDomainIncome(run.domain, rewards),
    gold: run.gold + rewards.goldReward,
    economicLimit: run.economicLimit + rewards.economicLimitReward,
    mines: run.mines + rewards.mineReward,
    necromancyIngredients: Math.max(0, Number(necromancyIngredients) || 0) + rewards.ingredientReward,
    unlockedUnitIds: lastUnlockedUnitId ? [...unlockedUnitIds, lastUnlockedUnitId] : unlockedUnitIds,
    hardBattleVictories,
    lastUnlockedUnitId,
    army: recoveredArmy,
    exhaustionRecovery,
    lordProgress,
    phase: lives > 0 ? 'hub' : 'game_over',
    selectedPath: null
  };
}

export function createPaths(difficulty) {
  return [
    { id: 'safe', name: 'Тихий шлях', threat: difficulty },
    { id: 'rich', name: 'Золота дорога', threat: difficulty + 1 },
    { id: 'risky', name: 'Небезпечний перевал', threat: difficulty + 2 }
  ].map((path) => ({
    ...path,
    leadershipBudget: getEnemyLeadershipBudget(path.id, difficulty),
    reward: { type: 'tiles', amount: PATH_TILE_COUNTS[path.id] }
  }));
}
