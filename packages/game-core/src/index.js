import { advanceBattleCooldowns, applyActionEffect, applyBattleAuras, beginTurn, evaluateFormula, regenerateCrystal, selectAutomaticAction, spendActionResources, spendCrystalResources, unitMaxHp } from './actions.js';
import { getActionResolveMultiplier, getBattleLordStats, getLord, getLordSkillEffects, getUnitFinalizeModifiers } from './lords.js';
import { createPresentation } from './presentation.js';
import { addGraves } from './summons.js';

export { empireUnits, getEmpireUnit, getUnit, necropolisUnits, units, unitsByFaction, validateCombatCatalog } from './catalog.js';
export { applyFormationHealth, campHealth, formationHealthBonuses } from './actions.js';
export { getRecoveryCost } from './run.js';
export { BALANCE_REFERENCE_LORD, analyzeUnitValues, getEmpireLeadershipBands, getNecropolisBalanceCriteria, getRecruitmentCost, getUnitBalanceRecommendations, getUnitValueBreakdown, validateNecropolisBalance } from './balance.js';
export { addLordExperience, createLordProgress, empireLords, experienceToNextLordLevel, getActionResolveMultiplier, getBattleLordStats, getEmpireLord, getLord, getLordSkillEffects, getLordStarterUnitIds, getUnitFinalizeModifiers, lords, lordsByFaction, necropolisLords, LORD_ATTRIBUTE_UPGRADES, LORD_SKILL_POINTS_PER_LEVEL, normalizeLordProgress } from './lords.js';
export * from './domain.js';
export { choosePath, createDefaultTactics, tacticsForRank, createPaths, createRun, DEFAULT_ENEMY_FACTION_IDS, discardDeadUnit, evolveUnit, finishBattle, generateEnemyArmy, getBattleRewards, getRouteScouts, getEnemyPoolUnits, getEvolutionRequirements, getRecruitableUnits, getRunLord, getTacticsFormation, getUnitExperienceCap, getUnitExperienceMultiplier, getUnitUnlockProgress, HARD_BATTLE_VICTORIES_PER_UNIT_UNLOCK, healUnit, PATH_TILE_COUNTS, recruitUnit, reviveUnit, spendLordAttributePoint, updateArmyMember } from './run.js';
export { advanceBattleCooldowns, applyActionEffect, applyBattleAuras, beginTurn, calculateDamage, evaluateFormula, expandAreaTargets, findGuardian, getAccessibleTargets, getActionUsesPerBattle, HEAL_USES_PER_BATTLE_BY_TIER, isActionUsable, regenerateCrystal, resolveAction, selectAutomaticAction, selectTargets, spendActionResources, spendCrystalResources } from './actions.js';
export { analyzeBattle, formatBattleReport, simulateBattleLab, simulateBattleLabSeries, validateBattleScenario } from './battle-lab.js';

export function createUnitInstance(definition, lord) {
  if (!definition.combat) {
    throw new Error(`Unit ${definition.id} does not have combat data yet.`);
  }

  const modifiers = getUnitFinalizeModifiers(lord, definition);
  const maxHp = unitMaxHp(definition, lord, modifiers);
  return {
    id: definition.id,
    unitId: definition.id,
    line: definition.line,
    gridFootprint: definition.gridFootprint,
    name: definition.name,
    maxHp,
    hp: maxHp,
    // Lower values mean a shorter delay between actions.  The battle loop
    // uses this as initiative, so it must travel with the runtime instance.
    attackSpeed: definition.combat.attackSpeed,
    actions: definition.combat.actions,
    passives: definition.combat.passives ?? [],
    positionModifiers: definition.positionModifiers ?? [],
    resistances: Object.fromEntries(Object.entries(definition.combat.resistances ?? {}).map(([type, value]) => [type, value + (modifiers.resistanceBonuses[type] ?? 0)])),
    role: definition.role,
    tier: definition.tier,
    faction: definition.faction,
    // Tier-one definitions predate per-unit experience rewards.  Use the same
    // progression curve as the authored tiers (20 EXP per leadership point)
    // so the opening battles can advance both the army and its lord.
    experienceRewardOnKill: definition.combat.expRewardOnKill ?? definition.combat.leadershipCost * 20,
    raceType: definition.raceType,
    actionDamageMultiplier: modifiers.actionDamageMultiplier,
    effects: [],
    cooldowns: {}
  };
}

