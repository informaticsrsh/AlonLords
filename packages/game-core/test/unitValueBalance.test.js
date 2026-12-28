import { describe, expect, it } from 'vitest';
import { analyzeUnitValues, getUnit, getUnitBalanceRecommendations, getUnitValueBreakdown, units } from '../src/index.js';

describe('catalogue value balance', () => {
  it('returns an explainable score per leadership point', () => {
    const score = getUnitValueBreakdown(getUnit('empire_archer_t1'));
    expect(score).toMatchObject({
      leadership: 2,
      primaryActionId: 'basic_shot',
      maxHp: 48,
      components: { range: 1.5 }
    });
    expect(score.valuePerLeadership).toBeGreaterThan(0);
  });

  it('benchmarks every tier against its own catalogue median', () => {
    const rows = analyzeUnitValues();
    expect(rows).toHaveLength(units.filter((unit) => unit.combat).length);
    expect(rows.every((row) => Number.isFinite(row.ratioToTierMedian))).toBe(true);
    expect(rows.every((row) => ['healthy', 'underpowered_candidate', 'overpowered_candidate'].includes(row.status))).toBe(true);
  });

  it('turns outliers into proposals rather than mutating their data', () => {
    const proposals = getUnitBalanceRecommendations();
    expect(proposals.length).toBeGreaterThan(0);
    expect(proposals[0]).toMatchObject({ id: expect.any(String), recommendation: expect.any(String) });
  });
});
