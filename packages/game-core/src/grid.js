export function createGrid({ rows, columns }) {
  return { rows, columns, placements: [] };
}

export function canPlaceUnit(grid, unit, position) {
  const footprint = unit.gridFootprint ?? { rows: 1, columns: 1 };
  const fitsInGrid = position.row >= 0
    && position.column >= 0
    && position.row + footprint.rows <= grid.rows
    && position.column + footprint.columns <= grid.columns;

  if (!fitsInGrid) return false;

  return !grid.placements.some((placement) => {
    const placedFootprint = placement.unit.gridFootprint ?? { rows: 1, columns: 1 };
    const overlapsByRows = position.row < placement.position.row + placedFootprint.rows
      && position.row + footprint.rows > placement.position.row;
    const overlapsByColumns = position.column < placement.position.column + placedFootprint.columns
      && position.column + footprint.columns > placement.position.column;
    return overlapsByRows && overlapsByColumns;
  });
}

export function placeUnit(grid, unit, position) {
  if (!canPlaceUnit(grid, unit, position)) return grid;
  return {
    ...grid,
    placements: [...grid.placements, { unit, position }]
  };
}

export function moveUnit(grid, unit, position) {
  const withoutUnit = {
    ...grid,
    placements: grid.placements.filter((placement) => placement.unit.id !== unit.id)
  };
  return canPlaceUnit(withoutUnit, unit, position) ? placeUnit(withoutUnit, unit, position) : grid;
}

export function battleGrid(actor, units, markers = []) {
  return {
    rows: actor.formationRows ?? 3,
    columns: actor.formationColumns ?? 5,
    placements: [
      ...units.filter(unit => unit.hp > 0 && unit.position).map(unit => ({ unit, position: unit.position })),
      ...markers.map(marker => ({ unit: marker, position: marker.position }))
    ]
  };
}

export function shiftedPosition(target, units, direction) {
  if (!target?.position) return null;
  const position = { ...target.position, row: target.position.row + direction };
  const grid = battleGrid(target, units.filter(unit => unit.id !== target.id));
  return canPlaceUnit(grid, target, position) ? position : null;
}
