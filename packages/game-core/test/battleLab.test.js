import { describe, expect, it } from 'vitest';
import { formatBattleReport, simulateBattleLab, simulateBattleLabSeries, validateBattleScenario } from '../src/index.js';

const scenario = {
  seed: 10,
  maxRounds: 25,
  allies: {
    lord: { id: 'empire_lord_arthur', level: 4, battlePower: 7, vitality: 4 },
    formation: { rows: 3, columns: 5 },
    units: [
      { id: 'allied-guard', unitId: 'empire_infantry_t1', position: { row: 0, column: 2 } },
      { id: 'allied-archer', unitId: 'empire_archer_t1', position: { row: 1, column: 2 } }
    ]
  },
  enemies: {
    lord: { id: 'necro_lord_korvin', level: 6, battlePower: 5, vitality: 5 },
    units: [
      { id: 'enemy-zombie', unitId: 'necro_zombie_t1_leper', position: { row: 0, column: 2 } },
      { id: 'enemy-skeleton', unitId: 'necro_skeleton_t1', position: { row: 1, column: 2 } }
    ]
  }
};

describe('Battle Lab', () => {
  it('runs catalog units under independent lord profiles and produces an auditable report', () => {
    const result = simulateBattleLab(scenario);

    expect(result.battle.allies.every((unit) => unit.lord.id === 'empire_lord_arthur')).toBe(true);
    expect(result.battle.enemies.every((unit) => unit.lord.id === 'necro_lord_korvin')).toBe(true);
    expect(result.analysis).toMatchObject({ winner: expect.any(String), rounds: expect.any(Number), procs: { critical: expect.any(Number) } });
    expect(result.analysis.allies).toHaveLength(2);
    expect(result.analysis.enemies).toHaveLength(2);
    expect(formatBattleReport(result.analysis)).toContain('Winner:');
    expect(simulateBattleLab(scenario)).toEqual(result);
  });

  it('rejects invalid positions and duplicate instance ids before simulation', () => {
    const invalid = {
      ...scenario,
      allies: { ...scenario.allies, units: [
        { id: 'duplicate', unitId: 'empire_infantry_t1', position: { row: 0, column: 0 } },
        { id: 'duplicate', unitId: 'empire_archer_t1', position: { row: 0, column: 0 } }
      ] }
    };
    expect(validateBattleScenario(invalid).map((entry) => entry.path)).toEqual(expect.arrayContaining(['allies.units[1].id', 'allies.units[1].position']));
    expect(() => simulateBattleLab(invalid)).toThrow('Battle Lab scenario is invalid');
  });

  it('aggregates a reproducible sequence of independent battles', () => {
    const series = simulateBattleLabSeries(scenario, { battles: 4, seed: 50 });
    expect(series).toMatchObject({ battles: 4, wins: expect.any(Number), losses: expect.any(Number), draws: expect.any(Number) });
    expect(series.wins + series.losses + series.draws).toBe(4);
    expect(series).toEqual(simulateBattleLabSeries(scenario, { battles: 4, seed: 50 }));
  });

  it('uses independently configured crystals for both sides', () => {
    const result = simulateBattleLab({
      ...scenario,
      allies: { ...scenario.allies, crystal: { mana: 4, manaMax: 20, manaRegen: 0 } },
      enemies: { ...scenario.enemies, crystal: { mana: 3, manaMax: 15, manaRegen: 0 } }
    });
    expect(result.battle.allyCrystal).toMatchObject({ mana: 4, manaMax: 20, manaRegen: 0 });
    expect(result.battle.enemyCrystal).toMatchObject({ mana: 3, manaMax: 15, manaRegen: 0 });
  });
});
