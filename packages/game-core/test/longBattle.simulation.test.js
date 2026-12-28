import { describe, expect, it } from 'vitest';
import { createDefaultTactics, createUnitInstance, simulateBattle, units } from '../src/index.js';

// Long-lived neutral opponents keep the test focused on turn-to-turn combat
// state instead of balance: every catalog unit has 21 opportunities to act.
const LONG_BATTLE_LORD = {
  id: 'long-battle-contract-lord',
  vitality: 10,
  battlePower: 10,
  crystalVolume: 1_000,
  crystalRegenSpeed: 100
};

const LONG_BATTLE_HP = 1_000_000_000;
const LONG_BATTLE_ROUNDS = 21;

const harmlessEnemyAction = {
  id: 'long_battle_wait',
  type: 'physical',
  effectKind: 'damage',
  rangeType: 'ranged',
  formula: { base: 0, lordStat: 'battlePower', multiplier: 0 },
  targetRule: { side: 'enemy', selection: 'nearest', count: 1 },
  cooldown: null,
  manaCost: null
};

function longBattleFor(definition) {
  const actor = {
    ...createUnitInstance(definition, LONG_BATTLE_LORD),
    id: `long:actor:${definition.id}`,
    lord: LONG_BATTLE_LORD,
    hp: LONG_BATTLE_HP,
    maxHp: LONG_BATTLE_HP,
    position: { row: 0, column: 2 },
    tactics: createDefaultTactics(definition)
  };
  const opponent = {
    id: `long:opponent:${definition.id}`,
    hp: LONG_BATTLE_HP,
    maxHp: LONG_BATTLE_HP,
    position: { row: 0, column: 2 },
    raceType: 'undead',
    threat: 100,
    effects: [],
    actions: [harmlessEnemyAction]
  };
  const crystal = { mana: 1_000, manaMax: 1_000, manaRegen: 100, necromancyIngredients: 1_000 };

  return simulateBattle({
    allies: [actor],
    enemies: [opponent],
    lord: LONG_BATTLE_LORD,
    allyCrystal: crystal,
    enemyCrystal: crystal,
    necromancyIngredients: crystal.necromancyIngredients,
    seed: 20_260_727,
    maxRounds: LONG_BATTLE_ROUNDS,
    allyFormationColumns: 5,
    enemyFormationColumns: 5
  });
}

describe('long catalog battles', () => {
  it('runs every catalog unit through a deterministic 21-round battle', () => {
    expect(units).toHaveLength(165);

    for (const definition of units) {
      const battle = longBattleFor(definition);
      const replay = longBattleFor(definition);
      const label = definition.id;
      const actorId = `long:actor:${definition.id}`;

      // Both sides remain alive, so reaching this value proves that the
      // simulator processed 21 complete rounds rather than ending early.
      expect(battle.round, `${label} reaches the long-battle tick budget`).toBe(LONG_BATTLE_ROUNDS);
      expect(battle.winner, `${label} ends at the round cap`).toBe('draw');
      expect(battle.events.some((event) => event.attackerId === actorId), `${label} acts in the long battle`).toBe(true);
      expect(battle.allies.find((unit) => unit.id === actorId)?.hp, `${label} survives the long battle`).toBeGreaterThan(0);
      expect(battle.enemies[0].hp, `${label} keeps an opponent alive for every tick`).toBeGreaterThan(0);
      expect([...battle.allies, ...battle.enemies].every((unit) => Number.isFinite(unit.hp) && Number.isFinite(unit.maxHp)), `${label} keeps finite unit state`).toBe(true);
      expect(battle.events.every((event) => event.round >= 1 && event.round <= LONG_BATTLE_ROUNDS), `${label} records events inside the tick budget`).toBe(true);
      expect(replay, `${label} is reproducible with its fixed seed`).toEqual(battle);
    }
  });
});
