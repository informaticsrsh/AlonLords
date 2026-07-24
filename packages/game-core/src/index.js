import { applyActionEffect, applyBattleAuras, beginTurn, evaluateFormula, regenerateCrystal, selectAutomaticAction, spendActionResources, spendCrystalResources } from './actions.js';
import { getActionResolveMultiplier, getBattleLordStats, getLord, getLordSkillEffects, getUnitFinalizeModifiers } from './lords.js';

export { empireUnits, getEmpireUnit, getUnit, necropolisUnits, units, unitsByFaction } from './catalog.js';
export { addLordExperience, createLordProgress, empireLords, experienceToNextLordLevel, getActionResolveMultiplier, getBattleLordStats, getEmpireLord, getLord, getLordSkillEffects, getLordStarterUnitIds, getUnitFinalizeModifiers, lords, lordsByFaction, necropolisLords, LORD_ATTRIBUTE_UPGRADES, LORD_SKILL_POINTS_PER_LEVEL, normalizeLordProgress } from './lords.js';
export { choosePath, createDefaultTactics, createPaths, createRun, discardDeadUnit, evolveUnit, finishBattle, generateEnemyArmy, getEvolutionRequirements, getRecruitableUnits, getRunLord, getUnitExperienceCap, getUnitExperienceMultiplier, getUnitUnlockProgress, HARD_BATTLE_VICTORIES_PER_UNIT_UNLOCK, healUnit, recruitUnit, reviveUnit, spendLordAttributePoint, updateArmyMember } from './run.js';
export { applyActionEffect, applyBattleAuras, beginTurn, calculateDamage, evaluateFormula, expandAreaTargets, findGuardian, getAccessibleTargets, isActionUsable, regenerateCrystal, resolveAction, selectAutomaticAction, selectTargets, spendActionResources, spendCrystalResources } from './actions.js';

