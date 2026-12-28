import { actorArt } from './art.js';
import { poses, spritePoses } from './motion.js';

// Submit the standing drawings together, before the less urgent poses.
// A summon can share its artwork with a regular combatant on either side.
export async function prepareSprites(units, decode, onReady) {
  const casts = new Map();
  for (const { unitId } of units) {
    const ready = actorArt(unitId);
    if (!casts.has(ready))
      casts.set(
        ready,
        spritePoses(unitId).map(pose => actorArt(unitId, pose))
      );
  }
  const images = new Map();
  async function request(path, priority) {
    try {
      images.set(path, await decode(path, priority));
    } catch {
      // Resolve missing poses by their actual registration, never by stretching
      // a different picture to the shape of a missing sword swing.
    }
  }
  const standing = [...casts.keys()].map(path => request(path, 'high'));
  const actions = [...casts.values()].flatMap(paths => paths.slice(1).map(path => request(path, 'auto')));
  await Promise.all(standing);
  if ([...casts.keys()].every(path => images.has(path))) {
    // The canvas can use poses as they arrive. A new snapshot on completion
    // also refreshes a paused frame without restarting its playback.
    onReady?.(images);
  }
  await Promise.all(actions);
  for (const [ready, paths] of casts) {
    if (!paths.some(path => images.has(path))) throw new Error('No drawing available for ' + ready);
  }
  return new Map(images);
}

export function drawing(images, id, requested) {
  const bitmap = images.get(actorArt(id, poses[requested]));
  if (bitmap) return { bitmap, pose: requested };
  for (const [pose, name] of spritePoses(id).entries()) {
    const substitute = images.get(actorArt(id, name));
    if (substitute) return { bitmap: substitute, pose };
  }
  throw new Error('No drawing available for ' + id);
}
