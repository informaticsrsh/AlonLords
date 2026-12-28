// The battlefield, hit regions and scenery all use this same projection.
// Framing is sampled from the replay, independent of elapsed wall time.
const wide = { zoom: 1, x: 0, y: 0 };
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));

function offset(a, b, zoom, size, low, high) {
  const centre = (low + high - zoom * (a + b)) / 2;
  // Never pan past a painted edge or push a participant under the HUD.
  return clamp(clamp(centre, low - zoom * a, high - zoom * b), size * (1 - zoom), 0);
}

export function cameraViews(frames, layout, width, height) {
  const portrait = width < height;
  const depth = layout.density;
  const preferred = 1 + (portrait ? 0.105 : depth === 1 ? 0.115 : depth === 2 ? 0.14 : depth === 3 ? 0.22 : 0.32);
  const top = height * (height < 500 ? 0.2 : 0.24);
  const ceiling = height * (height < 500 ? 0.196 : depth >= 3 ? 0.221 : 0.248);
  const bottom = height * (height < 500 || (width < 761 && height < 710) ? 0.817 : 0.862);
  return frames.map((frame, i) => {
    if (!i || !frame.actorId) return wide;
    const actor = frame.units.get(frame.actorId);
    if (!actor) return wide;
    // On contact a melee fighter is beside the victim. Ranged attacks need
    // both participants and the entire projectile path inside the visible area.
    const ids = new Set();
    for (const e of frame.events)
      for (const id of [e.targetId, e.guardianId, e.summonId]) {
        if (frame.units.has(id)) ids.add(id);
      }
    if (!ids.size || !frame.melee) ids.add(frame.actorId);
    let left = width,
      right = 0,
      head = height,
      ground = 0;
    for (const id of ids) {
      const { x, y, h } = layout.anchor(frame.units.get(id), width, height);
      left = Math.min(left, x - h * 0.43);
      right = Math.max(right, x + h * 0.43);
      head = Math.min(head, y - h * 1.06);
      ground = Math.max(ground, y + Math.min(29, h * 0.16));
    }
    // Keep even the outer soldiers and their meters on-screen. The camera
    // may crop unused floor and sky, but must not hide a selectable unit.
    let outerLeft = left,
      outerRight = right,
      near = ground,
      far = head;
    for (const unit of frame.units.values())
      if (unit.hp > 0) {
        const { x, y, h } = layout.anchor(unit, width, height);
        outerLeft = Math.min(outerLeft, x - h * 0.39);
        outerRight = Math.max(outerRight, x + h * 0.39);
        near = Math.max(near, y + Math.min(31, h * 0.17));
        far = Math.min(far, y - h);
      }
    const zoom = Math.max(
      1,
      Math.min(
        preferred,
        (bottom - top) / (ground - head),
        (width * 0.97) / (outerRight - outerLeft),
        (bottom - ceiling) / (near - far)
      )
    );
    if (zoom <= 1) return wide;
    return {
      zoom,
      x: clamp(
        offset(left, right, zoom, width, 0.015 * width, 0.985 * width),
        Math.min(0, 0.015 * width - zoom * outerLeft),
        Math.max(width * (1 - zoom), width * 0.985 - zoom * outerRight)
      ),
      y: clamp(
        offset(head, ground, zoom, height, top, bottom),
        Math.min(0, ceiling - zoom * far),
        Math.max(height * (1 - zoom), bottom - zoom * near)
      )
    };
  });
}

export function cameraAt(views, index, t) {
  if (!views) return wide;
  if (t >= 0.38 && t <= 0.72) return views[index];
  const approach = t < 0.38;
  const from = views[approach ? index - 1 : index] ?? wide;
  const to = views[approach ? index : index + 1] ?? wide;
  const p = (approach ? t + 0.28 : t - 0.72) / 0.66;
  const blend = p * p * (3 - 2 * p);
  const mix = (a, b) => a + (b - a) * blend;
  return { zoom: mix(from.zoom, to.zoom), x: mix(from.x, to.x), y: mix(from.y, to.y) };
}
