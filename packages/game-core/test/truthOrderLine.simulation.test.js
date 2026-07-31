import { describe, expect, it } from 'vitest';
import { advanceBattleCooldowns, applyActionEffect, beginTurn, calculateDamage, createUnitInstance, getUnit, isActionUsable, selectAutomaticAction, simulateBattleLab, spendActionResources } from '../src/index.js';

const LORD = { id: 'truth-order-test-lord', vitality: 0, battlePower: 0, crystalVolume: 100, crystalRegenSpeed: 0 };
const TRUTH_ORDER_IDS = [
  'empire_truth_t1',
  'empire_truth_t2_stormcaller', 'empire_truth_t2_enforcer',
  'empire_truth_t3_storm_lord', 'empire_truth_t3_thunder_herald', 'empire_truth_t3_blind_judge', 'empire_truth_t3_unmasker',
  'empire_truth_t4_storm_heart', 'empire_truth_t4_voice_of_thunder', 'empire_truth_t4_verdict_of_the_order', 'empire_truth_t4_debunker'
];

function action(unitId, actionId) {
  return getUnit(unitId).combat.actions.find((candidate) => candidate.id === actionId);
}

function truth(unitId, { id = unitId, position = { row: 1, column: 2 }, ...overrides } = {}) {
  return { ...createUnitInstance(getUnit(unitId), LORD), id, lord: LORD, position, formationColumns: 5, ...overrides };
}

function target(id, { hp = 500, maxHp = 500, position = { row: 0, column: 2 }, threat = 0, resistances = {}, effects = [], ...overrides } = {}) {
  return { id, hp, maxHp, position, formationColumns: 5, threat, resistances, effects, actions: [], ...overrides };
}

function resolve(unitId, actionId, { unit = truth(unitId), enemies = [target('target')], allies = [unit] } = {}) {
  const currentAction = action(unitId, actionId);
  const candidates = currentAction.targetRule.side === 'ally' ? allies : enemies;
  return applyActionEffect(currentAction, LORD, candidates, () => 0.99, unit, enemies, allies);
}

function runAction(unitId, actionId) {
  return simulateBattleLab({
    seed: 29,
    maxRounds: 1,
    allies: { lord: LORD, units: [{ id: 'actor', unitId, position: { row: 1, column: 2 }, tactics: { actionPriority: [actionId] } }] },
    enemies: {
      lord: LORD,
      units: [
        { id: 'low-threat', unitId: 'necro_zombie_t1_leper', hp: 400, maxHp: 500, position: { row: 0, column: 2 }, overrides: { threat: 1, actions: [] } },
        { id: 'high-threat', unitId: 'necro_zombie_t1_leper', hp: 300, maxHp: 500, position: { row: 0, column: 3 }, overrides: { threat: 10, actions: [] } },
        { id: 'column-rear', unitId: 'necro_zombie_t1_leper', hp: 500, maxHp: 500, position: { row: 1, column: 3 }, overrides: { threat: 2, actions: [] } }
      ]
    }
  }).battle;
}

