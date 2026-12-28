import { describe, expect, it } from 'vitest';
import { applyActionEffect, beginTurn, calculateDamage, createUnitInstance, getUnit, isActionUsable, selectAutomaticAction, simulateBattleLab, spendActionResources } from '../src/index.js';

const LORD = { id: 'archer-test-lord', vitality: 0, battlePower: 0, crystalVolume: 100, crystalRegenSpeed: 0 };
const ARCHER_IDS = [
  'empire_archer_t1',
  'empire_archer_t2_sniper', 'empire_archer_t2_crossbow',
  'empire_archer_t3_executioner', 'empire_archer_t3_scout', 'empire_archer_t3_heavy_crossbow', 'empire_archer_t3_fire_crossbow',
  'empire_archer_t4_royal_marksman', 'empire_archer_t4_falcon_marksman', 'empire_archer_t4_plate_breaker', 'empire_archer_t4_immolator'
];

function action(unitId, actionId) {
  return getUnit(unitId).combat.actions.find((candidate) => candidate.id === actionId);
}

function actor(unitId, { id = 'archer', position = { row: 1, column: 2 }, tactics, ...overrides } = {}) {
  return {
    ...createUnitInstance(getUnit(unitId), LORD),
    id,
    lord: LORD,
    position,
    formationColumns: 5,
    tactics,
    ...overrides
  };
}

function target(id, { hp = 500, maxHp = 500, position = { row: 0, column: 2 }, resistances = {}, ...overrides } = {}) {
  return { id, hp, maxHp, position, formationColumns: 5, effects: [], actions: [], resistances, ...overrides };
}

function resolve(unitId, actionId, { unit = actor(unitId), allies = [unit], enemies = [target('target')] } = {}) {
  return applyActionEffect(action(unitId, actionId), LORD, enemies, () => 0.99, unit, enemies, allies);
}

function runAction(unitId, actionId, { targetHp = 500, targets = 4, actorEntry = {}, extraAllies = [] } = {}) {
  const enemyUnits = Array.from({ length: targets }, (_, index) => ({
    id: `enemy-${index + 1}`,
    unitId: 'necro_zombie_t1_leper',
    hp: index === 0 ? targetHp : 500,
    maxHp: 500,
    position: { row: Math.floor(index / 3), column: 1 + (index % 3) },
    overrides: { actions: [] }
  }));
  const result = simulateBattleLab({
    seed: 1,
    maxRounds: 1,
    allies: {
      lord: LORD,
      units: [{ id: 'actor', unitId, position: { row: 2, column: 2 }, tactics: { actionPriority: [actionId] }, ...actorEntry }, ...extraAllies]
    },
    enemies: { lord: LORD, units: enemyUnits }
  });
  return result.battle.events.filter((event) => event.attackerId === 'actor' && event.actionId === actionId);
}

