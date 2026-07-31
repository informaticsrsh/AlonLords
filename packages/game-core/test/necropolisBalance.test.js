import { describe, expect, it } from 'vitest';
import { getEmpireLeadershipBands, getNecropolisBalanceCriteria, getRecruitmentCost, getUnit, validateNecropolisBalance } from '../src/index.js';

describe('Necropolis balance against the Empire baseline', () => {
  it('derives the leadership benchmark from Empire units', () => {
    expect(getEmpireLeadershipBands()).toEqual({
      1: { min: 2, median: 4, max: 6 },
      2: { min: 4, median: 6, max: 8 },
      3: { min: 6, median: 8, max: 11 },
      4: { min: 8, median: 10, max: 14 }
    });
    expect(getNecropolisBalanceCriteria().maxLeadershipByTier).toEqual({ 1: 8, 2: 10, 3: 13, 4: 16 });
  });

  it('keeps recruitment meaningful without using leadership as its price', () => {
    const skeleton = getUnit('necro_skeleton_t1');
    expect(getRecruitmentCost(skeleton)).toBe(5);
    expect(getRecruitmentCost(skeleton)).toBeGreaterThan(skeleton.combat.leadershipCost);
  });

  it('keeps every Necropolis unit within the Empire-derived budget', () => {
    expect(validateNecropolisBalance().violations).toEqual([]);
  });
});
