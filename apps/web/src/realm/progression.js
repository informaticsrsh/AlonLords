import {
  evaluateFormula,
  getActionResolveMultiplier,
  getUnit,
  getUnitFinalizeModifiers,
  units
} from '@empire/game-core';

// One graph drives both the family tree and each promotion's equipment.
// The combat catalog is authoritative, including irregularly named tier IDs.
const parentById = new Map();
for (const unit of units) {
  for (const child of unit.combat.evolutions) parentById.set(child, unit.id);
}

export function lineage(id) {
  const chain = [];
  while (id && !chain.includes(id)) {
    chain.unshift(id);
    id = parentById.get(id);
  }
  return chain;
}

export function familyTree(unitId) {
  const nodes = [];
  let leaves = 0,
    columns = 0;
  function visit(id, column, parent) {
    const unit = getUnit(id);
    const node = { id, column, unit, parent };
    columns = Math.max(columns, column + 1);
    nodes.push(node);
    const children = unit.combat.evolutions.map(child => visit(child, column + 1, node));
    node.lane = children.length ? (children[0].lane + children.at(-1).lane) / 2 : leaves++;
    return node;
  }
  visit(lineage(unitId)[0], 0, null);
  for (const node of nodes) {
    node.x = (100 * (node.column + 0.5)) / columns;
    node.y = (100 * (node.lane + 0.5)) / leaves;
  }
  return { nodes, leaves, columns };
}

export function formulaValue(formula, stats) {
  if (!formula) return null;
  return evaluateFormula(formula, stats);
}

// Preview values before target resistance, position bonuses, over-healing
// caps and randomness. Actions with a zero placeholder have a different rule.
export function actionFormula(action, stats, unit) {
  const formula = action.formula;
  if (!formula || (!formula.base && !formula.multiplier)) return null;
  const power = action.effectKind === 'damage' ? getUnitFinalizeModifiers(stats, unit).actionDamageMultiplier : 1;
  const bonus = power * getActionResolveMultiplier(stats, unit, action);
  return { ...formula, resultMultiplier: (formula.resultMultiplier ?? 1) * bonus };
}
export function healthFormula(stats, unit) {
  const formula = unit.combat.hpFormula;
  return {
    ...formula,
    resultMultiplier: (formula.resultMultiplier ?? 1) * getUnitFinalizeModifiers(stats, unit).hpFormulaMultiplier
  };
}
export function abilityValue(action, stats, unit) {
  const display = n => Number(n.toFixed(1));
  if (action.effectKind === 'heal' && (action.healingMaxHpPct || action.id === 'consume_ingredient_heal')) {
    return display((action.healingMaxHpPct ?? 0.4) * 100) + '% HP';
  }
  if (action.effectKind === 'summon' && action.summon?.hpFormula) {
    return display(evaluateFormula(action.summon.hpFormula, stats)) + ' HP';
  }
  if (action.effectKind === 'lordResourceRestore') {
    const amount = Number(String(action.effect).match(/([0-9.]+)\s*crystalVolume/i)?.[1] ?? 0);
    return '+' + display(amount * getActionResolveMultiplier(stats, unit, action));
  }
  const value = formulaValue(actionFormula(action, stats, unit), stats);
  return value ? display(value) : null;
}
