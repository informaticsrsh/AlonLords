import { empireUnits, necropolisUnits } from './catalog.js';

/**
 * A neutral profile used for catalogue-level comparisons.  It deliberately
 * has no lord skills: unit value must not be inflated by a particular lord.
 * Change this only when the expected mid-game lord profile changes.
 */
export const BALANCE_REFERENCE_LORD = Object.freeze({
  vitality: 6,
  battlePower: 6,
  crystalRegenSpeed: 6,
  crystalVolume: 40
});

const DAMAGE_TYPE_WEIGHTS = Object.freeze({
  physical: 0.45,
  fire: 0.15,
  holy: 0.15,
  poison: 0.15,
  lightning: 0.1
});

const BASE_ACTION_SPEED = 4;

const BALANCE_BANDS = Object.freeze({
  // A static score is intentionally a coarse filter.  Only a 30% deficit or
  // 40% surplus becomes a candidate; narrower differences belong in Battle
  // Lab, where formation and tactics are represented.
  underpowered: 0.7,
  healthyHigh: 1.4
});

function median(values) {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function evaluateUnitFormula(formula, lord) {
  if (!formula) return 0;
  return (formula.base ?? 0) + (formula.multiplier ?? 0) * (lord[formula.lordStat] ?? 0);
}

function defaultDamageAction(unit) {
  const actions = unit.combat?.actions ?? [];
  // This mirrors the untuned automatic-action preference: ranged damage is
  // used first, then any damage action.  Conditional finishers and spells are
  // accounted for as utility, rather than pretending they fire every round.
  return actions.find((action) => action.effectKind === 'damage' && action.rangeType === 'ranged')
    ?? actions.find((action) => action.effectKind === 'damage')
    ?? null;
}

function expectedTargetCount(action) {
  if (!action) return 0;
  if (typeof action.targetRule?.count === 'number' && action.targetRule.count > 1) return action.targetRule.count;
  if (action.targetRule?.selection === 'all_in_range') return 2;
  if (action.includeTargetNeighbors || action.splashRadius) return 1.5;
  return 1;
}

function passiveUtility(unit) {
  return (unit.combat?.passives ?? []).reduce((total, passive) => {
    const text = passive.effect ?? '';
    const percent = Number(text.match(/([0-9.]+)\s*%/)?.[1] ?? 0) / 100;
    if (passive.id === 'guardian') return total + 3 + percent * 8;
    if (passive.id === 'bastion_aura' || passive.id === 'banner_aura' || passive.id === 'fear_aura') return total + 2 + percent * 10;
    if (passive.id === 'counter_attack' || passive.id === 'reflect') return total + 2 + percent * 8;
    if (passive.id === 'steady_regen') return total + 1 + percent * 12;
    if (passive.id === 'hard_to_hit') return total + 1 + percent * 5;
    if (passive.id === 'lone_duel') return total + 1 + percent * 4;
    return total;
  }, 0);
}

function secondaryActionUtility(unit, primaryAction, lord) {
  const primaryDamage = evaluateUnitFormula(primaryAction?.formula, lord);
  return (unit.combat?.actions ?? []).reduce((total, action) => {
    if (action === primaryAction) return total;
    const frequency = typeof action.cooldown === 'number' ? 1 / (action.cooldown + 1) : 0.35;
    const amount = evaluateUnitFormula(action.formula, lord) * frequency;
    if (action.effectKind === 'damage') {
      // A finisher can be numerically huge, but only acts below a health or
      // race threshold.  Cap its static contribution to a fraction of the
      // ordinary attack; Battle Lab measures its real execute frequency.
      const damageValue = amount * expectedTargetCount(action);
      const conditionalValue = action.condition
        ? Math.min(damageValue * 0.05, primaryDamage * 0.75)
        : damageValue * 0.2;
      return total + conditionalValue;
    }
    if (action.effectKind === 'heal') return total + amount * expectedTargetCount(action) * 0.15;
    if (['control', 'debuff', 'buff'].includes(action.effectKind)) return total + 2 * frequency;
    if (action.effectKind === 'summon') return total + 2 * frequency;
    return total;
  }, 0);
}

function actionUtility(action) {
  if (!action) return 0;
  let utility = 0;
  if (action.onHitDebuff) utility += 1.5;
  if (action.onHitControl || action.control) utility += 3;
  if (action.ignoreResistancePct) utility += action.ignoreResistancePct * 2;
  if (action.lifestealPct) utility += action.lifestealPct * 3;
  if (action.onKillSpread) utility += 1.5;
  return utility;
}

/**
 * Returns an explainable, static pre-screening value for one unit.  This is
 * not a replacement for Battle Lab simulations: it makes comparable the HP,
 * default attack, footprint, resistances and implemented utility before a
 * designer invests in a test matrix.
 */
export function getUnitValueBreakdown(unit, { lord = BALANCE_REFERENCE_LORD } = {}) {
  if (!unit?.combat) throw new Error('A combat unit is required to calculate balance value.');
  const primaryAction = defaultDamageAction(unit);
  const maxHp = evaluateUnitFormula(unit.combat.hpFormula, lord);
  const weightedResistance = Object.entries(DAMAGE_TYPE_WEIGHTS).reduce((total, [type, weight]) => {
    const value = Number(unit.combat.resistances?.[type] ?? 0) / 100;
    return total + Math.max(-0.5, Math.min(0.75, value)) * weight;
  }, 0);
  const effectiveHp = maxHp / Math.max(0.25, 1 - weightedResistance);
  const primaryDamage = evaluateUnitFormula(primaryAction?.formula, lord) * (primaryAction?.formula?.resultMultiplier ?? 1);
  // attackSpeed is the time between actions. A lower interval means more
  // actions over the same battle time, matching the combat scheduler.
  const actionSpeed = Math.max(0.1, Number(unit.combat.attackSpeed) || BASE_ACTION_SPEED);
  const actionFrequency = BASE_ACTION_SPEED / actionSpeed;
  const criticalMultiplier = 1 + Math.max(0, primaryAction?.critChanceBonus ?? 0);
  const penetrationMultiplier = 1 + Math.max(0, primaryAction?.ignoreResistancePct ?? 0) * 0.25;
  const expectedDamage = primaryDamage * expectedTargetCount(primaryAction) * criticalMultiplier * penetrationMultiplier * actionFrequency;
  const footprint = (unit.gridFootprint?.rows ?? 1) * (unit.gridFootprint?.columns ?? 1);
  const durability = effectiveHp / 10;
  const offense = expectedDamage / 2;
  const utility = actionUtility(primaryAction) + passiveUtility(unit) + secondaryActionUtility(unit, primaryAction, lord);
  const range = primaryAction?.rangeType === 'ranged' ? 1.5 : 0;
  const spacePenalty = Math.max(0, footprint - 1) * 1.5;
  const rawValue = Math.max(0, durability + offense + utility + range - spacePenalty);
  const leadership = unit.combat.leadershipCost;
  return {
    id: unit.id,
    tier: unit.tier,
    leadership,
    primaryActionId: primaryAction?.id ?? null,
    actionSpeed,
    actionFrequency,
    maxHp,
    weightedResistance,
    effectiveHp,
    expectedDamage,
    components: { durability, offense, utility, range, actionFrequency, spacePenalty },
    rawValue,
    valuePerLeadership: rawValue / leadership
  };
}

/** Compare each combat unit to the median value-per-leadership of its tier. */
export function analyzeUnitValues({ unitList = [...empireUnits, ...necropolisUnits], lord = BALANCE_REFERENCE_LORD } = {}) {
  const rows = unitList.filter((unit) => unit.combat).map((unit) => ({ unit, ...getUnitValueBreakdown(unit, { lord }) }));
  const tierMedians = Object.fromEntries([1, 2, 3, 4].map((tier) => {
    const values = rows.filter((row) => row.tier === tier).map((row) => row.valuePerLeadership);
    return [tier, median(values)];
  }));
  return rows.map((row) => {
    const ratioToTierMedian = row.valuePerLeadership / tierMedians[row.tier];
    const status = ratioToTierMedian < BALANCE_BANDS.underpowered
      ? 'underpowered_candidate'
      : ratioToTierMedian > BALANCE_BANDS.healthyHigh
        ? 'overpowered_candidate'
        : 'healthy';
    return { ...row, tierMedianValuePerLeadership: tierMedians[row.tier], ratioToTierMedian, status };
  });
}

/**
 * Short, data-backed leads for a designer.  They are deliberately proposals,
 * not automatic stat edits: every candidate must still pass Battle Lab tests.
 */
export function getUnitBalanceRecommendations(options = {}) {
  return analyzeUnitValues(options)
    .filter((row) => row.status !== 'healthy')
    .sort((left, right) => Math.abs(right.ratioToTierMedian - 1) - Math.abs(left.ratioToTierMedian - 1))
    .map((row) => {
      const dominant = row.components.offense >= row.components.durability ? 'offense' : 'durability';
      const leadershipAtMedian = Math.max(1, Math.ceil(row.rawValue / row.tierMedianValuePerLeadership));
      const focus = dominant === 'offense' ? "the default attack's formula/area" : 'HP, resistance, or defensive utility';
      const step = Math.min(2, Math.max(1, Math.abs(leadershipAtMedian - row.leadership)));
      const proposedLeadership = row.status === 'overpowered_candidate'
        ? row.leadership + step
        : Math.max(1, row.leadership - step);
      const change = row.status === 'overpowered_candidate'
        ? `test leadership ${row.leadership} → ${proposedLeadership}; if that hurts the role, tune ${focus} in Battle Lab instead`
        : proposedLeadership < row.leadership
          ? `test leadership ${row.leadership} → ${proposedLeadership}; otherwise strengthen ${focus} in Battle Lab`
          : `keep leadership ${row.leadership} and strengthen ${focus} in Battle Lab`;
      return { id: row.id, tier: row.tier, status: row.status, ratioToTierMedian: row.ratioToTierMedian, recommendation: change };
    });
}

/**
 * The Empire is the reference faction for army capacity.  Its per-tier
 * leadership range is calculated from the catalog rather than copied into
 * a constant, so a future Empire rebalance updates this benchmark as well.
 */
export function getEmpireLeadershipBands() {
  return Object.fromEntries([1, 2, 3, 4].map((tier) => {
    const costs = empireUnits
      .filter((unit) => unit.tier === tier)
      .map((unit) => unit.combat.leadershipCost);
    return [tier, {
      min: Math.min(...costs),
      median: median(costs),
      max: Math.max(...costs)
    }];
  }));
}

/**
 * Balance rules for Necropolis:
 * - elite undead may exceed the Empire's same-tier ceiling by at most two
 *   leadership points, preventing a single evolved unit from blocking a
 *   normal-size formation;
 * - tier-one recruitment is at least the Empire T1 median (4), and at least
 *   1.5x its leadership.  This preserves cheap fielding for hordes while
 *   making the necromancy resource a meaningful acquisition constraint.
 */
export function getNecropolisBalanceCriteria() {
  const empireLeadership = getEmpireLeadershipBands();
  return {
    empireLeadership,
    maxLeadershipByTier: Object.fromEntries(Object.entries(empireLeadership)
      .map(([tier, band]) => [tier, band.max + 2])),
    tierOneMinimumRecruitmentCost: Math.ceil(empireLeadership[1].median),
    tierOneRecruitmentLeadershipMultiplier: 1.5
  };
}

export function getRecruitmentCost(unit) {
  return unit?.combat?.recruitmentCost ?? unit?.combat?.leadershipCost ?? Infinity;
}

export function validateNecropolisBalance() {
  const criteria = getNecropolisBalanceCriteria();
  const violations = [];

  for (const unit of necropolisUnits) {
    const leadershipCeiling = criteria.maxLeadershipByTier[unit.tier];
    if (unit.combat.leadershipCost > leadershipCeiling) {
      violations.push(`${unit.id}: leadership ${unit.combat.leadershipCost} exceeds tier-${unit.tier} ceiling ${leadershipCeiling}`);
    }

    if (unit.tier !== 1) continue;
    const minimumCost = Math.max(
      criteria.tierOneMinimumRecruitmentCost,
      Math.ceil(unit.combat.leadershipCost * criteria.tierOneRecruitmentLeadershipMultiplier)
    );
    if (getRecruitmentCost(unit) < minimumCost) {
      violations.push(`${unit.id}: recruitment cost ${getRecruitmentCost(unit)} is below minimum ${minimumCost}`);
    }
  }

  return { criteria, violations };
}
