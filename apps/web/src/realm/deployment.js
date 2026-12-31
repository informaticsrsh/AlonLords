import { canPlaceUnit, getUnit } from '@empire/game-core';
import { localizeUnit } from '../i18n.js';
import { roman } from './art.js';

// Use the whole garrison, including reserves and casualties. A battle uses
// id for the same soldier that the campaign identifies by instanceId.
export function soldierName(member, roster, base = localizeUnit(getUnit(member.unitId)).name) {
  const peers = roster.filter(other => other.unitId === member.unitId);
  if (peers.length < 2) return base;
  const id = member.instanceId ?? member.id;
  const index = peers.findIndex(other => (other.instanceId ?? other.id) === id);
  return index < 0 ? base : `${base} ${roman(index + 1)}`;
}

export function soldierDefinition(member, roster) {
  const unit = localizeUnit(getUnit(member.unitId));
  return { ...unit, name: soldierName(member, roster, unit.name) };
}

// A large soldier can be placed from either end of its footprint. Return
// the actual anchor expected by moveUnit, or null for a blocked location.
export function deploymentAnchor(grid, member, row, column) {
  if (!member) return null;
  const unit = getUnit(member.unitId);
  const others = { ...grid, placements: grid.placements.filter(p => p.unit.id !== member.instanceId) };
  for (let offset = 0; offset < unit.gridFootprint.rows; offset++) {
    const position = { row: row - offset, column };
    if (canPlaceUnit(others, unit, position)) return position;
  }
  return null;
}
