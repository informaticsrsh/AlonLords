import { canPlaceUnit, getUnit } from '@empire/game-core';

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
