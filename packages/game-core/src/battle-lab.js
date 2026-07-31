import { getUnit } from './catalog.js';
import { getBattleLordStats, getLord } from './lords.js';
import { canPlaceUnit, createGrid, createUnitInstance, DEFAULT_BATTLE_MAX_ROUNDS, simulateBattle } from './index.js';

const DEFAULT_FORMATION = Object.freeze({ rows: 3, columns: 5 });

function copyPosition(position) {
  return position ? { row: position.row, column: position.column } : null;
}

function resolveLord(lord, sideName) {
  if (typeof lord === 'string') {
    const found = getLord(lord);
    if (found) return { ...found };
  }
  if (lord?.id && getLord(lord.id)) return { ...getLord(lord.id), ...lord };
  if (lord && typeof lord === 'object') return { ...lord };
  throw new Error(`Battle Lab: ${sideName} must specify a valid lord id or lord profile.`);
}

function defaultPosition(index, columns) {
  return { row: Math.floor(index / columns), column: index % columns };
}

function issue(path, message) {
  return { path, message };
}

/**
 * Validates a code-defined Battle Lab scenario before it reaches the combat
 * engine. It returns structured errors rather than silently dropping units.
 */
export function validateBattleScenario(scenario) {
  const issues = [];
  if (!scenario || typeof scenario !== 'object') return [issue('scenario', 'Scenario must be an object.')];

  for (const sideName of ['allies', 'enemies']) {
    const side = scenario[sideName];
    if (!side || typeof side !== 'object') {
      issues.push(issue(sideName, 'Side configuration is required.'));
      continue;
    }
    try {
      resolveLord(side.lord, sideName);
    } catch (error) {
      issues.push(issue(`${sideName}.lord`, error.message));
    }
    if (!Array.isArray(side.units) || side.units.length === 0) {
      issues.push(issue(`${sideName}.units`, 'At least one unit is required.'));
      continue;
    }

    const formation = { ...DEFAULT_FORMATION, ...(side.formation ?? {}) };
    const grid = createGrid(formation);
    const ids = new Set();
    side.units.forEach((entry, index) => {
      const path = `${sideName}.units[${index}]`;
      const definition = getUnit(entry?.unitId);
      if (!definition?.combat) {
        issues.push(issue(`${path}.unitId`, `Unknown or non-combat unit: ${entry?.unitId ?? '(missing)'}.`));
        return;
      }
      const id = entry.id ?? `${sideName}-${index + 1}`;
      if (ids.has(id)) issues.push(issue(`${path}.id`, `Duplicate instance id: ${id}.`));
      ids.add(id);
      const position = entry.position ?? defaultPosition(index, formation.columns);
      const placement = { id, gridFootprint: definition.gridFootprint };
      if (!canPlaceUnit(grid, placement, position)) {
        issues.push(issue(`${path}.position`, `Position (${position.row}, ${position.column}) is outside the formation or overlaps another unit.`));
      } else {
        grid.placements.push({ unit: placement, position });
      }
      if (entry.hp !== undefined && (!Number.isFinite(entry.hp) || entry.hp < 0)) {
        issues.push(issue(`${path}.hp`, 'HP override must be a non-negative finite number.'));
      }
    });
  }
  if (scenario.maxRounds !== undefined && (!Number.isInteger(scenario.maxRounds) || scenario.maxRounds < 1)) {
    issues.push(issue('maxRounds', 'maxRounds must be a positive integer.'));
  }
  return issues;
}

function createCrystal(lord, override = {}) {
  const manaMax = override.manaMax ?? override.mana ?? lord.crystalVolume ?? 0;
  return {
    mana: Math.min(override.mana ?? manaMax, manaMax),
    manaMax,
    manaRegen: override.manaRegen ?? (lord.crystalRegenSpeed ?? 0) / 5,
    ...(override.necromancyIngredients === undefined ? {} : { necromancyIngredients: override.necromancyIngredients })
  };
}

