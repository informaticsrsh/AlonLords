import { describe, expect, it } from 'vitest';
import {
  createDefaultTactics,
  createRun,
  createUnitInstance,
  evolveUnit,
  getBattleLordStats,
  getRunLord,
  getUnit,
  selectAutomaticAction,
  tacticsForRank,
  units
} from '../src/index.js';
import { actionPriorityOrder, campaignTactics } from '../../../apps/web/src/application/tactics.js';

const run = createRun({ seed: 18704 });
const stats = getBattleLordStats(getRunLord(run));
const memberFor = unit => ({
  unitId: unit.id,
  instanceId: 'one',
  exp: 1000,
  hp: 20,
  position: { row: 0, column: 0 },
  tactics: createDefaultTactics(unit)
});
const promote = (member, targetId) =>
  evolveUnit(
    {
      ...run,
      army: [member],
      gold: 1000,
      necromancyIngredients: 1000
    },
    member.instanceId,
    targetId
  ).army[0];

describe('promoted soldiers use the actions shown in their orders', () => {
  it('migrates every promotion branch without changing experience, reserve or resource rules', () => {
    let count = 0;
    for (const source of units) {
      const member = memberFor(source);
      const before = JSON.stringify(member);
      for (const id of source.combat.evolutions) {
        const promoted = promote(member, id);
        const target = getUnit(id);
        const expected = target.combat.actions.map(action => action.id).sort();
        expect(promoted).toMatchObject({ unitId: id, hp: null, position: null, exp: 0 });
        expect(promoted.tactics.actionPriority.slice().sort(), id).toEqual(expected);
        expect(Object.keys(promoted.tactics.actionRules).sort(), id).toEqual(expected);
        expect(campaignTactics(promoted, target)).toBe(promoted.tactics);
        const legacy = { ...member, unitId: id };
        expect(actionPriorityOrder(legacy, target)).toEqual(promoted.tactics.actionPriority);
        expect(JSON.stringify(member)).toBe(before);
        count++;
      }
    }
    expect(count).toBe(150);
  });

  it('restores renamed attacks in both old saves and fresh promotions', () => {
    const opponent = {
      ...createUnitInstance(getUnit('empire_infantry_t1'), stats),
      id: 'enemy',
      position: { row: 0, column: 0 }
    };
    for (const [source, id, action] of [
      ['empire_archer_t1', 'empire_archer_t2_sniper', 'precise_shot'],
      ['empire_infantry_t1', 'empire_infantry_t2_duelist', 'quick_strike'],
      ['empire_knight_t1', 'empire_knight_t2_heavy_cavalry', 'trample']
    ]) {
      const recruit = memberFor(getUnit(source));
      const unit = getUnit(id);
      const oldSave = { ...recruit, unitId: id };
      const before = JSON.stringify(oldSave);
      const evolved = promote(recruit, id);
      for (const tactics of [evolved.tactics, campaignTactics(oldSave, unit)]) {
        const fighter = {
          ...createUnitInstance(unit, stats),
          id: 'ally',
          tactics,
          position: { row: 0, column: 0 }
        };
        expect(selectAutomaticAction(fighter, [fighter], [opponent], {})?.id).toBe(action);
      }
      expect(JSON.stringify(oldSave)).toBe(before);
    }
  });

  it('retains shared skill rules and target settings while learning a conditional shield', () => {
    const member = memberFor(getUnit('empire_infantry_t1'));
    member.tactics.actionRules.sword_strike.enemyHealthThreshold = 44;
    member.tactics.targetPriority = { enemy: ['highest_threat', 'nearest'] };
    const next = promote(member, 'empire_infantry_t2_vanguard');
    expect(next.tactics.actionPriority).toEqual(['bodyguard_shield', 'sword_strike']);
    expect(next.tactics.actionRules.sword_strike.enemyHealthThreshold).toBe(44);
    expect(next.tactics.actionRules.bodyguard_shield.effectState).toBe('missing');
    expect(next.tactics.targetPriority).toEqual(member.tactics.targetPriority);
  });

  it('respects explicit skill order and leaves intentionally empty orders untouched at battle start', () => {
    const unit = getUnit('empire_infantry_t2_vanguard');
    const tactics = createDefaultTactics(unit);
    tactics.actionPriority.reverse();
    expect(tacticsForRank(unit, tactics)).toEqual(tactics);
    expect(campaignTactics({ tactics }, unit)).toBe(tactics);
    expect(campaignTactics({ tactics: { actionPriority: [] } }, unit)).toEqual({ actionPriority: [] });
  });
});
