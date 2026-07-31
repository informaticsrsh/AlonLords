import { describe, expect, it } from 'vitest';
import { applyActionEffect, applyBattleAuras, calculateDamage, createUnitInstance, getUnit, isActionUsable, selectAutomaticAction, simulateBattleLab, spendActionResources } from '../src/index.js';

const LORD = { id: 'knight-test-lord', vitality: 0, battlePower: 0, crystalVolume: 100, crystalRegenSpeed: 0 };
const KNIGHT_IDS = [
  'empire_knight_t1',
  'empire_knight_t2_heavy_cavalry', 'empire_knight_t2_light_cavalry',
  'empire_knight_t3_heavy_lancer', 'empire_knight_t3_stalwart_guard', 'empire_knight_t3_lancer_scout', 'empire_knight_t3_mounted_duelist',
  'empire_knight_t4_grand_master_lance', 'empire_knight_t4_iron_phalanx', 'empire_knight_t4_shadow_rider', 'empire_knight_t4_kings_blade'
];

function action(unitId, actionId) {
  return getUnit(unitId).combat.actions.find((candidate) => candidate.id === actionId);
}

function knight(unitId, { id = unitId, position = { row: 1, column: 2 }, ...overrides } = {}) {
  return { ...createUnitInstance(getUnit(unitId), LORD), id, lord: LORD, position, formationColumns: 5, ...overrides };
}

function target(id, { hp = 500, maxHp = 500, position = { row: 0, column: 2 }, threat = 0, raceType = 'human', resistances = {}, ...overrides } = {}) {
  return { id, hp, maxHp, position, formationColumns: 5, threat, raceType, resistances, actions: [], effects: [], ...overrides };
}

function resolve(unitId, actionId, { unit = knight(unitId), allies = [unit], enemies = [target('target')], guardians = enemies, rng = () => 0.99 } = {}) {
  const currentAction = action(unitId, actionId);
  const candidates = currentAction.targetRule.side === 'ally' || currentAction.targetRule.side === 'self' ? allies : enemies;
  return applyActionEffect(currentAction, LORD, candidates, rng, unit, guardians, allies);
}

function runAction(unitId, actionId) {
  const battle = simulateBattleLab({
    seed: 73,
    maxRounds: 1,
    allies: { lord: LORD, units: [{ id: 'actor', unitId, position: { row: 1, column: 2 }, tactics: { actionPriority: [actionId] } }] },
    enemies: {
      lord: LORD,
      units: [
        { id: 'front-center', unitId: 'necro_zombie_t1_leper', hp: 500, maxHp: 500, position: { row: 0, column: 2 }, overrides: { actions: [] } },
        { id: 'front-side', unitId: 'necro_zombie_t1_leper', hp: 500, maxHp: 500, position: { row: 0, column: 3 }, overrides: { actions: [] } },
        { id: 'rear', unitId: 'necro_zombie_t1_leper', hp: 500, maxHp: 500, position: { row: 1, column: 2 }, overrides: { actions: [] } }
      ]
    }
  }).battle;
  return { battle, events: battle.events.filter((event) => event.attackerId === 'actor' && event.actionId === actionId) };
}

const enemyStrike = {
  id: 'enemy-strike', type: 'physical', effectKind: 'damage', rangeType: 'melee',
  formula: { base: 100, lordStat: 'battlePower', multiplier: 0 }, targetRule: { side: 'enemy', selection: 'nearest', count: 1 }, cooldown: null, manaCost: null
};

