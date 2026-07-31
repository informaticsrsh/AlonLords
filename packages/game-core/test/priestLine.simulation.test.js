import { describe, expect, it } from 'vitest';
import { applyActionEffect, calculateDamage, createUnitInstance, getUnit, isActionUsable, selectAutomaticAction, simulateBattle, simulateBattleLab, spendActionResources } from '../src/index.js';

const LORD = { id: 'priest-test-lord', vitality: 0, battlePower: 0, crystalVolume: 100, crystalRegenSpeed: 0 };
const PRIEST_IDS = [
  'empire_priest_t1',
  'empire_priest_t2_healer', 'empire_priest_t2_preacher',
  'empire_priest_t3_high_healer', 'empire_priest_t3_relic_keeper', 'empire_priest_t3_cardinal', 'empire_priest_t3_confessor',
  'empire_priest_t4_faith_defender', 'empire_priest_t4_crystal_keeper', 'empire_priest_t4_patriarch', 'empire_priest_t4_high_confessor'
];

function action(unitId, actionId) {
  return getUnit(unitId).combat.actions.find((candidate) => candidate.id === actionId);
}

function priest(unitId, { id = unitId, position = { row: 1, column: 2 }, ...overrides } = {}) {
  return { ...createUnitInstance(getUnit(unitId), LORD), id, lord: LORD, position, formationColumns: 5, ...overrides };
}

function target(id, { hp = 100, maxHp = 100, position = { row: 0, column: 2 }, effects = [], ...overrides } = {}) {
  return { id, hp, maxHp, position, formationColumns: 5, effects, actions: [], resistances: {}, ...overrides };
}

function resolve(unitId, actionId, { unit = priest(unitId), allies = [unit], enemies = [target('enemy')] } = {}) {
  const candidates = action(unitId, actionId).targetRule.side === 'ally' ? allies : enemies;
  return applyActionEffect(action(unitId, actionId), LORD, candidates, () => 0.99, unit, enemies, allies);
}

function runAction(unitId, actionId) {
  return simulateBattleLab({
    seed: 9,
    maxRounds: 1,
    allies: {
      lord: LORD,
      units: [
        { id: 'actor', unitId, position: { row: 2, column: 2 }, tactics: { actionPriority: [actionId] } },
        { id: 'wounded', unitId: 'empire_infantry_t1', hp: 10, maxHp: 100, position: { row: 1, column: 1 }, overrides: { actions: [] } },
        { id: 'corpse', unitId: 'empire_infantry_t1', hp: 0, maxHp: 100, position: { row: 1, column: 3 }, overrides: { actions: [] } }
      ]
    },
    enemies: { lord: LORD, units: [{ id: 'enemy', unitId: 'necro_zombie_t1_leper', position: { row: 0, column: 2 }, overrides: { actions: [] } }] }
  });
}