function createSide(sideName, side) {
  const lord = resolveLord(side.lord, sideName);
  const battleLord = getBattleLordStats(lord);
  const formation = { ...DEFAULT_FORMATION, ...(side.formation ?? {}) };
  const units = side.units.map((entry, index) => {
    const definition = getUnit(entry.unitId);
    const generated = createUnitInstance(definition, lord);
    const maxHp = entry.maxHp ?? generated.maxHp;
    const hp = Math.min(maxHp, entry.hp ?? maxHp);
    return {
      ...generated,
      ...(entry.overrides ?? {}),
      id: entry.id ?? `${sideName}-${index + 1}`,
      unitId: definition.id,
      name: definition.name,
      gridFootprint: definition.gridFootprint,
      lord: battleLord,
      maxHp,
      hp,
      position: copyPosition(entry.position ?? defaultPosition(index, formation.columns)),
      formationColumns: formation.columns,
      tactics: entry.tactics ?? entry.overrides?.tactics
    };
  });
  return { lord, battleLord, formation, units, crystal: createCrystal(battleLord, side.crystal) };
}

function totalHp(units) {
  return units.reduce((total, unit) => total + Math.max(0, unit.hp ?? 0), 0);
}

function statRows(values) {
  return Object.entries(values)
    .map(([id, value]) => ({ id, ...value }))
    .sort((left, right) => right.value - left.value || left.id.localeCompare(right.id));
}

function addStat(target, id, value) {
  target[id] ??= { value: 0, events: 0 };
  target[id].value += value;
  target[id].events += 1;
}

/**
 * Produces a stable, serializable balance report from an event log.  Keep the
 * complete `battle` object for replay debugging; use this report for tests,
 * CI snapshots, and tuning spreadsheets.
 */
export function analyzeBattle(battle) {
  const actorDamage = {};
  const actionDamage = {};
  const actorHealing = {};
  const actionUse = {};
  const procCounts = { critical: 0, evaded: 0, effectsApplied: 0, summons: 0, reflected: 0, counters: 0, controls: 0, deaths: 0 };
  const deaths = { ally: 0, enemy: 0 };
  const actorSide = new Map([
    ...(battle.allies ?? []).map((unit) => [unit.id, 'ally']),
    ...(battle.enemies ?? []).map((unit) => [unit.id, 'enemy'])
  ]);

  for (const event of battle.events ?? []) {
    if (event.actionId) addStat(actionUse, event.actionId, 1);
    const isDamage = event.type === 'damage' || event.type === 'attack' || event.type === 'reflect' || event.type === 'counter';
    const amount = event.damage ?? event.amount ?? 0;
    if (isDamage && Number.isFinite(amount) && amount > 0) {
      addStat(actorDamage, event.attackerId ?? 'environment', amount);
      addStat(actionDamage, event.actionId ?? event.type, amount);
    }
    if (event.type === 'heal' && Number.isFinite(event.amount) && event.amount > 0) addStat(actorHealing, event.attackerId ?? 'environment', event.amount);
    if (event.isCritical) procCounts.critical += 1;
    if (event.isEvaded) procCounts.evaded += 1;
    if (event.effect) procCounts.effectsApplied += 1;
    if (event.type === 'summon') procCounts.summons += 1;
    if (event.type === 'reflect') procCounts.reflected += 1;
    if (event.type === 'counter') procCounts.counters += 1;
    if (event.type === 'control_skip') procCounts.controls += 1;
    if (event.type === 'death') {
      procCounts.deaths += 1;
      const side = actorSide.get(event.unitId);
      if (side) deaths[side] += 1;
    }
  }

  const survivors = (units) => units.map((unit) => ({
    id: unit.id, unitId: unit.unitId, name: unit.name, hp: unit.hp, maxHp: unit.maxHp,
    hpPct: unit.maxHp ? unit.hp / unit.maxHp : 0, alive: unit.hp > 0, position: copyPosition(unit.position)
  }));
  const initialHp = totalHp(battle.initialAllies ?? []) + totalHp(battle.initialEnemies ?? []);
  const finalHp = totalHp(battle.allies ?? []) + totalHp(battle.enemies ?? []);

  return {
    winner: battle.winner,
    rounds: battle.round,
    eventCount: (battle.events ?? []).length,
    initialHp,
    finalHp,
    hpDelta: finalHp - initialHp,
    deaths,
    procs: procCounts,
    topDamage: statRows(actorDamage),
    damageByAction: statRows(actionDamage),
    topHealing: statRows(actorHealing),
    actionUse: statRows(actionUse),
    allies: survivors(battle.allies ?? []),
    enemies: survivors(battle.enemies ?? [])
  };
}

