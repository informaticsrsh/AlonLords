import { describe, expect, it } from 'vitest';
import { applyActionEffect, applyBattleAuras, beginTurn, calculateDamage, createUnitInstance, getUnit, selectAutomaticAction, simulateBattleLab } from '../src/index.js';

const LORD = { id: 'infantry-test-lord', vitality: 0, battlePower: 0, crystalVolume: 100, crystalRegenSpeed: 0 };
const INFANTRY_IDS = [
  'empire_infantry_t1',
  'empire_infantry_t2_vanguard', 'empire_infantry_t2_duelist',
  'empire_infantry_t3_standard_bearer', 'empire_infantry_t3_gate_warden', 'empire_infantry_t3_blade_of_justice', 'empire_infantry_t3_brawl_veteran',
  'empire_infantry_t4_imperial_standard_bearer', 'empire_infantry_t4_unyielding_bastion', 'empire_infantry_t4_synod_blade', 'empire_infantry_t4_unbreakable_veteran'
];

function combatAction(unitId, actionId) {
  return getUnit(unitId).combat.actions.find((candidate) => candidate.id === actionId);
}

function infantry(unitId, { id = unitId, position = { row: 0, column: 2 }, ...overrides } = {}) {
  return { ...createUnitInstance(getUnit(unitId), LORD), id, lord: LORD, position, formationColumns: 5, ...overrides };
}

function target(id, { hp = 500, maxHp = 500, position = { row: 0, column: 2 }, threat = 0, raceType = 'human', resistances = {}, ...overrides } = {}) {
  return { id, hp, maxHp, position, formationColumns: 5, threat, raceType, resistances, actions: [], effects: [], ...overrides };
}

function resolve(unitId, actionId, { unit = infantry(unitId), allies = [unit], enemies = [target('target')], guardians = enemies } = {}) {
  return applyActionEffect(combatAction(unitId, actionId), LORD, enemies, () => 0.99, unit, guardians, allies);
}

function runAction(unitId, actionId, { targetHp = 500, targets = 4 } = {}) {
  const enemies = Array.from({ length: targets }, (_, index) => ({
    id: `enemy-${index + 1}`,
    unitId: 'necro_zombie_t1_leper',
    hp: index === 0 ? targetHp : 500,
    maxHp: 500,
    position: { row: Math.floor(index / 3), column: 1 + (index % 3) },
    overrides: { actions: [], ...(unitId === 'empire_infantry_t4_synod_blade' && actionId === 'execution' ? { raceType: 'undead' } : {}) }
  }));
  const battle = simulateBattleLab({
    seed: 42,
    maxRounds: 1,
    allies: { lord: LORD, units: [{ id: 'actor', unitId, position: { row: 0, column: 2 }, tactics: { actionPriority: [actionId] } }] },
    enemies: { lord: LORD, units: enemies }
  }).battle;
  return battle.events.filter((event) => event.attackerId === 'actor' && event.actionId === actionId);
}

const enemyMeleeStrike = {
  id: 'enemy_melee', type: 'physical', effectKind: 'damage', rangeType: 'melee',
  formula: { base: 100, lordStat: 'battlePower', multiplier: 0 }, targetRule: { side: 'enemy', selection: 'nearest', count: 1 }, cooldown: null, manaCost: null
};

