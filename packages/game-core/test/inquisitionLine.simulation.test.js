import { describe, expect, it } from 'vitest';
import { applyActionEffect, applyBattleAuras, beginTurn, calculateDamage, createUnitInstance, getUnit, isActionUsable, selectAutomaticAction, simulateBattleLab, spendActionResources } from '../src/index.js';

const LORD = { id: 'inquisition-test-lord', vitality: 0, battlePower: 0, crystalVolume: 100, crystalRegenSpeed: 0 };
const INQUISITION_IDS = [
  'empire_inquisition_t1',
  'empire_inquisition_t2_witch_hunter', 'empire_inquisition_t2_tormentor',
  'empire_inquisition_t3_exorcist', 'empire_inquisition_t3_interrogator', 'empire_inquisition_t3_grand_inquisitor', 'empire_inquisition_t3_church_executioner',
  'empire_inquisition_t4_arch_inquisitor', 'empire_inquisition_t4_tribunal_head', 'empire_inquisition_t4_supreme_inquisitor', 'empire_inquisition_t4_tribunal_hand'
];

function action(unitId, actionId) {
  return getUnit(unitId).combat.actions.find((candidate) => candidate.id === actionId);
}

function inquisitor(unitId, { id = unitId, position = { row: 0, column: 2 }, ...overrides } = {}) {
  return { ...createUnitInstance(getUnit(unitId), LORD), id, lord: LORD, position, formationColumns: 5, ...overrides };
}

function target(id, { hp = 500, maxHp = 500, position = { row: 0, column: 2 }, threat = 0, raceType = 'human', resistances = {}, mana = 50, actions = [], effects = [], ...overrides } = {}) {
  return { id, hp, maxHp, position, formationColumns: 5, threat, raceType, resistances, mana, actions, effects, ...overrides };
}

function resolve(unitId, actionId, { unit = inquisitor(unitId), enemies = [target('target')], allies = [unit] } = {}) {
  const currentAction = action(unitId, actionId);
  const candidates = currentAction.targetRule.side === 'ally' ? allies : enemies;
  return applyActionEffect(currentAction, LORD, candidates, () => 0.99, unit, enemies, allies);
}

const MANA_ACTION = {
  id: 'mana-action', type: 'holy', effectKind: 'damage', rangeType: 'ranged',
  formula: { base: 1, lordStat: 'battlePower', multiplier: 0 }, targetRule: { side: 'enemy', selection: 'nearest', count: 1 }, cooldown: null, manaCost: 1
};

function runAction(unitId, actionId) {
  return simulateBattleLab({
    seed: 41,
    maxRounds: 1,
    allies: { lord: LORD, units: [{ id: 'actor', unitId, position: { row: 0, column: 2 }, tactics: { actionPriority: [actionId] } }] },
    enemies: {
      lord: LORD,
      units: [
        { id: 'low-threat', unitId: 'necro_zombie_t1_leper', hp: 400, maxHp: 500, position: { row: 0, column: 2 }, overrides: { threat: 1, mana: 50, actions: [MANA_ACTION] } },
        { id: 'high-threat', unitId: 'necro_zombie_t1_leper', hp: 300, maxHp: 500, position: { row: 0, column: 3 }, overrides: { threat: 10, mana: 50, actions: [MANA_ACTION] } },
        { id: 'rear', unitId: 'necro_zombie_t1_leper', hp: 500, maxHp: 500, position: { row: 1, column: 2 }, overrides: { threat: 2, mana: 50, actions: [MANA_ACTION] } }
      ]
    }
  }).battle;
}