export function createUnitInstance(definition, lord) {
  if (!definition.combat) {
    throw new Error(`Unit ${definition.id} does not have combat data yet.`);
  }

  const modifiers = getUnitFinalizeModifiers(lord, definition);
  const maxHp = evaluateFormula(definition.combat.hpFormula, lord) * modifiers.hpFormulaMultiplier;
  return {
    id: definition.id,
    unitId: definition.id,
    name: definition.name,
    maxHp,
    hp: maxHp,
    actions: definition.combat.actions,
    passives: definition.combat.passives ?? [],
    positionModifiers: definition.positionModifiers ?? [],
    resistances: Object.fromEntries(Object.entries(definition.combat.resistances ?? {}).map(([type, value]) => [type, value + (modifiers.resistanceBonuses[type] ?? 0)])),
    role: definition.role,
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

export function createGrid({ rows, columns }) {
  return { rows, columns, placements: [] };
}

export function canPlaceUnit(grid, unit, position) {
  const footprint = unit.gridFootprint ?? { rows: 1, columns: 1 };
  const fitsInGrid = position.row >= 0
    && position.column >= 0
    && position.row + footprint.rows <= grid.rows
    && position.column + footprint.columns <= grid.columns;

  if (!fitsInGrid) return false;

  return !grid.placements.some((placement) => {
    const placedFootprint = placement.unit.gridFootprint ?? { rows: 1, columns: 1 };
    const overlapsByRows = position.row < placement.position.row + placedFootprint.rows
      && position.row + footprint.rows > placement.position.row;
    const overlapsByColumns = position.column < placement.position.column + placedFootprint.columns
      && position.column + footprint.columns > placement.position.column;
    return overlapsByRows && overlapsByColumns;
  });
}

export function placeUnit(grid, unit, position) {
  if (!canPlaceUnit(grid, unit, position)) return grid;
  return {
    ...grid,
    placements: [...grid.placements, { unit, position }]
  };
}

export function moveUnit(grid, unit, position) {
  const withoutUnit = {
    ...grid,
    placements: grid.placements.filter((placement) => placement.unit.id !== unit.id)
  };
  return canPlaceUnit(withoutUnit, unit, position) ? placeUnit(withoutUnit, unit, position) : grid;
}

function cloneUnit(unit) {
  return { ...unit, hp: unit.hp ?? unit.maxHp, effects: [...(unit.effects ?? [])], cooldowns: { ...(unit.cooldowns ?? {}) } };
}

function firstLiving(units) {
  return units.find((unit) => unit.hp > 0);
}

function findFreeBattlePosition(units) {
  const occupied = new Set(units.filter((unit) => unit.hp > 0 && unit.position).map((unit) => `${unit.position.row}:${unit.position.column}`));
  for (let row = 0; row < 3; row += 1) {
    for (let column = 0; column < 5; column += 1) {
      if (!occupied.has(`${row}:${column}`)) return { row, column };
    }
  }
  return null;
}

function createSummon(action, actor, lord, position, ordinal) {
  const hp = evaluateFormula(action.summon.hpFormula, lord);
  const attack = evaluateFormula(action.summon.attackFormula, lord);
  return {
    id: `summon:${actor.id}:${ordinal}`,
    unitId: `summon:${actor.unitId ?? actor.id}`,
    sourceInstanceId: actor.id,
    name: 'Покликаний скелет',
    faction: actor.faction,
    raceType: 'undead',
    role: 'melee',
    hp,
    maxHp: hp,
    attack,
    position,
    lord,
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

/**
 * Мінімальний детермінований автобій для вертикального зрізу.
 * Кожен живий юніт атакує першого живого суперника за порядком у складі.
 */
export function simulateBattle({ allies, enemies, lord = getLord('empire_lord_henrik'), seed = 1, maxRounds = 50, allyFormationColumns, enemyFormationColumns, enemyCrystal, necromancyIngredients = 0 }) {
  const rng = createRng(seed);
  const battleLord = getBattleLordStats(lord);
  const initialAllies = allies.map((unit) => ({ ...cloneUnit(unit), lord: unit.lord ?? battleLord, formationColumns: unit.formationColumns ?? allyFormationColumns }));
  const initialEnemies = enemies.map((unit) => ({ ...cloneUnit(unit), formationColumns: unit.formationColumns ?? enemyFormationColumns }));
  const alliedAuras = applyBattleAuras(initialAllies, initialEnemies);
  const enemyAuras = applyBattleAuras(alliedAuras.enemies, alliedAuras.units);
  const state = {
    allies: enemyAuras.enemies,
    enemies: enemyAuras.units,
    events: [],
    round: 0,
    winner: null,
    battleSpirit: 50,
    summonsBySource: new Map(),
    corpseMarkers: [],
    allyCrystal: { mana: battleLord.crystalVolume, manaMax: battleLord.crystalVolume, manaRegen: battleLord.crystalRegenSpeed, necromancyIngredients },
    enemyCrystal: {
      mana: enemyCrystal?.mana ?? enemyCrystal?.manaMax ?? 0,
      manaMax: enemyCrystal?.manaMax ?? 0,
      manaRegen: enemyCrystal?.manaRegen ?? 0
    }
  };

  for (const [side, units] of [['ally', state.allies], ['enemy', state.enemies]]) {
    for (const unit of units.filter((candidate) => candidate.passives?.some((passive) => passive.id === 'battlefield_grave'))) {
      const position = findFreeBattlePosition(units);
      if (position) state.corpseMarkers.push({ id: `grave:${unit.id}`, side, position });
    }
  }

  while (!state.winner && state.round < maxRounds) {
    state.round += 1;
    state.allyCrystal = regenerateCrystal(state.allyCrystal);
    state.enemyCrystal = regenerateCrystal(state.enemyCrystal);

    for (const [attackers, defenders, side] of [
      [state.allies, state.enemies, 'ally'],
      [state.enemies, state.allies, 'enemy']
    ]) {
      for (let attackerIndex = 0; attackerIndex < attackers.length; attackerIndex += 1) {
        let attacker = attackers[attackerIndex];
        if (attacker.hp <= 0 || state.winner) continue;
        attacker = beginTurn(attacker);
        attackers[attackerIndex] = attacker;
        if (attacker.hp <= 0) continue;
        if (attacker.effects.some((effect) => effect.kind === 'control')) {
          state.events.push({ type: 'control_skip', round: state.round, unitId: attacker.id, effectsAfter: attacker.effects.map((effect) => ({ ...effect })) });
          continue;
        }

        if (!firstLiving(defenders)) {
          state.winner = side;
          break;
        }

        const crystalKey = side === 'ally' ? 'allyCrystal' : 'enemyCrystal';
        const action = selectAutomaticAction(attacker, attackers, defenders, state[crystalKey]);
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
            const currentSummons = state.summonsBySource.get(attacker.id) ?? new Set();
            const maxActiveSummons = action.maxActiveSummons ?? 1;
            const ownCorpse = candidates.find((unit) => unit.hp <= 0 && !unit.corpseConsumed) ?? null;
            const markerIndex = state.corpseMarkers.findIndex((marker) => marker.side === side);
            const usesAltCast = !ownCorpse && markerIndex < 0;
            const altCost = usesAltCast ? (action.ingredientAltCast?.cost ?? Infinity) : 0;
            const position = findFreeBattlePosition(attackers);
            if (currentSummons.size < maxActiveSummons && position && (state[crystalKey].necromancyIngredients ?? 0) >= altCost) {
              const summon = createSummon(action, attacker, attacker.lord ?? {}, position, currentSummons.size + 1);
              attackers.push(summon);
              currentSummons.add(summon.id);
              state.summonsBySource.set(attacker.id, currentSummons);
              if (ownCorpse) ownCorpse.corpseConsumed = true;
              else if (markerIndex >= 0) state.corpseMarkers.splice(markerIndex, 1);
              attackers[attackerIndex] = spendActionResources(attacker, action);
              state[crystalKey] = spendCrystalResources(state[crystalKey], action);
              if (usesAltCast) state[crystalKey].necromancyIngredients -= altCost;
              state.events.push({ type: 'summon', round: state.round, attackerId: attacker.id, actionId: action.id, summonId: summon.id, sourceInstanceId: attacker.id, position: summon.position, side, summon: { ...summon }, usedIngredientAltCast: usesAltCast });
            }
            continue;
          }
          const resolution = applyActionEffect(action, attacker.lord ?? {}, candidates, rng, attacker, action.targetRule.side === 'enemy' ? defenders : attackers, attackers);
          attackers[attackerIndex] = spendActionResources(attacker, action);
          state[crystalKey] = spendCrystalResources(state[crystalKey], action);
          for (const change of resolution.changes) {
            state.events.push({
              type: action.effectKind,
              round: state.round,
              attackerId: attacker.id,
              targetId: change.targetId,
              amount: change.value,
              hpBefore: change.hpBefore,
              hpAfter: change.hpAfter,
              isCritical: change.critical,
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
            if (change.hpAfter === 0) {
              const fallen = resolution.targets.find((unit) => unit.id === change.targetId);
              if (fallen?.sourceInstanceId) removeSummonFromRegistry(state.summonsBySource, fallen.id);
              const corpseMarker = fallen?.position ? { id: `corpse:${fallen.id}:${state.round}`, side: action.targetRule.side === 'ally' ? side : side === 'ally' ? 'enemy' : 'ally', position: { ...fallen.position } } : null;
              if (corpseMarker) state.corpseMarkers.push(corpseMarker);
              state.events.push({ type: 'death', round: state.round, unitId: change.targetId, corpseMarker });
              if (side === 'ally') {
                const faithGain = 10 * (lord.id === 'empire_lord_henrik' ? getLordSkillEffects(lord).faithGainMultiplier : 1);
                state.battleSpirit = Math.min(100, state.battleSpirit + faithGain);
              } else {
                const faithLoss = 10 * (lord.id === 'empire_lord_henrik' ? getLordSkillEffects(lord).faithLossMultiplier : 1);
                state.battleSpirit = Math.max(0, state.battleSpirit - faithLoss);
              }
              state.events.push({ type: 'faith', round: state.round, value: state.battleSpirit });
            }
          }
        } else if (Number.isFinite(attacker.attack)) {
          // Catalog-backed units always fight through their documented actions.
          // A numeric `attack` is retained only for lightweight custom units
          // used by simulations and tests; otherwise this fallback produced
          // NaN and let a unit bypass unavailable/range-limited actions.
          const target = firstLiving(defenders);
          const isCritical = rng() < (attacker.critChance ?? 0);
          const damage = attacker.attack * (isCritical ? 2 : 1);
          const hpBefore = target.hp;
          target.hp = Math.max(0, target.hp - damage);
          state.events.push({
            type: 'attack', round: state.round, attackerId: attacker.id, targetId: target.id, damage, hpBefore, hpAfter: target.hp, isCritical, actionId: 'basic_attack', damageType: 'physical', effectsAfter: (target.effects ?? []).map((effect) => ({ ...effect }))
          });
          if (target.hp === 0) {
            if (target.sourceInstanceId) removeSummonFromRegistry(state.summonsBySource, target.id);
            const corpseMarker = target.position
              ? { id: `corpse:${target.id}:${state.round}`, side: side === 'ally' ? 'enemy' : 'ally', position: { ...target.position } }
              : null;
            if (corpseMarker) state.corpseMarkers.push(corpseMarker);
            state.events.push({ type: 'death', round: state.round, unitId: target.id, corpseMarker });
            if (side === 'ally') {
              const faithGain = 10 * (lord.id === 'empire_lord_henrik' ? getLordSkillEffects(lord).faithGainMultiplier : 1);
              state.battleSpirit = Math.min(100, state.battleSpirit + faithGain);
            } else {
              const faithLoss = 10 * (lord.id === 'empire_lord_henrik' ? getLordSkillEffects(lord).faithLossMultiplier : 1);
              state.battleSpirit = Math.max(0, state.battleSpirit - faithLoss);
            }
            state.events.push({ type: 'faith', round: state.round, value: state.battleSpirit });
          }
        }

        if (!firstLiving(defenders)) {
          state.winner = side;
          break;
        }
      }
    }
  }

  // Summons are battle-scoped. Their origin remains in the event log and on
  // the unit instance, while the per-source registry cannot leak to a run.
  state.summonsBySource.clear();
  return {
    ...state,
    winner: state.winner ?? 'draw'
  };
}

/** Підсумовує серію відтворюваних боїв для швидкої перевірки балансу. */
export function simulateBattleSeries({ allies, enemies, seed = 1, battles = 100, maxRounds = 50 }) {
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
