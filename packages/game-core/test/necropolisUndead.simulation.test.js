import { describe, expect, it } from 'vitest';
import { necropolisUnits, simulateBattleLab } from '../src/index.js';

const LORD = {
  id: 'necropolis-line-test-lord',
  vitality: 10,
  battlePower: 10,
  crystalVolume: 1_000,
  crystalRegenSpeed: 0
};

const EXPECTED_LINES = {
  zombie: { units: 11, actions: 21 },
  skeleton: { units: 11, actions: 22 },
  vampire: { units: 11, actions: 27 },
  cultist: { units: 11, actions: 17 },
  plaguedoc: { units: 11, actions: 24 },
  garrison: { units: 11, actions: 13 },
  cursed: { units: 11, actions: 24 },
  gravedigger: { units: 11, actions: 11 }
};

// The Necropolis catalog includes both literal undead and their living
// necromantic support units; all of them belong to the requested faction line.
const NECROPOLIS_UNITS = necropolisUnits;

function battleForAction(unit, action) {
  return simulateBattleLab({
    seed: 73,
    maxRounds: 1,
    allies: {
      lord: LORD,
      crystal: { mana: 1_000, manaMax: 1_000, manaRegen: 0, necromancyIngredients: 100 },
      units: [
        {
          id: 'actor',
          unitId: unit.id,
          hp: 1,
          position: { row: 2, column: 2 },
          tactics: { actionPriority: [action.id] }
        },
        // A corpse makes every documented corpse-targeting summon valid. It
        // also ensures the test checks the primary cast instead of its
        // ingredient-only fallback.
        { id: 'corpse', unitId: 'necro_zombie_t1_leper', hp: 0, position: { row: 2, column: 1 }, overrides: { actions: [] } }
      ]
    },
    enemies: {
      lord: LORD,
      units: Array.from({ length: 4 }, (_, index) => ({
        id: `enemy-${index + 1}`,
        unitId: 'empire_infantry_t1',
        position: { row: Math.floor(index / 3), column: 1 + (index % 3) },
        overrides: { actions: [], hp: 100, maxHp: 100, threat: 100 - index * 10 }
      }))
    }
  });
}

function actionEvents(result, actionId) {
  return result.battle.events.filter((event) => event.attackerId === 'actor' && event.actionId === actionId);
}

describe('Necropolis undead — combat simulations', () => {
  it('contains the complete 88-unit catalog and all 159 active actions by line', () => {
    expect(NECROPOLIS_UNITS).toHaveLength(88);
    expect(NECROPOLIS_UNITS.flatMap((unit) => unit.combat.actions)).toHaveLength(159);

    for (const [line, expected] of Object.entries(EXPECTED_LINES)) {
      const units = NECROPOLIS_UNITS.filter((unit) => unit.line === line);
      expect(units, line).toHaveLength(expected.units);
      expect(units.flatMap((unit) => unit.combat.actions), line).toHaveLength(expected.actions);
    }
  });

  it('runs every documented active action once in a deterministic Battle Lab scenario', () => {
    for (const unit of NECROPOLIS_UNITS) {
      for (const action of unit.combat.actions) {
        const label = `${unit.id}/${action.id}`;
        const result = battleForAction(unit, action);
        const events = actionEvents(result, action.id);

        expect(events.length, label).toBeGreaterThan(0);
        expect(events.some((event) => event.type === action.effectKind), label).toBe(true);
        expect([...result.battle.allies, ...result.battle.enemies].every((entry) => Number.isFinite(entry.hp) && Number.isFinite(entry.maxHp)), label).toBe(true);
        expect(events.every((event) => [event.amount, event.hpBefore, event.hpAfter].filter((value) => value !== undefined).every(Number.isFinite)), label).toBe(true);
      }
    }
  });

  it('uses the primary corpse cast for every summon, consumes ingredients where specified, and is replayable', () => {
    for (const unit of NECROPOLIS_UNITS) {
      for (const action of unit.combat.actions) {
        const first = battleForAction(unit, action);
        const second = battleForAction(unit, action);
        const events = actionEvents(first, action.id);
        const label = `${unit.id}/${action.id}`;

        expect(actionEvents(second, action.id), `${label} replay`).toEqual(events);
        if (action.effectKind === 'summon') {
          expect(events[0], label).toMatchObject({ type: 'summon', usedIngredientAltCast: false, sourceInstanceId: 'actor' });
          expect(first.battle.allies.some((entry) => entry.id === events[0].summonId), label).toBe(true);
        }
        if (action.ingredientCost) {
          expect(first.battle.allyCrystal.necromancyIngredients, label).toBe(100 - action.ingredientCost);
        }
      }
    }
  });
});