describe('inquisition line — combat simulations', () => {
  it('contains all eleven units and runs each of its sixteen active actions in Battle Lab', () => {
    expect(INQUISITION_IDS.map((id) => getUnit(id).line)).toEqual(Array(INQUISITION_IDS.length).fill('inquisition'));
    let actionCount = 0;
    for (const unitId of INQUISITION_IDS) {
      for (const documentedAction of getUnit(unitId).combat.actions) {
        actionCount += 1;
        const battle = runAction(unitId, documentedAction.id);
        const events = battle.events.filter((event) => event.attackerId === 'actor' && event.actionId === documentedAction.id);
        expect(events.length, `${unitId}/${documentedAction.id}`).toBeGreaterThan(0);
        expect(battle.allies.concat(battle.enemies).every((unit) => Number.isFinite(unit.hp) && Number.isFinite(unit.maxHp))).toBe(true);
      }
    }
    expect(actionCount).toBe(16);
  });

  it('applies every documented vanguard and lone-hunter formula modifier', () => {
    for (const [unitId, actionId, expected] of [
      ['empire_inquisition_t1', 'sword_strike', 10.5],
      ['empire_inquisition_t2_witch_hunter', 'sword_strike', 17.25],
      ['empire_inquisition_t2_tormentor', 'sword_strike', 16.5],
      ['empire_inquisition_t3_exorcist', 'holy_strike', 27],
      ['empire_inquisition_t3_interrogator', 'sword_strike', 26.55],
      ['empire_inquisition_t3_grand_inquisitor', 'sword_strike', 25.875],
      ['empire_inquisition_t3_church_executioner', 'sword_strike', 25.875],
      ['empire_inquisition_t4_arch_inquisitor', 'holy_strike', 42.25],
      ['empire_inquisition_t4_tribunal_head', 'sword_strike', 41.236],
      ['empire_inquisition_t4_supreme_inquisitor', 'sword_strike', 40.56],
      ['empire_inquisition_t4_tribunal_hand', 'sword_strike', 39.884]
    ]) {
      expect(resolve(unitId, actionId).changes[0].damage, unitId).toBeCloseTo(expected);
    }

    const hunter = inquisitor('empire_inquisition_t2_witch_hunter');
    const adjacentAlly = inquisitor('empire_inquisition_t1', { id: 'adjacent', position: { row: 0, column: 1 }, actions: [] });
    expect(resolve('empire_inquisition_t2_witch_hunter', 'sword_strike', { unit: hunter, allies: [hunter, adjacentAlly] }).changes[0].damage).toBeCloseTo(15);
  });

  it('uses the highest-threat mana caster for silence and execution, including cooldown boundaries', () => {
    const low = target('low', { threat: 1, actions: [MANA_ACTION] });
    const high = target('high', { threat: 10, actions: [MANA_ACTION], position: { row: 0, column: 3 } });
    const silence = resolve('empire_inquisition_t2_witch_hunter', 'silence', { enemies: [low, high] });
    expect(silence.changes[0].targetId).toBe('high');
    expect(high.effects).toContainEqual(expect.objectContaining({ id: 'silence', kind: 'control', duration: 2 }));
    expect(beginTurn(beginTurn(high)).effects.find((effect) => effect.id === 'silence')).toMatchObject({ duration: 0 });

    for (const [unitId, expected] of [
      ['empire_inquisition_t3_church_executioner', 22.5 * 1.15 * 2.5],
      ['empire_inquisition_t4_tribunal_hand', 33.8 * 1.18 * 3.5]
    ]) {
      const caster = target(`caster-${unitId}`, { threat: 10, actions: [MANA_ACTION] });
      expect(resolve(unitId, 'execute_caster', { enemies: [caster] }).changes[0].damage).toBeCloseTo(expected);
    }

    const execute = action('empire_inquisition_t4_tribunal_hand', 'execute_caster');
    const hand = inquisitor('empire_inquisition_t4_tribunal_hand', { tactics: { actionPriority: ['execute_caster'] } });
    expect(selectAutomaticAction(hand, [hand], [target('non-caster')])).toBeNull();
    expect(selectAutomaticAction(hand, [hand], [target('caster', { actions: [MANA_ACTION] })])?.id).toBe('execute_caster');
    expect(isActionUsable(execute, spendActionResources(hand, execute))).toBe(false);
  });

  it('purges buffs, applies resistance loss for its stated duration, and burns mana', () => {
    const blessedUndead = target('blessed-undead', { raceType: 'undead', resistances: { holy: 80 }, effects: [{ id: 'shield', kind: 'buff', amount: 20 }] });
    const exorcism = resolve('empire_inquisition_t3_exorcist', 'holy_strike', { enemies: [blessedUndead] });
    expect(exorcism.changes[0].damage).toBeCloseTo(22.5 * 1.2 * 1.5 * 0.2);
    expect(blessedUndead.effects).toEqual([]);

    for (const [unitId, actionId, duration, count] of [
      ['empire_inquisition_t3_interrogator', 'interrogate', 2, 1],
      ['empire_inquisition_t4_tribunal_head', 'mass_interrogate', 3, 2]
    ]) {
      const enemies = [target(`${unitId}-one`, { threat: 10, resistances: { physical: 80 } }), target(`${unitId}-two`, { position: { row: 0, column: 3 }, resistances: { physical: 80 } }), target(`${unitId}-rear`, { position: { row: 1, column: 2 }, resistances: { physical: 80 } })];
      resolve(unitId, actionId, { enemies });
      const debuffed = enemies.filter((enemy) => enemy.effects.some((effect) => effect.id === actionId && effect.resistanceReduction === 0.3 && effect.duration === duration));
      expect(debuffed).toHaveLength(count);
      expect(calculateDamage({ type: 'physical', rangeType: 'ranged' }, 100, {}, debuffed[0], () => 0.99).amount).toBeCloseTo(50);
    }

    const manaTarget = target('mana-target', { raceType: 'demon', mana: 30 });
    const arch = resolve('empire_inquisition_t4_arch_inquisitor', 'holy_strike', { enemies: [manaTarget] });
    expect(arch.changes[0]).toMatchObject({ damage: 33.8 * 1.25 * 2, manaBurn: 10 });
    expect(manaTarget.mana).toBe(20);
  });

  it('keeps hidden detection and applies every documented fear-aura attack penalty', () => {
    for (const unitId of INQUISITION_IDS.filter((id) => getUnit(id).combat.passives?.length)) {
      expect(getUnit(unitId).combat.passives).toContainEqual(expect.objectContaining({ id: 'detect_hidden' }));
    }

    for (const [unitId, expectedDamage] of [
      ['empire_inquisition_t2_tormentor', 90],
      ['empire_inquisition_t3_grand_inquisitor', 80],
      ['empire_inquisition_t4_supreme_inquisitor', 80]
    ]) {
      const source = inquisitor(unitId);
      const victim = target(`victim-${unitId}`);
      const { enemies } = applyBattleAuras([source], [victim]);
      expect(calculateDamage({ type: 'physical', rangeType: 'ranged' }, 100, enemies[0], target('target'), () => 0.99).amount).toBeCloseTo(expectedDamage);
    }
  });
});