/** Runs a battle from catalog ids and side-specific lord profiles. */
export function simulateBattleLab(scenario) {
  const issues = validateBattleScenario(scenario);
  if (issues.length) {
    const error = new Error(`Battle Lab scenario is invalid:\n${issues.map((entry) => `- ${entry.path}: ${entry.message}`).join('\n')}`);
    error.issues = issues;
    throw error;
  }
  const ally = createSide('allies', scenario.allies);
  const enemy = createSide('enemies', scenario.enemies);
  const battle = simulateBattle({
    allies: ally.units,
    enemies: enemy.units,
    lord: ally.battleLord,
    allyCrystal: ally.crystal,
    enemyCrystal: enemy.crystal,
    necromancyIngredients: ally.crystal.necromancyIngredients ?? 0,
    seed: scenario.seed ?? 1,
    maxRounds: scenario.maxRounds ?? DEFAULT_BATTLE_MAX_ROUNDS,
    allyFormationColumns: ally.formation.columns,
    enemyFormationColumns: enemy.formation.columns
  });
  return {
    scenario: { ...scenario, allies: { ...scenario.allies, lord: ally.lord }, enemies: { ...scenario.enemies, lord: enemy.lord } },
    battle: { ...battle, initialAllies: ally.units, initialEnemies: enemy.units },
    analysis: analyzeBattle({ ...battle, initialAllies: ally.units, initialEnemies: enemy.units })
  };
}

/** Runs consecutive deterministic seeds and returns balance-level aggregates. */
export function simulateBattleLabSeries(scenario, { battles = 100, seed = scenario?.seed ?? 1 } = {}) {
  if (!Number.isInteger(battles) || battles < 1) throw new Error('Battle Lab: battles must be a positive integer.');
  const results = Array.from({ length: battles }, (_, index) => simulateBattleLab({ ...scenario, seed: seed + index }));
  const wins = results.filter((result) => result.analysis.winner === 'ally').length;
  const losses = results.filter((result) => result.analysis.winner === 'enemy').length;
  const draws = battles - wins - losses;
  const average = (selector) => results.reduce((sum, result) => sum + selector(result.analysis), 0) / battles;
  return {
    battles, seed, wins, losses, draws, winRate: wins / battles,
    averageRounds: average((report) => report.rounds),
    averageCriticals: average((report) => report.procs.critical),
    averageEvades: average((report) => report.procs.evaded),
    averageDeaths: average((report) => report.procs.deaths),
    results
  };
}

export function formatBattleReport(analysis) {
  const percent = (value) => `${(value * 100).toFixed(1)}%`;
  const topDamage = analysis.topDamage[0];
  return [
    `Winner: ${analysis.winner}; rounds: ${analysis.rounds}; events: ${analysis.eventCount}.`,
    `Deaths — allies: ${analysis.deaths.ally}, enemies: ${analysis.deaths.enemy}; crits: ${analysis.procs.critical}; evades: ${analysis.procs.evaded}.`,
    topDamage ? `Top damage: ${topDamage.id} (${topDamage.value.toFixed(2)}).` : 'No damage was dealt.',
    `Allied survivors: ${analysis.allies.filter((unit) => unit.alive).length}/${analysis.allies.length}; enemy survivors: ${analysis.enemies.filter((unit) => unit.alive).length}/${analysis.enemies.length}.`,
    analysis.allies.length ? `First allied HP: ${percent(analysis.allies[0].hpPct)}.` : ''
  ].filter(Boolean).join('\n');
}