describe('infantry line — combat simulations', () => {
  it('contains the complete eleven-unit line and executes all thirteen documented active skills in Battle Lab', () => {
    expect(INFANTRY_IDS.map((id) => getUnit(id).line)).toEqual(Array(INFANTRY_IDS.length).fill('infantry'));
    let actionCount = 0;
    for (const unitId of INFANTRY_IDS) {
      for (const documentedAction of getUnit(unitId).combat.actions) {
        actionCount += 1;
        const events = runAction(unitId, documentedAction.id, { targetHp: documentedAction.id === 'execution' ? 10 : 500 });
        expect(events.length, `${unitId}/${documentedAction.id}`).toBeGreaterThan(0);
      }
    }
    expect(actionCount).toBe(13);
  });

  it('gains the documented formation resistance and makes Guardian redirect its exact share', () => {
    const attacker = { id: 'attacker', position: { row: 0, column: 2 }, formationColumns: 5 };
    const alone = infantry('empire_infantry_t1');
    const formed = infantry('empire_infantry_t1');
    const neighbour = infantry('empire_infantry_t1', { id: 'neighbour', position: { row: 0, column: 1 }, actions: [] });
    const strike = { ...enemyMeleeStrike, formula: { ...enemyMeleeStrike.formula, base: 100 } };

    expect(applyActionEffect(strike, LORD, [alone], () => 0.99, attacker, [alone], []).changes[0].damage).toBeCloseTo(90);
    expect(applyActionEffect(strike, LORD, [formed], () => 0.99, attacker, [formed, neighbour], [formed, neighbour]).changes[0].damage).toBeCloseTo(85);

    for (const [unitId, redirectPct] of [['empire_infantry_t2_vanguard', 0.3], ['empire_infantry_t3_gate_warden', 0.4], ['empire_infantry_t4_unyielding_bastion', 0.5]]) {
      const protectedUnit = target('protected', { hp: 100, maxHp: 100 });
      const guardian = infantry(unitId, { id: 'guardian', position: { row: 0, column: 1 }, hp: 100, maxHp: 100 });
      const change = applyActionEffect(enemyMeleeStrike, LORD, [protectedUnit], () => 0.99, attacker, [protectedUnit, guardian], []).changes[0];
      expect(change.redirectedDamage).toBeCloseTo(100 * redirectPct);
      expect(protectedUnit.hp).toBeCloseTo(100 * redirectPct);
      expect(guardian.hp).toBeCloseTo(100 - 100 * redirectPct);
    }
  });

  it('prioritises high threat targets and applies the solo damage bonuses to duelist and holy blades', () => {
    const highThreat = target('high', { threat: 100, raceType: 'undead' });
    const lowThreat = target('low', { threat: 1, raceType: 'human', position: { row: 0, column: 3 } });
    const duelist = resolve('empire_infantry_t2_duelist', 'quick_strike', { enemies: [lowThreat, highThreat] });
    const blade = resolve('empire_infantry_t3_blade_of_justice', 'holy_strike', { enemies: [lowThreat, highThreat] });
    const synod = resolve('empire_infantry_t4_synod_blade', 'holy_strike', { enemies: [lowThreat, highThreat] });

    expect(duelist.changes[0]).toMatchObject({ targetId: 'high', damage: 11.2 * 1.2 });
    expect(blade.changes[0].damage).toBeCloseTo(16.9 * 1.25 * 1.5);
    expect(synod.changes[0].damage).toBeCloseTo(25.3 * 1.3 * 2);
  });

  it('executes only a low-health undead or demon with Synod Blade', () => {
    const blade = infantry('empire_infantry_t4_synod_blade', { tactics: { actionPriority: ['execution'] } });
    const healthyUndead = target('healthy-undead', { hp: 20, maxHp: 100, raceType: 'undead' });
    const human = target('human', { hp: 1, maxHp: 100, raceType: 'human' });
    const eligible = target('eligible', { hp: 19.99, maxHp: 100, raceType: 'undead' });

    expect(selectAutomaticAction(blade, [blade], [healthyUndead])?.id).toBeUndefined();
    expect(selectAutomaticAction(blade, [blade], [human])?.id).toBeUndefined();
    expect(selectAutomaticAction(blade, [blade], [eligible])?.id).toBe('execution');
    expect(resolve('empire_infantry_t4_synod_blade', 'execution', { unit: blade, enemies: [eligible] }).changes[0].hpAfter).toBe(0);
  });

  it('strikes exactly the documented width and applies banner attack and resistance auras', () => {
    const standard = infantry('empire_infantry_t3_standard_bearer');
    const row = [target('center'), target('near', { position: { row: 0, column: 3 } }), target('far', { position: { row: 0, column: 4 } })];
    expect(resolve('empire_infantry_t3_standard_bearer', 'banner_strike', { unit: standard, enemies: row }).changes).toHaveLength(2);
    expect(resolve('empire_infantry_t4_imperial_standard_bearer', 'banner_strike', { enemies: row }).changes).toHaveLength(2);

    for (const [unitId, expectedAttack, expectedDamageTaken] of [['empire_infantry_t3_standard_bearer', 110, 90], ['empire_infantry_t4_imperial_standard_bearer', 120, 80]]) {
      const source = infantry(unitId);
      const ally = infantry('empire_infantry_t1', { id: 'ally', position: { row: 0, column: 1 } });
      const { units } = applyBattleAuras([source, ally]);
      expect(calculateDamage({ type: 'physical', rangeType: 'ranged' }, 100, units[0], target('victim'), () => 0.99).amount).toBeCloseTo(expectedAttack);
      expect(calculateDamage({ type: 'physical', rangeType: 'ranged' }, 100, {}, units[1], () => 0.99).amount).toBeCloseTo(expectedDamageTaken);
    }
  });

  it('protects its front row with Shieldwall and regenerates the Unyielding Bastion each turn', () => {
    for (const [unitId, expectedDamage] of [['empire_infantry_t3_gate_warden', 67.5], ['empire_infantry_t4_unyielding_bastion', 54]]) {
      const source = infantry(unitId);
      const ally = infantry('empire_infantry_t1', { id: 'front-ally', position: { row: 0, column: 1 } });
      const { units } = applyBattleAuras([source, ally]);
      expect(calculateDamage({ type: 'physical', rangeType: 'ranged' }, 100, {}, units[1], () => 0.99).amount).toBeCloseTo(expectedDamage);
    }
    const bastion = applyBattleAuras([infantry('empire_infantry_t4_unyielding_bastion', { hp: 50, maxHp: 100 })]).units[0];
    expect(beginTurn(bastion).hp).toBeCloseTo(55);
  });

  it('uses counterattacks and upgrades counter formula and lifesteal in a crowd', () => {
    const aggressor = { id: 'aggressor', position: { row: 0, column: 2 }, formationColumns: 5, hp: 100, maxHp: 100 };
    for (const [unitId, expectedCounter, expectedHealing] of [['empire_infantry_t3_brawl_veteran', 6 * 1.3, 0], ['empire_infantry_t4_unbreakable_veteran', 9 * 1.4, 9 * 1.4 * 0.15]]) {
      const veteran = infantry(unitId, { hp: 50, maxHp: 100 });
      const allies = [veteran,
        infantry('empire_infantry_t1', { id: 'left', position: { row: 0, column: 1 }, actions: [] }),
        infantry('empire_infantry_t1', { id: 'right', position: { row: 0, column: 3 }, actions: [] })
      ];
      const result = applyActionEffect({ ...enemyMeleeStrike, formula: { ...enemyMeleeStrike.formula, base: 10 } }, LORD, [veteran], () => 0.99, aggressor, allies, []);
      expect(result.changes[0].counterDamage).toBeCloseTo(expectedCounter);
      expect(result.changes[0].counterHealing).toBeCloseTo(expectedHealing);
    }
  });
});
