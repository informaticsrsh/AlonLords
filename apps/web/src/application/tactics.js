import { tacticsForRank } from '@empire/game-core';

// Read pre-fix promotions without rewriting their saves or old battle receipts.
// Deliberately empty orders and complete player-defined lists are left alone.
export function campaignTactics(member, unit) {
  const saved = member.tactics?.actionPriority;
  if (unit.tier > 1 && Array.isArray(saved) && saved.length) {
    const ids = unit.combat.actions.map(action => action.id);
    if (saved.length !== ids.length || !ids.every(id => saved.includes(id))) {
      return tacticsForRank(unit, member.tactics);
    }
  }
  return member.tactics;
}

const targetPriorityOptions = {
  nearest: 'Найближча доступна',
  lowest_hp: 'Найслабша (найменше HP)',
  highest_threat: 'Найнебезпечніша (загроза)',
  random: 'Випадкова'
};

function movePriorityItem(items, item, direction) {
  const index = items.indexOf(item);
  const nextIndex = index + direction;
  if (index < 0 || nextIndex < 0 || nextIndex >= items.length) return items;
  const next = [...items];
  [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
  return next;
}

function actionPriorityOrder(member, unit) {
  const tactics = campaignTactics(member, unit);
  const saved = Array.isArray(tactics?.actionPriority) ? tactics.actionPriority : [];
  const validSaved = saved.filter((actionId) => unit.combat.actions.some((action) => action.id === actionId));
  return [...validSaved, ...unit.combat.actions.map((action) => action.id).filter((actionId) => !validSaved.includes(actionId))];
}

function actionConditionKind(action) {
  if (action.effectKind === 'heal' && action.targetRule?.selection !== 'corpse_of_dead_ally') return 'allyHealth';
  if (action.effectKind === 'damage') return 'enemyHealth';
  if (['buff', 'debuff', 'control'].includes(action.effectKind) && action.targetRule?.selection !== 'corpse_of_dead_ally') return 'effect';
  return null;
}

function defaultActionRule(action) {
  const conditionKind = actionConditionKind(action);
  return {
    allyHealth: conditionKind === 'allyHealth' ? 'any_below' : 'any',
    healthThreshold: 65,
    enemyHealth: 'any',
    enemyHealthThreshold: 65,
    effectState: conditionKind === 'effect' ? 'missing' : 'any',
    crystal: action.manaCost && action.effectKind !== 'summon' ? 'at_least' : 'enough',
    crystalValue: action.manaCost ?? 0,
    ingredient: action.ingredientCost || action.ingredientAltCast ? 'auto' : 'enough',
    ingredientReserve: 0,
    ingredientHealthThreshold: 35
  };
}

function actionRuleFor(member, action) {
  const rule = { ...defaultActionRule(action), ...(member.tactics?.actionRules?.[action.id] ?? {}) };
  if (action.ingredientAltCast && rule.ingredient === 'enough') rule.ingredient = 'auto';
  return rule;
}

function targetPriorityOrder(member, side) {
  const saved = member.tactics?.targetPriority;
  const validSaved = Array.isArray(saved?.[side]) ? saved[side].filter((priority) => targetPriorityOptions[priority]) : [];
  return [...validSaved, ...Object.keys(targetPriorityOptions).filter((priority) => !validSaved.includes(priority))];
}

function canConfigureTargetsFor(unit, side) {
  return unit.combat.actions.some((action) => action.targetRule?.side === side && !['self', 'corpse_of_dead_ally'].includes(action.targetRule.selection));
}

export { targetPriorityOptions, movePriorityItem, actionPriorityOrder, actionConditionKind, actionRuleFor, targetPriorityOrder, canConfigureTargetsFor };
