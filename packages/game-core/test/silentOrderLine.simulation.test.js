import { describe, expect, it } from 'vitest';
import { applyActionEffect, beginTurn, createUnitInstance, getUnit, isActionUsable, selectAutomaticAction, simulateBattleLab, spendActionResources } from '../src/index.js';

const LORD = { id: 'silent-order-test-lord', vitality: 0, battlePower: 0, crystalVolume: 100, crystalRegenSpeed: 0 };
const SILENT_ORDER_IDS = [
  'empire_silent_t1',
  'empire_silent_t2_hammerer', 'empire_silent_t2_undead_slayer',
  'empire_silent_t3_earthquaker', 'empire_silent_t3_unbreakable', 'empire_silent_t3_bone_burner', 'empire_silent_t3_grave_keeper',
  'empire_silent_t4_seismic_breaker', 'empire_silent_t4_wall_of_silence', 'empire_silent_t4_order_bonfire', 'empire_silent_t4_eternal_watcher'
];

function action(unitId, actionId) {
  return getUnit(unitId).combat.actions.find((candidate) => candidate.id === actionId);
}

function silent(unitId, { id = unitId, position = { row: 0, column: 2 }, ...overrides } = {}) {
  return { ...createUnitInstance(getUnit(unitId), LORD), id, lord: LORD, position, formationColumns: 5, ...overrides };
}

function target(id, { hp = 500, maxHp = 500, position = { row: 0, column: 2 }, raceType = 'human', resistances = {}, ...overrides } = {}) {
  return { id, hp, maxHp, position, formationColumns: 5, raceType, resistances, actions: [], effects: [], ...overrides };
}

function resolve(unitId, actionId, { unit = silent(unitId), allies = [unit], enemies = [target('target')], guardians = enemies } = {}) {
  const currentAction = action(unitId, actionId);
  const candidates = currentAction.targetRule.side === 'ally' ? allies : enemies;
  return applyActionEffect(currentAction, LORD, candidates, () => 0.99, unit, guardians, allies);
}

function runAction(unitId, actionId) {
  const currentAction = action(unitId, actionId);
  const enemies = [
    { id: 'enemy-1', unitId: 'necro_zombie_t1_leper', hp: 500, maxHp: 500, position: { row: 0, column: 2 }, overrides: { actions: [] } },
    { id: 'enemy-2', unitId: 'necro_zombie_t1_leper', hp: 500, maxHp: 500, position: { row: 0, column: 3 }, overrides: { actions: [] } },
    { id: 'enemy-rear', unitId: 'necro_zombie_t1_leper', hp: 500, maxHp: 500, position: { row: 1, column: 2 }, overrides: { actions: [] } }
  ];
  if (currentAction.targetRule.selection === 'corpse_of_dead_ally') {
    enemies[0] = { ...enemies[0], id: 'enemy-corpse', hp: 0, maxHp: 500 };
  }
  return simulateBattleLab({
    seed: 17,
    maxRounds: 1,
    allies: { lord: LORD, units: [{ id: 'actor', unitId, position: { row: 0, column: 2 }, tactics: { actionPriority: [actionId] } }] },
    enemies: { lord: LORD, units: enemies }
  }).battle;
}

const enemyStrike = {
  id: 'enemy-strike', type: 'physical', effectKind: 'damage', rangeType: 'melee',
  formula: { base: 100, lordStat: 'battlePower', multiplier: 0 }, targetRule: { side: 'enemy', selection: 'nearest', count: 1 }, cooldown: null, manaCost: null
};

