// A sidecar for the web player. Never feeds back into the simulation or its RNG.
// A frame covers a whole turn, including secondary targets and any resulting deaths.
export function createPresentation(state) {
  const previous = new Map();
  let offset = 0;
  let previousGraves;
  const frames = [];
  function capture(actorId) {
    const changes = [];
    for (const unit of [...state.allies, ...state.enemies]) {
      const snapshot = {
        id: unit.id,
        hp: unit.hp,
        position: unit.position && { ...unit.position },
        effects: (unit.effects ?? []).map(({ id, kind, duration, stacks }) => ({
          id,
          kind,
          duration,
          ...(stacks > 1 && { stacks })
        }))
      };
      const signature = JSON.stringify(snapshot);
      if (signature !== previous.get(unit.id)) {
        previous.set(unit.id, signature);
        changes.push(snapshot);
      }
    }
    // Tombstones often survive hundreds of turns. Store each arrangement once.
    const graveSignature = JSON.stringify(state.corpseMarkers);
    if (actorId && !changes.length && offset === state.events.length && graveSignature === previousGraves) return;
    const graves =
      graveSignature === previousGraves
        ? undefined
        : state.corpseMarkers.map(({ id, side, position }) => ({ id, side, position: { ...position } }));
    previousGraves = graveSignature;
    frames.push({
      actorId,
      time: state.time,
      round: state.round,
      end: state.events.length,
      changes,
      faith: state.battleSpirit,
      mana: state.allyCrystal.mana,
      enemyMana: state.enemyCrystal.mana,
      ingredients: state.allyCrystal.necromancyIngredients,
      ...(graves && { graves })
    });
    offset = state.events.length;
  }
  capture(null);
  return { frames, capture };
}