describe('priest line — combat simulations', () => {
  it('contains all eleven units and executes every one of its 22 active actions in Battle Lab', () => {
    expect(PRIEST_IDS.map((id) => getUnit(id).line)).toEqual(Array(PRIEST_IDS.length).fill('priest'));
    let actionCount = 0;
    for (const unitId of PRIEST_IDS) {
      for (const documentedAction of getUnit(unitId).combat.actions) {
        actionCount += 1;
        const result = runAction(unitId, documentedAction.id);
        const events = result.battle.events.filter((event) => event.attackerId === 'actor' && event.actionId === documentedAction.id);
        expect(events.length, `${unitId}/${documentedAction.id}`).toBeGreaterThan(0);
        expect(result.battle.allies.concat(result.battle.enemies).every((unit) => Number.isFinite(unit.hp))).toBe(true);
      }
    }
    expect(actionCount).toBe(22);
  });

  it('applies the Acolyte vanguard penalty only without adjacent protection', () => {
    const exposed = resolve('empire_priest_t1', 'staff_hit', { unit: priest('empire_priest_t1', { position: { row: 0, column: 2 } }) });
    const acolyte = priest('empire_priest_t1', { position: { row: 0, column: 2 } });
    const guard = priest('empire_priest_t1', { id: 'guard', position: { row: 0, column: 1 }, actions: [] });
    const protectedHit = resolve('empire_priest_t1', 'staff_hit', { unit: acolyte, allies: [acolyte, guard] });

    expect(exposed.changes[0].damage).toBeCloseTo(5 * 0.75);
    expect(protectedHit.changes[0].damage).toBeCloseTo(5);
  });

  it('heals and cleanses the chosen ally, while adjacent allies receive the documented half effect', () => {
    const healer = priest('empire_priest_t2_healer', { position: { row: 0, column: 0 } });
    const primary = target('primary', { hp: 10, position: { row: 1, column: 2 }, effects: [{ id: 'slow', kind: 'debuff', duration: 2 }] });
    const neighbor = target('neighbor', { hp: 20, position: { row: 1, column: 3 }, effects: [{ id: 'poison', kind: 'debuff', duration: 2 }] });
    const distant = target('distant', { hp: 20, position: { row: 1, column: 4 } });
    const result = resolve('empire_priest_t2_healer', 'heal', { unit: healer, allies: [healer, primary, neighbor, distant] });

    expect(result.changes.map((change) => change.targetId)).toEqual(['primary', 'neighbor']);
    expect(primary.hp).toBeCloseTo(25);
    expect(neighbor.hp).toBeCloseTo(27.5);
    expect(primary.effects).toHaveLength(0);
    expect(neighbor.effects).toHaveLength(0);
  });

  it('heals every eligible ally, revives corpses for the documented amount, and enforces resurrection uses', () => {
    const healer = priest('empire_priest_t3_high_healer', { position: { row: 0, column: 0 } });
    const first = target('first', { hp: 10, effects: [{ id: 'slow', kind: 'debuff', duration: 1 }] });
    const second = target('second', { hp: 20, position: { row: 0, column: 3 }, effects: [{ id: 'burn', kind: 'debuff', duration: 1 }] });
    const mass = resolve('empire_priest_t3_high_healer', 'mass_heal', { unit: healer, allies: [healer, first, second] });
    const corpse = target('corpse', { hp: 0, maxHp: 100, position: { row: 1, column: 2 } });
    const revive = action('empire_priest_t3_high_healer', 'revive');
    const revived = resolve('empire_priest_t3_high_healer', 'revive', { unit: healer, allies: [healer, corpse] });

    expect(mass.changes).toHaveLength(3);
    expect(first.hp).toBeCloseTo(32.5);
    expect(second.hp).toBeCloseTo(42.5);
    expect(first.effects).toHaveLength(0);
    expect(second.effects).toHaveLength(0);
    expect(revived.changes[0]).toMatchObject({ targetId: 'corpse', hpAfter: 50, revived: true });
    expect(isActionUsable(revive, spendActionResources(healer, revive))).toBe(false);
    expect(isActionUsable(action('empire_priest_t4_faith_defender', 'revive'), spendActionResources(priest('empire_priest_t4_faith_defender'), action('empire_priest_t4_faith_defender', 'revive')))).toBe(true);
  });

  it('limits regular healing casts by tier and falls back to another action after the limit', () => {
    const healers = [
      ['empire_priest_t1', 'heal', 6],
      ['empire_priest_t2_healer', 'heal', 10],
      ['empire_priest_t3_high_healer', 'mass_heal', 14],
      ['empire_priest_t4_faith_defender', 'mass_heal', 18]
    ];

    for (const [unitId, actionId, limit] of healers) {
      const heal = action(unitId, actionId);
      let caster = priest(unitId);
      for (let cast = 0; cast < limit; cast += 1) {
        expect(isActionUsable(heal, caster), `${unitId} cast ${cast + 1}`).toBe(true);
        caster = spendActionResources(caster, heal);
      }
      expect(caster.actionUses[heal.id]).toBe(limit);
      expect(isActionUsable(heal, caster), `${unitId} reaches its healing cap`).toBe(false);
    }

    const acolyte = priest('empire_priest_t1', { tactics: { actionPriority: ['heal', 'staff_hit'] }, actionUses: { heal: 6 } });
    const selected = selectAutomaticAction(acolyte, [acolyte, target('wounded', { hp: 10 })], [target('enemy')]);
    expect(selected?.id).toBe('staff_hit');
  });

  it('applies shields to the selected ally and neighbours, with Crystal Keeper reflection', () => {
    const keeper = priest('empire_priest_t4_crystal_keeper', { position: { row: 0, column: 0 } });
    const primary = target('primary', { hp: 10, position: { row: 1, column: 2 } });
    const neighbor = target('neighbor', { hp: 20, position: { row: 1, column: 3 } });
    resolve('empire_priest_t4_crystal_keeper', 'shield', { unit: keeper, allies: [keeper, primary, neighbor] });
    const attacker = target('attacker', { hp: 100, maxHp: 100 });
    const strike = { id: 'strike', type: 'physical', effectKind: 'damage', rangeType: 'ranged', formula: { base: 100, lordStat: 'battlePower', multiplier: 0 }, targetRule: { side: 'enemy', selection: 'nearest', count: 1 } };
    const hit = applyActionEffect(strike, LORD, [primary], () => 0.99, attacker, [primary], []);

    expect(primary.effects.find((effect) => effect.id === 'shield')).toMatchObject({ amount: 33.8, reflectPct: 0.2 });
    expect(neighbor.effects.find((effect) => effect.id === 'shield')).toMatchObject({ amount: 33.8, reflectPct: 0.2 });
    expect(hit.changes[0].reflectedDamage).toBeCloseTo(20);
    expect(attacker.hp).toBeCloseTo(80);
  });

  it('raises battle spirit by each blessing amount and preserves its full-army target rules', () => {
    for (const [unitId, expectedGain] of [['empire_priest_t2_preacher', 5], ['empire_priest_t3_cardinal', 7], ['empire_priest_t4_patriarch', 10]]) {
      const result = runAction(unitId, 'battle_spirit_buff');
      const spirit = result.battle.events.find((event) => event.type === 'battleSpirit' && event.attackerId === 'actor');
      const targets = result.battle.events.filter((event) => event.attackerId === 'actor' && event.actionId === 'battle_spirit_buff' && event.type === 'buff');

      expect(spirit).toMatchObject({ amount: expectedGain, value: 50 + expectedGain });
      expect(targets.length).toBeGreaterThan(1);
    }
  });

  it('gives the Patriarch army-wide 5% attack only above the Battle Spirit threshold', () => {
    const patriarch = priest('empire_priest_t4_patriarch');
    const blessed = target('blessed', { battleSpirit: 81 });
    resolve('empire_priest_t4_patriarch', 'battle_spirit_buff', { unit: patriarch, allies: [patriarch, blessed] });
    const strike = { id: 'strike', type: 'physical' };

    expect(action('empire_priest_t4_patriarch', 'battle_spirit_buff').battleSpiritBonus).toEqual({ attackMultiplier: 0.05, minimumBattleSpirit: 80 });
    expect(calculateDamage(strike, 100, blessed, target('defender'), () => 0.99).amount).toBeCloseTo(105);
    expect(calculateDamage(strike, 100, { ...blessed, battleSpirit: 80 }, target('defender'), () => 0.99).amount).toBeCloseTo(100);
  });

  it('triggers Last Rites after an ally dies, applying resistance and the documented heal', () => {
    const lastRites = getUnit('empire_priest_t4_high_confessor').combat.passives.find((passive) => passive.id === 'last_rites');
    const battle = simulateBattle({
      lord: LORD,
      maxRounds: 1,
      allies: [
        { id: 'fallen', hp: 10, maxHp: 10, attackSpeed: 100, actions: [] },
        { id: 'confessor', hp: 30, maxHp: 100, attackSpeed: 100, lord: LORD, passives: [lastRites], actions: [] }
      ],
      enemies: [{ id: 'executioner', hp: 100, maxHp: 100, attack: 20, attackSpeed: 4 }]
    });
    const confessor = battle.allies.find((unit) => unit.id === 'confessor');

    expect(lastRites.lastRites).toMatchObject({ resistanceBonus: 0.15, resistanceTypes: ['physical', 'holy'], duration: 3 });
    expect(battle.events).toContainEqual(expect.objectContaining({ type: 'lastRites', sourceId: 'confessor', fallenId: 'fallen', amount: 15 }));
    expect(confessor).toMatchObject({ hp: 45 });
    expect(confessor.effects).toContainEqual(expect.objectContaining({ id: 'last_rites', resistanceBonus: 0.15, duration: 2 }));
    expect(calculateDamage({ type: 'physical' }, 100, {}, confessor, () => 0.99).amount).toBeCloseTo(85);
    expect(calculateDamage({ type: 'fire' }, 100, {}, confessor, () => 0.99).amount).toBeCloseTo(100);
  });
});