describe('truth order line — combat simulations', () => {
  it('contains all eleven units and runs each of its sixteen active actions in Battle Lab', () => {
    expect(TRUTH_ORDER_IDS.map((id) => getUnit(id).line)).toEqual(Array(TRUTH_ORDER_IDS.length).fill('truth_order'));
    let actionCount = 0;
    for (const unitId of TRUTH_ORDER_IDS) {
      for (const documentedAction of getUnit(unitId).combat.actions) {
        actionCount += 1;
        const battle = runAction(unitId, documentedAction.id);
        const events = battle.events.filter((event) => event.attackerId === 'actor' && event.actionId === documentedAction.id);
        expect(events.length, `${unitId}/${documentedAction.id}`).toBeGreaterThan(0);
        expect(battle.allies.concat(battle.enemies).every((unit) => Number.isFinite(unit.hp) && Number.isFinite(unit.maxHp))).toBe(true);
      }
    }
    expect(actionCount).toBe(24);
  });

  it('applies the unshielded-vanguard formula penalty and removes it when an ally protects the caster', () => {
    const exposed = truth('empire_truth_t1', { position: { row: 0, column: 2 } });
    const protectedCaster = truth('empire_truth_t1', { position: { row: 0, column: 2 } });
    const guard = truth('empire_truth_t1', { id: 'guard', position: { row: 0, column: 1 }, actions: [] });

    expect(resolve('empire_truth_t1', 'lightning_bolt', { unit: exposed }).changes[0].damage).toBeCloseTo(7.5);
    expect(resolve('empire_truth_t1', 'lightning_bolt', { unit: protectedCaster, allies: [protectedCaster, guard] }).changes[0].damage).toBeCloseTo(10);
    expect(resolve('empire_truth_t4_storm_heart', 'storm_ultimate', { unit: truth('empire_truth_t4_storm_heart', { position: { row: 0, column: 2 } }) }).changes[0].damage).toBeCloseTo(28.73);
  });

  it('selects the highest-threat target and expands chain lightning through its column', () => {
    const enemies = [
      target('low-threat', { threat: 1, position: { row: 0, column: 2 } }),
      target('high-threat', { threat: 10, position: { row: 0, column: 3 } }),
      target('column-rear', { threat: 2, position: { row: 1, column: 3 } }),
      target('other-rear', { threat: 0, position: { row: 1, column: 2 } })
    ];
    const result = resolve('empire_truth_t2_stormcaller', 'chain_lightning', { enemies });

    expect(result.changes.map((change) => change.targetId)).toEqual(['high-threat', 'column-rear']);
    expect(enemies[0].hp).toBe(500);
    expect(enemies[3].hp).toBe(500);
  });

  it('applies every paralyze duration and makes numeric cooldown skills unavailable after use', () => {
    for (const [unitId, actionId, duration, targetCount] of [
      ['empire_truth_t2_enforcer', 'paralyze_bolt', 1, 1],
      ['empire_truth_t3_blind_judge', 'paralyze_bolt', 3, 2],
      ['empire_truth_t4_verdict_of_the_order', 'paralyze_field', 2, 2]
    ]) {
      const enemies = [target('one'), target('two', { position: { row: 0, column: 3 } })];
      resolve(unitId, actionId, { enemies });
      const paralyzed = enemies.filter((enemy) => enemy.effects.some((effect) => effect.id === 'paralyze' && effect.kind === 'control' && effect.duration === duration));
      expect(paralyzed).toHaveLength(targetCount);
    }

    const bolt = action('empire_truth_t3_blind_judge', 'paralyze_bolt');
    const judge = truth('empire_truth_t3_blind_judge', { mana: 100, manaMax: 100, tactics: { actionPriority: ['paralyze_bolt'] } });
    expect(selectAutomaticAction(judge, [judge], [target('enemy')], judge)?.id).toBe('paralyze_bolt');
    expect(isActionUsable(bolt, spendActionResources(judge, bolt))).toBe(false);
  });

  it('keeps lightning DoTs for their documented turns and deals their exact turn damage', () => {
    for (const [unitId, expectedDuration, expectedTick] of [
      ['empire_truth_t3_thunder_herald', 2, 4],
      ['empire_truth_t4_voice_of_thunder', 3, 6]
    ]) {
      const enemy = target(`dot-${unitId}`);
      resolve(unitId, 'chain_lightning_dot', { enemies: [enemy] });
      expect(enemy.effects.find((effect) => effect.id === 'chain_lightning_dot')).toMatchObject({ kind: 'debuff', duration: expectedDuration, damagePerTurn: expectedTick });
      expect(beginTurn(enemy).hp).toBe(enemy.hp - expectedTick);
    }
  });

  it('reduces resistance by the documented 50% or 70%, and Debunker purges positive buffs', () => {
    for (const [unitId, expectedReduction, expectedDamage] of [
      ['empire_truth_t3_unmasker', 0.5, 70],
      ['empire_truth_t4_debunker', 0.7, 90]
    ]) {
      const enemy = target(`exposed-${unitId}`, { resistances: { lightning: 80 }, effects: [{ id: 'shield', kind: 'buff', amount: 20 }] });
      resolve(unitId, 'expose_weakness', { enemies: [enemy] });
      expect(enemy.effects.find((effect) => effect.id === 'expose_weakness')).toMatchObject({ kind: 'debuff', resistanceReduction: expectedReduction });
      expect(calculateDamage({ type: 'lightning' }, 100, truth(unitId), enemy, () => 0.99).amount).toBeCloseTo(expectedDamage);
      if (unitId === 'empire_truth_t4_debunker') expect(enemy.effects.some((effect) => effect.kind === 'buff')).toBe(false);
    }
  });

  it('retains Inner Sight on every advanced Truth Order unit for the hidden/blind resolver', () => {
    for (const unitId of TRUTH_ORDER_IDS.slice(1)) {
      expect(getUnit(unitId).combat.passives).toContainEqual(expect.objectContaining({ id: 'inner_sight' }));
    }
  });

  it('locks Storm Heart ultimate for the next battle, then makes it available again', () => {
    const ultimate = action('empire_truth_t4_storm_heart', 'storm_ultimate');
    const caster = truth('empire_truth_t4_storm_heart', { mana: 100, manaMax: 100 });
    const spent = spendActionResources(caster, ultimate);

    expect(ultimate).toMatchObject({ battleCooldown: 2 });
    expect(isActionUsable(ultimate, spent)).toBe(false);
    expect(isActionUsable(ultimate, advanceBattleCooldowns(spent))).toBe(false);
    expect(isActionUsable(ultimate, advanceBattleCooldowns(advanceBattleCooldowns(spent)))).toBe(true);
  });
});