/**
 * Створює відтворюваний генератор випадкових чисел.
 * Однаковий seed завжди повертає однакову послідовність значень.
 */
export function createRng(seed) {
  let state = Number(seed) >>> 0;

  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export { canPlaceUnit, createGrid, moveUnit, placeUnit } from './grid.js';

function cloneUnit(unit) {
  return {
    ...unit,
    hp: unit.hp ?? unit.maxHp,
    // Scheduling belongs to one battle only; campaign state may safely reuse
    // the returned unit object without carrying its previous initiative.
    nextActionAt: 0,
    effects: [...(unit.effects ?? [])],
    cooldowns: { ...(unit.cooldowns ?? {}) },
    battleCooldowns: { ...(unit.battleCooldowns ?? {}) }
  };
}

export const BATTLE_ROUND_DURATION_SECONDS = 4;
export const BATTLE_TIME_LIMIT_SECONDS = 500;
export const DEFAULT_BATTLE_MAX_ROUNDS = Math.ceil(BATTLE_TIME_LIMIT_SECONDS / BATTLE_ROUND_DURATION_SECONDS);

const DEFAULT_ACTION_SPEED = BATTLE_ROUND_DURATION_SECONDS;
const MANA_TICKS_PER_SECOND = 4;

function actionSpeed(unit, battleSpirit = 50) {
  const speed = Number(unit.attackSpeed);
  const baseInterval = Number.isFinite(speed) && speed > 0 ? speed : DEFAULT_ACTION_SPEED;
  if (unit.faction !== 'empire' || unit.lord?.id !== 'empire_lord_henrik') return baseInterval;

  const skill = getLordSkillEffects(unit.lord);
  const speedModifier = battleSpirit > 80
    ? skill.highFaithSpeedMultiplier
    : battleSpirit < 20
      ? skill.lowFaithSpeedMultiplier
      : 1;
  // Faith is a separate combat modifier. It never changes the catalog's
  // attackSpeed; it only shortens or lengthens the next action interval.
  return baseInterval / speedModifier;
}

function createTurnOrder(state, roundEnd) {
  const entries = [
    ...state.allies.map((unit, attackerIndex) => ({ attackers: state.allies, defenders: state.enemies, side: 'ally', attackerIndex, unit })),
    ...state.enemies.map((unit, attackerIndex) => ({ attackers: state.enemies, defenders: state.allies, side: 'enemy', attackerIndex, unit }))
  ].filter(({ unit }) => unit.hp > 0 && unit.nextActionAt < roundEnd);

  // attackSpeed is the interval between actions. The next scheduled action
  // decides the order, then speed and formation keep simultaneous actions
  // deterministic.
  return entries.sort((left, right) => left.unit.nextActionAt - right.unit.nextActionAt
    || actionSpeed(left.unit, state.battleSpirit) - actionSpeed(right.unit, state.battleSpirit)
    || (left.side === right.side ? left.attackerIndex - right.attackerIndex : left.side === 'ally' ? -1 : 1));
}

function advanceCrystalTicks(state, targetTime) {
  const targetTick = Math.floor((targetTime + Number.EPSILON) * MANA_TICKS_PER_SECOND);
  const ticks = targetTick - state.manaTick;
  if (ticks <= 0) return;
  state.allyCrystal = regenerateCrystal(state.allyCrystal, ticks);
  state.enemyCrystal = regenerateCrystal(state.enemyCrystal, ticks);
  state.manaTick = targetTick;
}

function firstLiving(units) {
  return units.find((unit) => unit.hp > 0);
}

function checkBattleEnd(state, actingSide) {
  const hasArmy = units => units.some(unit => unit.hp > 0 && !unit.sourceInstanceId);
  const alliesAlive = hasArmy(state.allies);
  const enemiesAlive = hasArmy(state.enemies);
  if (alliesAlive && enemiesAlive) return;
  state.winner = alliesAlive ? 'ally' : enemiesAlive ? 'enemy' : actingSide ?? 'draw';
  // Vanishing summons have no death, faith, grave, or kill reward.
  for (const army of [state.allies, state.enemies]) {
    if (hasArmy(army)) continue;
    for (const unit of army) {
      if (unit.hp <= 0 || !unit.sourceInstanceId) continue;
      unit.hp = 0;
      unit.despawned = true;
    }
  }
}

function createSummon(action, actor, lord, position, ordinal) {
  const hp = evaluateFormula(action.summon.hpFormula, lord);
  const attack = evaluateFormula(action.summon.attackFormula, lord);
  return {
    id: `summon:${actor.id}:${ordinal}`,
    unitId: `summon:${actor.unitId ?? actor.id}`,
    sourceInstanceId: actor.id,
    formationRows: actor.formationRows,
    formationColumns: actor.formationColumns,
    name: 'Покликаний скелет',
    faction: actor.faction,
    raceType: 'undead',
    role: 'melee',
    hp,
    maxHp: hp,
    attack,
    position,
    lord,
    attackSpeed: DEFAULT_ACTION_SPEED,
    nextActionAt: 0,
    effects: [],
    cooldowns: {},
    actions: [{
      id: 'summon_strike', name: 'Удар покликаного', type: 'physical', effectKind: 'damage', rangeType: 'melee',
      formula: { base: attack, lordStat: 'battlePower', multiplier: 0 }, targetRule: { side: 'enemy', selection: 'nearest', count: 1 }, cooldown: null, manaCost: null
    }]
  };
}

function removeSummonFromRegistry(registry, summonId) {
  for (const [sourceId, summonIds] of registry) {
    summonIds.delete(summonId);
    if (summonIds.size === 0) registry.delete(sourceId);
  }
}

function synchronizeBattleSpirit(state) {
  for (const unit of state.allies) unit.battleSpirit = state.battleSpirit;
}

function triggerLastRites(allies, fallen, events, round) {
  for (const unit of allies) {
    if (unit.hp <= 0) continue;
    const passive = unit.passives?.find((candidate) => candidate.id === 'last_rites' && candidate.lastRites);
    if (!passive) continue;
    const lastRites = passive.lastRites;
    unit.effects = [
      ...(unit.effects ?? []).filter((effect) => effect.id !== 'last_rites'),
      {
        id: 'last_rites',
        kind: 'buff',
        duration: lastRites.duration,
        resistanceBonus: lastRites.resistanceBonus,
        resistanceTypes: lastRites.resistanceTypes
      }
    ];
    const healing = lastRites.healFormula ? evaluateFormula(lastRites.healFormula, unit.lord ?? {}) : 0;
    const hpBefore = unit.hp;
    unit.hp = Math.min(unit.maxHp, unit.hp + healing);
    events.push({
      type: 'lastRites', round, sourceId: unit.id, fallenId: fallen.id,
      amount: unit.hp - hpBefore, effect: { id: 'last_rites', duration: lastRites.duration, resistanceBonus: lastRites.resistanceBonus }
    });
  }
}

function aliveUnitKeys(state) {
  return new Set([
    ...state.allies.filter((unit) => unit.hp > 0).map((unit) => `ally:${unit.id}`),
    ...state.enemies.filter((unit) => unit.hp > 0).map((unit) => `enemy:${unit.id}`)
  ]);
}

function recordUnitDeath(state, fallen, fallenSide) {
  if (fallen.sourceInstanceId) removeSummonFromRegistry(state.summonsBySource, fallen.id);
  const corpseMarker = fallen.position
    ? { id: `corpse:${fallen.id}:${state.round}`, fallenId: fallen.id, side: fallenSide, position: { ...fallen.position } }
    : null;
  if (corpseMarker) state.corpseMarkers.push(corpseMarker);
  state.events.push({ type: 'death', round: state.round, unitId: fallen.id, corpseMarker });
  triggerLastRites(fallenSide === 'ally' ? state.allies : state.enemies, fallen, state.events, state.round);
  const faithChange = 10 * (state.lord.id === 'empire_lord_henrik'
    ? (fallenSide === 'enemy' ? getLordSkillEffects(state.lord).faithGainMultiplier : getLordSkillEffects(state.lord).faithLossMultiplier)
    : 1);
  state.battleSpirit = fallenSide === 'enemy'
    ? Math.min(100, state.battleSpirit + faithChange)
    : Math.max(0, state.battleSpirit - faithChange);
  synchronizeBattleSpirit(state);
  state.events.push({ type: 'faith', round: state.round, value: state.battleSpirit });
}

function recordNewDeaths(state, aliveBefore) {
  for (const [side, units] of [['ally', state.allies], ['enemy', state.enemies]]) {
    for (const unit of units) if (aliveBefore.has(`${side}:${unit.id}`) && unit.hp <= 0) recordUnitDeath(state, unit, side);
  }
}

/** Deterministic battle. Formation bounds also constrain graves and summons. */
export function simulateBattle({ allies, enemies, lord = getLord('empire_lord_henrik'), seed = 1, maxRounds = DEFAULT_BATTLE_MAX_ROUNDS, allyFormationColumns, enemyFormationColumns, allyFormationRows, enemyFormationRows, allyCrystal, enemyCrystal, necromancyIngredients = 0, capturePresentation = false }) {
  const rng = createRng(seed);
  const battleLord = getBattleLordStats(lord);
  const initialAllies = allies.map(unit => ({
    ...advanceBattleCooldowns(cloneUnit(unit)), lord: unit.lord ?? battleLord,
    formationColumns: unit.formationColumns ?? allyFormationColumns,
    formationRows: unit.formationRows ?? allyFormationRows
  }));
  const initialEnemies = enemies.map(unit => ({
    ...advanceBattleCooldowns(cloneUnit(unit)),
    formationColumns: unit.formationColumns ?? enemyFormationColumns,
    formationRows: unit.formationRows ?? enemyFormationRows
  }));
  const alliedAuras = applyBattleAuras(initialAllies, initialEnemies);
  const enemyAuras = applyBattleAuras(alliedAuras.enemies, alliedAuras.units);
  const state = {
    allies: enemyAuras.enemies,
    enemies: enemyAuras.units,
    events: [],
    round: 0,
    time: 0,
    manaTick: 0,
    lord,
    winner: null,
    battleSpirit: 50,
    summonsBySource: new Map(),
    corpseMarkers: [],
    allyCrystal: {
      mana: allyCrystal?.mana ?? allyCrystal?.manaMax ?? battleLord.crystalVolume,
      manaMax: allyCrystal?.manaMax ?? battleLord.crystalVolume,
      manaRegen: allyCrystal?.manaRegen ?? battleLord.crystalRegenSpeed / 5,
      necromancyIngredients: allyCrystal?.necromancyIngredients ?? necromancyIngredients
    },
    enemyCrystal: {
      mana: enemyCrystal?.mana ?? enemyCrystal?.manaMax ?? 0,
      manaMax: enemyCrystal?.manaMax ?? 0,
      manaRegen: enemyCrystal?.manaRegen ?? 0,
      necromancyIngredients: enemyCrystal?.necromancyIngredients ?? 0
    }
  };
  synchronizeBattleSpirit(state);

  for (const [side, units] of [['ally', state.allies], ['enemy', state.enemies]]) {
    for (const unit of units) {
      const grave = unit.passives?.find(passive => passive.id === 'battlefield_grave');
      if (grave) addGraves(state, side, units, unit, grave.graveCount ?? 1);
    }
  }

  checkBattleEnd(state);
  const presentation = capturePresentation ? createPresentation(state) : null;
  while (!state.winner && state.round < maxRounds) {
    state.round += 1;
    const roundEnd = state.time + DEFAULT_ACTION_SPEED;

    let turn;
    while (!state.winner && (turn = createTurnOrder(state, roundEnd)[0])) {
      const { attackers, defenders, side, attackerIndex } = turn;
      try {
        let attacker = attackers[attackerIndex];
        state.time = attacker.nextActionAt;
        advanceCrystalTicks(state, state.time);
        const aliveBeforeTurn = aliveUnitKeys(state);
        attacker = beginTurn(attacker);
        attacker.nextActionAt = state.time + actionSpeed(attacker, state.battleSpirit);
        attackers[attackerIndex] = attacker;
        if (attacker.hp <= 0) {
          recordNewDeaths(state, aliveBeforeTurn);
          continue;
        }
        const replenish = attacker.passives?.find(passive => passive.id === 'grave_replenish');
        if (replenish) {
          attacker.graveTurns = (attacker.graveTurns ?? 0) + 1;
          if (attacker.graveTurns % replenish.cooldown === 0) addGraves(state, side, attackers, attacker, 1);
        }
        if (attacker.effects.some((effect) => effect.kind === 'control')) {
          state.events.push({ type: 'control_skip', round: state.round, unitId: attacker.id, effectsAfter: attacker.effects.map((effect) => ({ ...effect })) });
          continue;
        }

        const crystalKey = side === 'ally' ? 'allyCrystal' : 'enemyCrystal';
        const action = selectAutomaticAction(attacker, attackers, defenders, state[crystalKey], {
          side, corpseMarkers: state.corpseMarkers, summonsBySource: state.summonsBySource
        });
        if (action) {
          const candidates = action.targetRule.side === 'ally' ? attackers : defenders;
          if (action.effectKind === 'lordResourceRestore') {
            const baseRestore = Number(String(action.effect ?? '').match(/([0-9.]+)\s*crystalVolume/i)?.[1] ?? 0);
            const restore = baseRestore * getActionResolveMultiplier(attacker.lord, attacker, action);
            attackers[attackerIndex] = spendActionResources(attacker, action);
            state[crystalKey] = spendCrystalResources(state[crystalKey], action);
            state[crystalKey].mana = Math.min(state[crystalKey].manaMax, state[crystalKey].mana + restore);
            state.events.push({ type: 'lordResourceRestore', round: state.round, attackerId: attacker.id, actionId: action.id, amount: restore, resource: 'crystal', effectsAfter: (attackers[attackerIndex].effects ?? []).map((effect) => ({ ...effect })) });
            continue;
          }
          if (action.effectKind === 'summon') {
            const { placements, altCost } = action.summonPlan;
            const currentSummons = state.summonsBySource.get(attacker.id) ?? new Set();
            // Count all previous casts, including fallen summons. The active
            // count may shrink and must never be used as a replay identifier.
            let ordinal = attackers.filter(unit => unit.sourceInstanceId === attacker.id).length;
            for (const { unit, marker, position } of placements) {
              const summon = createSummon(action, attacker, attacker.lord ?? {}, position, ++ordinal);
              summon.nextActionAt = roundEnd;
              attackers.push(summon);
              currentSummons.add(summon.id);
              if (unit) unit.corpseConsumed = true;
              if (marker) state.corpseMarkers = state.corpseMarkers.filter(item => item !== marker);
              state.events.push({
                type: 'summon', round: state.round, attackerId: attacker.id, actionId: action.id,
                summonId: summon.id, sourceInstanceId: attacker.id, position, side,
                summon: { ...summon }, usedIngredientAltCast: altCost > 0
              });
            }
            state.summonsBySource.set(attacker.id, currentSummons);
            attackers[attackerIndex] = spendActionResources(attacker, action);
            state[crystalKey] = spendCrystalResources(state[crystalKey], action);
            state[crystalKey].necromancyIngredients -= altCost;
            continue;
          }
          const aliveBeforeAction = aliveUnitKeys(state);
          const resolution = applyActionEffect(action, attacker.lord ?? {}, candidates, rng, attacker, action.targetRule.side === 'enemy' ? defenders : attackers, attackers);
          attackers[attackerIndex] = spendActionResources(attacker, action);
          state[crystalKey] = spendCrystalResources(state[crystalKey], action);
          if (action.id === 'battle_spirit_buff') {
            state.battleSpirit = Math.min(100, state.battleSpirit + resolution.amount);
            synchronizeBattleSpirit(state);
            state.events.push({ type: 'battleSpirit', round: state.round, attackerId: attacker.id, actionId: action.id, amount: resolution.amount, value: state.battleSpirit });
          }
          for (const change of resolution.changes) {
            if (change.revived && change.hpAfter > 0) {
              const revived = resolution.targets.find(unit => unit.id === change.targetId);
              revived.nextActionAt = Math.max(state.time, revived.nextActionAt);
              state.corpseMarkers = state.corpseMarkers.filter(marker => marker.fallenId !== revived.id || marker.side !== side);
              if (revived.sourceInstanceId) {
                const active = state.summonsBySource.get(revived.sourceInstanceId) ?? new Set();
                active.add(revived.id);
                state.summonsBySource.set(revived.sourceInstanceId, active);
              }
            }
            state.events.push({
              type: action.effectKind,
              round: state.round,
              attackerId: attacker.id,
              targetId: change.targetId,
              // Healing is capped at the target's maximum HP.  Battle events
              // must report the effective restoration rather than the spell's
              // raw formula value so playback and the log agree with HP.
              amount: action.effectKind === 'heal'
                ? Math.max(0, change.hpAfter - change.hpBefore)
                : change.value,
              hpBefore: change.hpBefore,
              hpAfter: change.hpAfter,
              ...(presentation && change.redirectedDamage > 0 ? { guardianId: change.guardianId, redirectedDamage: change.redirectedDamage } : {}),
              isCritical: change.critical,
              isEvaded: change.evaded ?? false,
              ...(change.immune && { isImmune: true }),
              actionId: action.id,
              damageType: action.type ?? 'physical',
              effect: change.effect ? { ...change.effect } : null,
              effectsAfter: (resolution.targets.find((unit) => unit.id === change.targetId)?.effects ?? []).map((effect) => ({ ...effect })),
              attackerEffectsAfter: (attackers[attackerIndex].effects ?? []).map((effect) => ({ ...effect })),
              positionAfter: resolution.targets.find((unit) => unit.id === change.targetId)?.position
                ? { ...resolution.targets.find((unit) => unit.id === change.targetId).position }
                : null
            });
            if (change.reflectedDamage) {
              state.events.push({ type: 'reflect', round: state.round, attackerId: change.targetId, targetId: attacker.id, amount: change.reflectedDamage, damageType: 'arcane' });
            }
            if (change.counterDamage) {
              state.events.push({ type: 'counter', round: state.round, attackerId: change.targetId, targetId: attacker.id, amount: change.counterDamage, damageType: 'physical' });
            }
          }
          recordNewDeaths(state, aliveBeforeAction);
        } else if (!attacker.actions?.length && Number.isFinite(attacker.attack)) {
          // Catalog-backed units always fight through their documented actions.
          // A numeric `attack` is retained only for lightweight custom units
          // used by simulations and tests; otherwise this fallback produced
          // NaN and let a unit bypass unavailable/range-limited actions.
          const aliveBeforeAttack = aliveUnitKeys(state);
          const target = firstLiving(defenders);
          const isCritical = rng() < (attacker.critChance ?? 0);
          const damage = attacker.attack * (isCritical ? 2 : 1);
          const hpBefore = target.hp;
          target.hp = Math.max(0, target.hp - damage);
          state.events.push({
            type: 'attack', round: state.round, attackerId: attacker.id, targetId: target.id, damage, hpBefore, hpAfter: target.hp, isCritical, actionId: 'basic_attack', damageType: 'physical', effectsAfter: (target.effects ?? []).map((effect) => ({ ...effect }))
          });
          recordNewDeaths(state, aliveBeforeAttack);
        }

      } finally {
        checkBattleEnd(state, side);
        presentation?.capture(attackers[attackerIndex].id);
      }
    }
    advanceCrystalTicks(state, roundEnd);
    state.time = roundEnd;
  }

  // Summons are battle-scoped. Their origin remains in the event log and on
  // the unit instance, while the per-source registry cannot leak to a run.
  state.summonsBySource.clear();
  return {
    ...state,
    ...(presentation ? { presentation: presentation.frames } : {}),
    winner: state.winner ?? 'draw'
  };
}

/** Підсумовує серію відтворюваних боїв для швидкої перевірки балансу. */
export function simulateBattleSeries({ allies, enemies, seed = 1, battles = 100, maxRounds = DEFAULT_BATTLE_MAX_ROUNDS }) {
  const results = Array.from({ length: battles }, (_, index) => simulateBattle({ allies, enemies, seed: seed + index, maxRounds }));
  const wins = results.filter((result) => result.winner === 'ally').length;
  const losses = results.filter((result) => result.winner === 'enemy').length;
  const draws = results.length - wins - losses;
  return {
    battles,
    wins,
    losses,
    draws,
    winRate: battles ? wins / battles : 0,
    averageRounds: battles ? results.reduce((total, result) => total + result.round, 0) / battles : 0
  };
}