describe('knight line — combat simulations', () => {
  it('contains the complete eleven-unit line and executes all sixteen active actions in Battle Lab', () => {
    expect(KNIGHT_IDS.map((id) => getUnit(id).line)).toEqual(Array(KNIGHT_IDS.length).fill('knight'));
    let actionCount = 0;
    for (const unitId of KNIGHT_IDS) {
      for (const documentedAction of getUnit(unitId).combat.actions) {
        actionCount += 1;
        const { battle, events } = runAction(unitId, documentedAction.id);
        expect(events.length, `${unitId}/${documentedAction.id}`).toBeGreaterThan(0);
        expect(battle.allies.concat(battle.enemies).every((unit) => Number.isFinite(unit.hp) && Number.isFinite(unit.maxHp))).toBe(true);
      }
    }
    expect(actionCount).toBe(16);
  });

  it('applies each documented formation resistance bonus only while riding in formation', () => {
    for (const [unitId, expectedDamage] of [
      ['empire_knight_t1', 95],
      ['empire_knight_t2_heavy_cavalry', 77],
      ['empire_knight_t3_heavy_lancer', 75],
      ['empire_knight_t3_stalwart_guard', 70],
      ['empire_knight_t4_grand_master_lance', 73],
      ['empire_knight_t4_iron_phalanx', 65]
    ]) {
      const rider = knight(unitId);
      const companion = knight('empire_knight_t1', { id: `${unitId}-companion`, position: { row: 1, column: 1 }, actions: [] });
      expect(applyActionEffect(enemyStrike, LORD, [rider], () => 0.99, target('attacker', { position: { row: 0, column: 2 } }), [rider, companion], []).changes[0].damage, unitId).toBeCloseTo(expectedDamage);
    }
  });

  it('tramples every accessible enemy and Heavy Lancer pushes each struck target back one row', () => {
    const enemies = [target('one'), target('two', { position: { row: 0, column: 3 } }), target('rear', { position: { row: 1, column: 2 } })];
    for (const [unitId, actionId] of [
      ['empire_knight_t2_heavy_cavalry', 'trample'],
      ['empire_knight_t3_heavy_lancer', 'trample'],
      ['empire_knight_t3_stalwart_guard', 'trample'],
      ['empire_knight_t4_iron_phalanx', 'trample'],
      ['empire_knight_t4_grand_master_lance', 'holy_trample']
    ]) {
      const row = enemies.map((entry) => ({ ...entry, effects: [] }));
      expect(resolve(unitId, actionId, { enemies: row }).changes).toHaveLength(2);
    }
    const pushed = [target('one'), target('two', { position: { row: 0, column: 3 } })];
    const result = resolve('empire_knight_t3_heavy_lancer', 'trample', { enemies: pushed });
    expect(result.changes.map((change) => change.repositioned)).toEqual([true, true]);
    expect(pushed.map((entry) => entry.position.row)).toEqual([1, 1]);
  });

  it('uses cavalry raid on self, observes its cooldown boundary, and leaves Shadow Rider raid reusable', () => {
    for (const unitId of ['empire_knight_t2_light_cavalry', 'empire_knight_t3_lancer_scout', 'empire_knight_t4_shadow_rider']) {
      const rider = knight(unitId, { tactics: { actionPriority: ['cavalry_raid'] } });
      const raid = action(unitId, 'cavalry_raid');
      expect(selectAutomaticAction(rider, [rider], [target('enemy')])?.id).toBe('cavalry_raid');
      expect(resolve(unitId, 'cavalry_raid', { unit: rider }).changes[0]).toMatchObject({ targetId: rider.id, repositioned: true });
      expect(rider.position.row).toBe(0);
      expect(isActionUsable(raid, spendActionResources(rider, raid))).toBe(unitId === 'empire_knight_t4_shadow_rider');
    }
  });

  it('uses non-frontline, lone-duel, threat, critical, and demon-damage modifiers exactly', () => {
    const front = target('front', { threat: 1 });
    const rear = target('rear', { threat: 10, position: { row: 1, column: 2 } });
    expect(resolve('empire_knight_t3_lancer_scout', 'lance_strike', { enemies: [front, rear] }).changes[0]).toMatchObject({ targetId: 'front', damage: 16.9 * 1.2 });
    expect(resolve('empire_knight_t4_shadow_rider', 'lance_strike', { enemies: [front, rear] }).changes[0]).toMatchObject({ targetId: 'front', damage: 25.3 * 1.25 });

    const isolated = target('isolated', { threat: 10 });
    const protectedTarget = target('protected', { threat: 10 });
    const targetAlly = target('target-ally', { position: { row: 0, column: 3 } });
    expect(resolve('empire_knight_t3_mounted_duelist', 'lance_strike', { enemies: [isolated], rng: () => 0 }).changes[0].damage).toBeCloseTo(16.9 * 1.15 * 1.4 * 2);
    expect(resolve('empire_knight_t4_kings_blade', 'lance_strike', { enemies: [protectedTarget, targetAlly], guardians: [protectedTarget, targetAlly], rng: () => 0 }).changes[0].damage).toBeCloseTo(25.3 * 1.2 * 2);
    expect(resolve('empire_knight_t4_grand_master_lance', 'holy_trample', { enemies: [target('demon', { raceType: 'demon' })] }).changes[0].damage).toBeCloseTo(50.6 * 1.5);
  });

  it('combines Bastion damage reduction with Guardian redirection and applies Mobile Shield as a self buff', () => {
    for (const [unitId, expectedTargetHp, expectedGuardianHp] of [
      ['empire_knight_t3_stalwart_guard', 44.75, 70.25],
      ['empire_knight_t4_iron_phalanx', 58.75, 66.25]
    ]) {
      const protectedUnit = target(`protected-${unitId}`, { hp: 100, maxHp: 100 });
      const guardian = knight(unitId, { id: `guardian-${unitId}`, position: { row: 0, column: 1 }, hp: 100, maxHp: 100 });
      const { units } = applyBattleAuras([guardian, protectedUnit]);
      const protectedWithAura = units.find((unit) => unit.id === protectedUnit.id);
      const guardianWithAura = units.find((unit) => unit.id === guardian.id);
      const change = applyActionEffect(enemyStrike, LORD, [protectedWithAura], () => 0.99, target('attacker', { position: { row: 0, column: 2 } }), [protectedWithAura, guardianWithAura], []).changes[0];
      expect(change.redirectedDamage).toBeCloseTo(100 - expectedGuardianHp);
      expect(protectedWithAura.hp).toBeCloseTo(expectedTargetHp);
      expect(guardianWithAura.hp).toBeCloseTo(expectedGuardianHp);
    }

    for (const unitId of ['empire_knight_t3_stalwart_guard', 'empire_knight_t4_iron_phalanx']) {
      const rider = knight(unitId);
      const shield = resolve(unitId, 'mobile_shield', { unit: rider });
      expect(shield.changes[0].effect).toMatchObject({ id: 'mobile_shield', kind: 'buff', amount: 20 });
      expect(rider.effects).toContainEqual(expect.objectContaining({ id: 'mobile_shield', kind: 'buff' }));
    }
  });

  it('executes only when King’s Blade critically leaves a target at or below 15% HP', () => {
    const atThreshold = target('at-threshold', { hp: 235.008, maxHp: 1000 });
    const justOutside = target('just-outside', { hp: 235.02, maxHp: 1000 });
    expect(resolve('empire_knight_t4_kings_blade', 'lance_strike', { enemies: [atThreshold], rng: () => 0 }).changes[0].hpAfter).toBe(0);
    expect(resolve('empire_knight_t4_kings_blade', 'lance_strike', { enemies: [justOutside], rng: () => 0 }).changes[0].hpAfter).toBeGreaterThan(0);
  });
});