describe('archer line — combat simulations', () => {
  it('contains the complete eleven-unit line and executes every documented active skill in Battle Lab', () => {
    expect(ARCHER_IDS.map((id) => getUnit(id).line)).toEqual(Array(ARCHER_IDS.length).fill('archer'));

    for (const unitId of ARCHER_IDS) {
      for (const documentedAction of getUnit(unitId).combat.actions) {
        const events = runAction(unitId, documentedAction.id, {
          targetHp: documentedAction.id === 'execution' ? 10 : 500
        });
        expect(events.length, `${unitId}/${documentedAction.id}`).toBeGreaterThan(0);
      }
    }
  });

  it('applies the militia archer vanguard penalty only while unprotected', () => {
    const unprotected = runAction('empire_archer_t1', 'basic_shot', { targets: 1 })[0];
    const protectedShot = runAction('empire_archer_t1', 'basic_shot', {
      targets: 1,
      actorEntry: { position: { row: 0, column: 2 } },
      extraAllies: [{ id: 'shield', unitId: 'empire_infantry_t1', position: { row: 0, column: 1 }, overrides: { actions: [] } }]
    })[0];

    // The solo actor is the vanguard: 5 base damage * (1 - 30%).
    expect(unprotected.amount).toBeCloseTo(3.5);
    expect(protectedShot.amount).toBeCloseTo(5);
  });

  it('makes precise shooters choose the lowest HP target, scale in the back line, and evade melee', () => {
    const sniper = actor('empire_archer_t2_sniper', { position: { row: 2, column: 2 } });
    const support = actor('empire_infantry_t1', { id: 'support', position: { row: 0, column: 2 }, actions: [] });
    const weak = target('weak', { hp: 10, position: { row: 0, column: 2 } });
    const healthy = target('healthy', { hp: 50, position: { row: 0, column: 3 } });
    const result = applyActionEffect(action('empire_archer_t2_sniper', 'precise_shot'), LORD, [weak, healthy], () => 0, sniper, [weak, healthy], [sniper, support]);

    expect(result.changes[0]).toMatchObject({ targetId: 'weak', critical: true });
    // 7.5 base, +10% back line, then critical.
    expect(result.changes[0].damage).toBeCloseTo(16.5);
    for (const unitId of ['empire_archer_t2_sniper', 'empire_archer_t3_executioner', 'empire_archer_t3_scout', 'empire_archer_t4_royal_marksman', 'empire_archer_t4_falcon_marksman']) {
      const defender = actor(unitId);
      expect(calculateDamage({ type: 'physical', rangeType: 'melee' }, 100, {}, defender, () => 0)).toMatchObject({ amount: 0, evaded: true });
    }
  });

  it('uses armor penetration and the adjacent-melee bonus for both crossbow branches', () => {
    const boltTarget = target('armored', { resistances: { physical: 50 } });
    const crossbow = actor('empire_archer_t2_crossbow');
    const alone = resolve('empire_archer_t2_crossbow', 'bolt_shot', { unit: crossbow, enemies: [boltTarget] });
    const ally = actor('empire_infantry_t1', { id: 'melee-cover', position: { row: 1, column: 1 }, actions: [] });
    const withCover = resolve('empire_archer_t2_crossbow', 'bolt_shot', { unit: crossbow, allies: [crossbow, ally], enemies: [target('covered', { resistances: { physical: 50 } })] });

    expect(alone.changes[0].damage).toBeCloseTo(11.2 * 0.65);
    expect(withCover.changes[0].damage).toBeCloseTo(11.2 * 0.7);
    expect(resolve('empire_archer_t3_heavy_crossbow', 'bolt_shot', { enemies: [target('heavy', { resistances: { physical: 50 } })] }).changes[0].damage).toBeCloseTo(16.9 * 0.8);
  });

  it('uses execution only strictly below its threshold and observes cooldowns', () => {
    for (const [unitId, threshold] of [['empire_archer_t3_executioner', 0.25], ['empire_archer_t4_royal_marksman', 0.35]]) {
      const shooter = actor(unitId, { tactics: { actionPriority: ['execution'] } });
      const execution = action(unitId, 'execution');
      const atThreshold = target('threshold', { hp: 100 * threshold, maxHp: 100 });
      const belowThreshold = target('below', { hp: 100 * threshold - 0.01, maxHp: 100 });

      expect(selectAutomaticAction(shooter, [shooter], [atThreshold])?.id).toBeUndefined();
      expect(selectAutomaticAction(shooter, [shooter], [belowThreshold])?.id).toBe('execution');
      expect(isActionUsable(execution, spendActionResources(shooter, execution))).toBe(false);
      const event = runAction(unitId, 'execution', { targetHp: 10, targets: 1 })[0];
      // A one-row formation has no back line, therefore only the documented
      // unprotected-vanguard modifier applies here.
      expect(event).toMatchObject({ isCritical: false });
      expect(event.amount).toBeCloseTo(execution.formula.base * execution.formula.resultMultiplier * 0.8);
    }
  });

  it('fires Scout double shot at two targets and grants its solo bonus', () => {
    const scout = actor('empire_archer_t3_scout');
    const enemies = [target('one'), target('two', { position: { row: 0, column: 3 } }), target('three', { position: { row: 0, column: 4 } })];
    const solo = resolve('empire_archer_t3_scout', 'double_shot', { unit: scout, enemies });
    const companion = actor('empire_infantry_t1', { id: 'companion', position: { row: 1, column: 1 }, actions: [] });
    const covered = resolve('empire_archer_t3_scout', 'double_shot', { unit: scout, allies: [scout, companion], enemies: [target('four'), target('five', { position: { row: 0, column: 3 } })] });

    expect(solo.changes).toHaveLength(2);
    expect(solo.changes.every((change) => Math.abs(change.damage - 7.3 * 0.85 * 1.2) < 0.000001)).toBe(true);
    expect(covered.changes.every((change) => Math.abs(change.damage - 7.3) < 0.000001)).toBe(true);
  });

  it('applies armor break for its documented duration, including the Plate Breaker front row', () => {
    const heavyTarget = target('heavy-target');
    resolve('empire_archer_t3_heavy_crossbow', 'bolt_shot', { enemies: [heavyTarget] });
    expect(heavyTarget.effects.find((effect) => effect.id === 'armor_break')).toMatchObject({ duration: 2, kind: 'debuff' });
    expect(beginTurn(heavyTarget).effects.find((effect) => effect.id === 'armor_break')).toMatchObject({ duration: 1 });

    const plate = actor('empire_archer_t4_plate_breaker');
    const front = [target('front-1'), target('front-2', { position: { row: 0, column: 3 } }), target('front-3', { position: { row: 0, column: 4 } })];
    const rear = target('rear', { position: { row: 1, column: 2 } });
    applyActionEffect(action('empire_archer_t4_plate_breaker', 'bolt_shot'), LORD, [...front, rear], () => 0.99, plate, [...front, rear], [plate]);
    expect(front.every((unit) => unit.effects.some((effect) => effect.id === 'armor_break_aoe'))).toBe(true);
    expect(rear.effects.some((effect) => effect.id === 'armor_break_aoe')).toBe(false);
  });

  it('resolves fire splash, burn stacking, the melee-assisted initial stack and on-kill spread', () => {
    const fireTargets = [target('center'), target('left', { position: { row: 0, column: 1 } }), target('right', { position: { row: 1, column: 2 } })];
    expect(resolve('empire_archer_t3_fire_crossbow', 'incendiary_bolt', { enemies: fireTargets }).changes).toHaveLength(3);

    const immolator = actor('empire_archer_t4_immolator');
    const melee = actor('empire_infantry_t1', { id: 'melee', position: { row: 1, column: 1 }, actions: [] });
    const burning = target('burning');
    const first = resolve('empire_archer_t4_immolator', 'incendiary_bolt', { unit: immolator, allies: [immolator, melee], enemies: [burning] });
    expect(first.changes[0].effect).toMatchObject({ id: 'burn', stacks: 2 });
    expect(burning.effects.find((effect) => effect.id === 'burn')).toMatchObject({ stacks: 2, maxStacks: 3 });
    resolve('empire_archer_t4_immolator', 'incendiary_bolt', { unit: immolator, allies: [immolator, melee], enemies: [burning] });
    expect(burning.effects.find((effect) => effect.id === 'burn')).toMatchObject({ stacks: 3, maxStacks: 3 });
    expect(beginTurn(burning).hp).toBe(burning.hp - 15);

    const doomed = target('doomed', { hp: 1, maxHp: 100 });
    const neighbor = target('neighbor', { position: { row: 0, column: 1 } });
    resolve('empire_archer_t4_immolator', 'incendiary_bolt', { unit: immolator, allies: [immolator, melee], enemies: [doomed, neighbor] });
    // The neighbor is in the original splash (two stacks) and receives the
    // kill-spread stack, capped by the action's three-stack limit.
    expect(neighbor.effects.find((effect) => effect.id === 'burn')).toMatchObject({ stacks: 3, maxStacks: 3 });
  });

  it('makes Falcon volley hit four targets and retain its isolated damage bonus', () => {
    const falcon = actor('empire_archer_t4_falcon_marksman');
    const targets = Array.from({ length: 5 }, (_, index) => target(`target-${index}`, { position: { row: 0, column: index } }));
    const result = resolve('empire_archer_t4_falcon_marksman', 'volley', { unit: falcon, enemies: targets });

    expect(result.changes).toHaveLength(4);
    // Alone in one row, Falcon applies both its -15% vanguard penalty and
    // +30% scout bonus.
    expect(result.changes.every((change) => Math.abs(change.damage - 7.6 * 0.85 * 1.3) < 0.000001)).toBe(true);
  });
});
