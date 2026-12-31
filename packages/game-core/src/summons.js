import { battleGrid, canPlaceUnit } from './grid.js';

export function usableCorpse(unit) {
  return unit.hp <= 0 && !unit.corpseConsumed && !unit.effects?.some(effect => effect.id === 'no_resurrection');
}

const cell = ({ row, column }) => row + ':' + column;

function freePositions(actor, allies, markers = []) {
  const grid = battleGrid(actor, allies, markers);
  const positions = [];
  for (let row = 0; row < grid.rows; row++) {
    for (let column = 0; column < grid.columns; column++) {
      const position = { row, column };
      if (canPlaceUnit(grid, {}, position)) positions.push(position);
    }
  }
  return positions;
}

export function addGraves(state, side, allies, actor, count) {
  if (!count || actor.hp <= 0) return;
  const markers = state.corpseMarkers.filter(marker => marker.side === side);
  const positions = freePositions(actor, allies, markers);
  for (const position of positions.slice(0, count)) {
    actor.gravesCreated = (actor.gravesCreated ?? 0) + 1;
    const suffix = actor.gravesCreated === 1 ? '' : ':' + actor.gravesCreated;
    state.corpseMarkers.push({ id: 'grave:' + actor.id + suffix, side, position });
  }
}

function summonDiscount(actor, allies) {
  if (actor.line !== 'cultist') return 0;
  let discount = 0;
  for (const ally of allies) {
    if (ally.hp <= 0) continue;
    const aura = ally.passives?.find(passive => passive.id === 'corpse_defilement');
    if (!aura?.summonDiscount) continue;
    if (aura.radius != null && (!actor.position || !ally.position ||
      Math.abs(ally.position.row - actor.position.row) + Math.abs(ally.position.column - actor.position.column) > aura.radius)) continue;
    discount = Math.max(discount, aura.summonDiscount);
  }
  return discount;
}

// Choose sources and destinations together, before action priority is applied.
// A death marker represents its body. Only a prepared grave is a second source.
export function prepareSummon(action, actor, allies, resource, battlefield) {
  const active = battlefield?.summonsBySource.get(actor.id)?.size ??
    allies.filter(ally => ally.sourceInstanceId === actor.id && ally.hp > 0).length;
  const limit = (action.maxActiveSummons ?? 1) - active;
  if (limit <= 0) return null;
  const positions = freePositions(actor, allies);
  if (!positions.length) return null;
  const markers = battlefield?.corpseMarkers.filter(marker => marker.side === battlefield.side) ?? [];
  const sources = [
    ...allies.filter(usableCorpse).map(unit => ({ unit, marker: markers.find(marker => marker.fallenId === unit.id) })),
    ...markers.filter(marker => !marker.fallenId).map(marker => ({ marker }))
  ];
  let altCost = 0;
  if (!sources.length) {
    altCost = action.ingredientAltCast?.cost;
    const rule = actor.tactics?.actionRules?.[action.id];
    const reserve = Math.max(0, Number(rule?.ingredientReserve ?? 0));
    if (!altCost || rule?.ingredient === 'disabled' || (resource.necromancyIngredients ?? 0) < altCost + reserve) return null;
    // A single ingredient replaces one missing body, even for a mass summon.
    sources.push({});
  }
  const count = typeof action.targetRule.count === 'number' ? action.targetRule.count : sources.length;
  const placements = sources.slice(0, Math.min(limit, count, positions.length)).map(source => {
    const preferred = source.marker?.position ?? source.unit?.position;
    const index = preferred ? positions.findIndex(position => cell(position) === cell(preferred)) : -1;
    return { ...source, position: positions.splice(Math.max(0, index), 1)[0] };
  });
  const discount = summonDiscount(actor, allies);
  return {
    ...action,
    ...(discount && { manaCost: action.manaCost * (1 - discount) }),
    summonPlan: { placements, altCost }
  };
}