describe('silent order line — combat simulations', () => {
  it('contains all eleven units and runs each of its fifteen active actions in Battle Lab', () => {
    expect(SILENT_ORDER_IDS.map((id) => getUnit(id).line)).toEqual(Array(SILENT_ORDER_IDS.length).fill('silent_order'));
    let actionCount = 0;
    for (const unitId of SILENT_ORDER_IDS) {
      for (const documentedAction of getUnit(unitId).combat.actions) {
        actionCount += 1;
        const battle = runAction(unitId, documentedAction.id);
        const events = battle.events.filter((event) => event.attackerId === 'actor' && event.actionId === documentedAction.id);
        expect(events.length, `${unitId}/${documentedAction.id}`).toBeGreaterThan(0);
        expect(battle.allies.concat(battle.enemies).every((unit) => Number.isFinite(unit.hp) && Number.isFinite(unit.maxHp))).toBe(true);
      }
    }
    expect(actionCount).toBe(15);
  });

  it('applies the documented vanguard armor progression and anti-undead multipliers', () => {
    for (const [unitId, expectedDamage] of [
      ['empire_silent_t1', 65], ['empire_silent_t2_hammerer', 65],
      ['empire_silent_t3_earthquaker', 60], ['empire_silent_t4_seismic_breaker', 55]
    ]) {
      const defender = silent(unitId);
      const hit = applyActionEffect(enemyStrike, LORD, [defender], () => 0.99, target('attacker'), [defender], []).changes[0];
      expect(hit.damage).toBeCloseTo(expectedDamage);
    }

    const human = resolve('empire_silent_t2_undead_slayer', 'holy_smash', { enemies: [target('human')] });
    const undead = resolve('empire_silent_t2_undead_slayer', 'holy_smash', { enemies: [target('undead', { raceType: 'undead' })] });
    expect(human.changes[0].damage).toBeCloseTo(22.5);
    expect(undead.changes[0].damage).toBeCloseTo(45);
    expect(resolve('empire_silent_t1', 'heavy_strike', { enemies: [target('undead', { raceType: 'undead' })] }).changes[0].damage).toBeCloseTo(21);
  });

  it('stuns every hammer target, applies Ground Slam through its documented depth, and keeps Silent Order immune to silence', () => {
    const hammerTargets = [target('one'), target('two', { position: { row: 0, column: 3 } }), target('rear', { position: { row: 1, column: 2 } })];
    const smash = resolve('empire_silent_t2_hammerer', 'hammer_smash', { enemies: hammerTargets });
    // Melee all-in-range covers the accessible front row before it can reach
    // the protected rear target.
    expect(smash.changes).toHaveLength(2);
    expect(hammerTargets.slice(0, 2).every((unit) => unit.effects.some((effect) => effect.id === 'stun' && effect.duration === 1))).toBe(true);
    expect(hammerTargets[2].effects).toHaveLength(0);
    expect(beginTurn(hammerTargets[0]).effects.find((effect) => effect.id === 'stun')).toMatchObject({ duration: 0 });

    const quake = action('empire_silent_t3_earthquaker', 'ground_slam');
    const earthquaker = silent('empire_silent_t3_earthquaker', { mana: 25, manaMax: 25, tactics: { actionPriority: ['ground_slam'] } });
    expect(selectAutomaticAction(earthquaker, [earthquaker], [target('enemy')], earthquaker)?.id).toBe('ground_slam');
    expect(isActionUsable(quake, spendActionResources(earthquaker, quake))).toBe(false);

    const seismicTargets = [
      target('front-primary', { position: { row: 0, column: 2 } }),
      target('front-neighbor', { position: { row: 0, column: 3 } }),
      target('rear', { position: { row: 1, column: 2 } }),
      target('beyond-depth', { position: { row: 2, column: 2 } })
    ];
    const seismic = resolve('empire_silent_t4_seismic_breaker', 'ground_slam', { enemies: seismicTargets });
    expect(seismic.changes.map((change) => change.targetId)).toEqual(['front-primary', 'front-neighbor', 'rear']);
    expect(seismicTargets.slice(0, 3).every((unit) => unit.effects.some((effect) => effect.id === 'stun' && effect.duration === 1))).toBe(true);
    expect(seismicTargets[3].effects).toHaveLength(0);

    const immune = silent('empire_silent_t2_hammerer');
    applyActionEffect({ ...enemyStrike, id: 'silence', effectKind: 'control', control: 'silence', duration: 2 }, LORD, [immune], () => 0.99, target('caster'), [immune], []);
    expect(immune.effects).toHaveLength(0);
  });

  it('redirects and reflects the exact Guardian and heavy-plate shares', () => {
    for (const [unitId, redirectPct, reflectPct, directDamage] of [
      ['empire_silent_t3_unbreakable', 0.35, 0.15, 60],
      ['empire_silent_t4_wall_of_silence', 0.45, 0.2, 55]
    ]) {
      const protectedUnit = target(`protected-${unitId}`, { hp: 100, maxHp: 100 });
      const guardian = silent(unitId, { id: `guardian-${unitId}`, hp: 100, maxHp: 100, position: { row: 0, column: 1 } });
      const attacker = target(`attacker-${unitId}`, { hp: 100, maxHp: 100 });
      const protectedHit = applyActionEffect(enemyStrike, LORD, [protectedUnit], () => 0.99, attacker, [protectedUnit, guardian], []).changes[0];
      const directAttacker = target(`direct-attacker-${unitId}`, { hp: 100, maxHp: 100 });
      const directHit = applyActionEffect(enemyStrike, LORD, [guardian], () => 0.99, directAttacker, [guardian], []).changes[0];

      // Redirect preserves the protected unit's actual incoming damage. A
      // Guardian's own armor and plate reflection apply when it is hit itself.
      expect(protectedHit.redirectedDamage).toBeCloseTo(100 * redirectPct);
      expect(protectedUnit.hp).toBeCloseTo(100 - 100 * (1 - redirectPct));
      expect(guardian.hp).toBeCloseTo(Math.max(0, 100 - 100 * redirectPct - directDamage));
      expect(directHit.damage).toBeCloseTo(directDamage);
      expect(directAttacker.hp).toBeCloseTo(100 - directDamage * reflectPct);
    }
  });

  it('burns for three turns, caps no mechanic prematurely, and spreads Order Bonfire fire on kill', () => {
    const burnerTarget = target('burner-target');
    resolve('empire_silent_t3_bone_burner', 'holy_smash', { enemies: [burnerTarget] });
    expect(burnerTarget.effects.find((effect) => effect.id === 'burn')).toMatchObject({ kind: 'debuff', duration: 3, damagePerTurn: 6 });
    expect(beginTurn(burnerTarget).hp).toBe(burnerTarget.hp - 6);

    const doomed = target('doomed', { hp: 1, maxHp: 100 });
    const neighbor = target('neighbor', { position: { row: 0, column: 1 } });
    resolve('empire_silent_t4_order_bonfire', 'holy_smash', { enemies: [doomed, neighbor] });
    expect(doomed.hp).toBe(0);
    expect(neighbor.effects.find((effect) => effect.id === 'burn')).toMatchObject({ duration: 3, kind: 'debuff' });
  });

  it('seals a corpse or every reachable grave and prevents the sealed corpse from being revived', () => {
    const corpse = target('corpse', { hp: 0, maxHp: 100 });
    resolve('empire_silent_t3_grave_keeper', 'seal_grave', { enemies: [corpse] });
    expect(corpse.effects).toContainEqual(expect.objectContaining({ id: 'no_resurrection', kind: 'debuff' }));

    const row = [target('one'), target('two', { position: { row: 0, column: 3 } }), target('rear', { position: { row: 1, column: 2 } })];
    const seals = resolve('empire_silent_t4_eternal_watcher', 'seal_all_graves', { enemies: row });
    expect(seals.changes).toHaveLength(3);
    expect(row.every((unit) => unit.effects.some((effect) => effect.id === 'no_resurrection'))).toBe(true);

    const revive = action('empire_priest_t3_high_healer', 'revive');
    const priest = { id: 'priest', position: { row: 0, column: 0 }, effects: [] };
    const blocked = applyActionEffect(revive, LORD, [corpse], () => 0.99, priest, [], [priest]);
    expect(blocked.changes[0]).toMatchObject({ hpAfter: 0, revived: false });
  });
});
