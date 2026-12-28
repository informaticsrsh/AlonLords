// Battlefield marks are drawn in local unit coordinates. A seek samples the
// same frame without allocating emitters or consuming simulation randomness.
export function memorial(ctx, { x, y, h }, alpha) {
  const size = Math.max(14, Math.min(46, h * 0.21));
  ctx.save();
  ctx.globalAlpha = alpha * 0.85;
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.fillStyle = '#04081294';
  ctx.beginPath();
  ctx.ellipse(0, 0, 0.65, 0.13, 0, 0, Math.PI * 2);
  ctx.fill();
  const rock = ctx.createLinearGradient(0, -1, 0, 0);
  rock.addColorStop(0, '#828692');
  rock.addColorStop(1, '#242833');
  ctx.lineWidth = 0.032;
  ctx.strokeStyle = '#131824';
  ctx.fillStyle = rock;
  ctx.beginPath();
  ctx.moveTo(-0.33, 0);
  ctx.lineTo(-0.3, -0.69);
  ctx.quadraticCurveTo(0, -1.22, 0.3, -0.69);
  ctx.lineTo(0.32, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-0.26, -0.65);
  ctx.quadraticCurveTo(0, -1.13, 0.26, -0.65);
  ctx.moveTo(0, -0.7);
  ctx.lineTo(0, -0.22);
  ctx.moveTo(-0.14, -0.53);
  ctx.lineTo(0.14, -0.53);
  ctx.strokeStyle = '#f9da9d';
  ctx.stroke();
  ctx.restore();
}

export function sigil(ctx, body, t, color) {
  if (t <= 0 || t >= 1) return;
  const { x, y, h } = body,
    r = h * (0.3 + t * 0.19);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.88 * Math.sin(t * Math.PI);
  ctx.translate(x, y);
  ctx.scale(1, 0.26);
  ctx.rotate(t * 1.5);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, r * 0.026);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.14);
    ctx.lineTo(r * 0.12, -r * 0.9);
    ctx.lineTo(0, -r * 0.69);
    ctx.lineTo(-r * 0.12, -r * 0.9);
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();
}

export function cut(ctx, body, u, dir) {
  if (u <= 0 || u >= 1) return;
  ctx.save();
  ctx.translate(body.x, body.y - body.h * 0.56);
  ctx.scale(body.h * dir, body.h);
  ctx.globalAlpha = Math.pow(1 - u, 1.6);
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = '#fff5bf';
  ctx.rotate(u * 0.45);
  ctx.beginPath();
  ctx.moveTo(-0.39, -0.6);
  ctx.quadraticCurveTo(-0.25, -0.18, 0.49, 0.48);
  ctx.quadraticCurveTo(-0.35, -0.18, -0.39, -0.6);
  ctx.fill();
  ctx.restore();
}

export function arc(ctx, from, to, t) {
  if (t <= 0.3 || t >= 0.755) return;
  const end = Math.min(1, (t - 0.3) / 0.22);
  const h = from.h;
  const sx = from.x + from.direction * h * 0.31,
    sy = from.y - h * 0.715;
  const dx = to.x - sx,
    dy = to.y - to.h * 0.56 - sy;
  const span = Math.hypot(dx, dy);
  if (span < 1) return;
  const count = Math.min(42, Math.max(10, Math.ceil(span / (h * 0.16))));
  const phase = Math.floor((Math.min(t, 0.56) - 0.3) * 22);
  const path = [[0, 0]];
  // Work in a local frame along the discharge. The seeded forks stop moving
  // on contact and fade in place so a paused replay can show the whole path.
  for (let i = 1; i <= count; i++) {
    const k = (end * i) / count;
    const offset = i === count ? 0 : 0.066 * Math.sin(i * 7.3 + phase) + 0.052 * Math.cos(i * 2.74 + phase * 4);
    path.push([span * k, h * (offset - 0.115 * Math.sin(k * Math.PI))]);
  }
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(Math.atan2(dy, dx));
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = Math.min(1, (0.755 - t) / 0.143);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const stroke = (width, color) => {
    ctx.lineWidth = Math.max(1, h * width);
    ctx.strokeStyle = color;
    ctx.stroke();
  };
  ctx.beginPath();
  for (let i = 4; i < count - 1; i += 5) {
    const [x, y] = path[i];
    const flip = i % 2 ? -1 : 1;
    ctx.moveTo(x, y);
    ctx.lineTo(x + h * 0.054, y + flip * h * 0.11);
    ctx.lineTo(x + h * 0.18, y + flip * h * 0.09);
    ctx.lineTo(x + h * 0.235, y + flip * h * 0.205);
  }
  stroke(0.024, '#286aff48');
  stroke(0.006, '#a0ddffd7');
  ctx.beginPath();
  ctx.moveTo(0, 0);
  for (const [x, y] of path) ctx.lineTo(x, y);
  stroke(0.075, '#2a7eff26');
  stroke(0.036, '#2687fc66');
  stroke(0.019, '#4faff5bf');
  stroke(0.009, '#e9fdff');
  ctx.restore();
}

export function shield(ctx, guarded, guardian, u) {
  if (u <= 0 || u >= 1) return;
  const { x, y, h, direction } = guarded;
  ctx.save();
  ctx.globalAlpha = Math.sin(u * Math.PI);
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = '#88d8ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(guardian.x, guardian.y - guardian.h * 0.48);
  ctx.quadraticCurveTo(x, Math.min(y, guardian.y) - h, x, y - h * 0.48);
  ctx.stroke();
  ctx.translate(x + direction * h * 0.22, y - h * 0.45);
  ctx.scale(h, h);
  ctx.lineWidth = 0.01;
  ctx.beginPath();
  ctx.moveTo(0, -0.29);
  ctx.lineTo(0.21, -0.2);
  ctx.lineTo(0.2, 0);
  ctx.quadraticCurveTo(0.17, 0.17, 0, 0.28);
  ctx.quadraticCurveTo(-0.17, 0.17, -0.2, 0);
  ctx.lineTo(-0.21, -0.2);
  ctx.closePath();
  ctx.fillStyle = '#4089e77d';
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

// Flight uses the tangent of the projectile path, including for the enemy team.
// The point always leads the shaft, so a descending shot meets its target.
export function arrowhead(ctx, h, color, fire) {
  const length = Math.max(24, h * 0.38);
  ctx.save();
  ctx.scale(length, length);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-1, 0);
  ctx.lineTo(-0.07, 0);
  ctx.strokeStyle = '#361d13';
  ctx.lineWidth = 0.061;
  ctx.stroke();
  ctx.strokeStyle = '#ffe5aa';
  ctx.lineWidth = 0.026;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.strokeStyle = '#371f13';
  ctx.lineWidth = 0.013;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-0.97, 0);
    ctx.lineTo(-1.05, side * 0.065);
    ctx.lineTo(-0.82, side * 0.065);
    ctx.lineTo(-0.73, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0.024, 0);
  ctx.lineTo(-0.183, 0.085);
  ctx.lineTo(-0.142, 0);
  ctx.lineTo(-0.183, -0.085);
  ctx.closePath();
  ctx.fillStyle = '#fffbe1';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0.024, 0);
  ctx.lineTo(-0.183, 0.085);
  ctx.lineTo(-0.142, 0);
  ctx.fillStyle = '#998264';
  ctx.fill();
  if (fire) {
    ctx.globalCompositeOperation = 'lighter';
    const flame = ctx.createLinearGradient(-0.77, 0, 0, 0);
    flame.addColorStop(0, '#ff582700');
    flame.addColorStop(0.75, '#fa6317f0');
    flame.addColorStop(1, '#fff9bf');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(0.025, 0);
    ctx.quadraticCurveTo(-0.15, -0.18, -0.73, -0.11);
    ctx.lineTo(-0.48, 0);
    ctx.lineTo(-0.84, 0.08);
    ctx.quadraticCurveTo(-0.2, 0.15, 0.025, 0);
    ctx.fill();
  }
  ctx.restore();
}

export function footfall(ctx, { x, y, h, direction }, phase) {
  if (phase <= 0 || phase >= 1) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(-direction * h, h);
  ctx.globalAlpha = 0.42 * (1 - phase);
  for (let i = 0; i < 7; i++) {
    const px = (0.25 + 0.067 * i) * phase - 0.08;
    const py = -(0.035 + 0.04 * (i % 3)) * Math.sin(Math.PI * phase);
    const r = (0.035 + 0.015 * (i % 4)) * (1 + phase);
    const fog = ctx.createRadialGradient(px, py, 0, px, py, r);
    fog.addColorStop(0, '#f5d5a2');
    fog.addColorStop(1, '#b3937500');
    ctx.fillStyle = fog;
    ctx.fillRect(px - r, py - r, 2 * r, 2 * r);
  }
  ctx.restore();
}

export function charge(ctx, body, t, returning) {
  if (t <= 0 || t >= 1) return;
  const { x, y, h, direction } = body;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(h * direction * (returning ? -1 : 1), h);
  ctx.globalAlpha = Math.sin(Math.PI * t) ** 2 * (returning ? 0.26 : 0.54);
  const light = ctx.createLinearGradient(-1, 0, -0.16, 0);
  light.addColorStop(0, '#c1ecff00');
  light.addColorStop(0.81, '#ffffed');
  light.addColorStop(1, '#d7deed00');
  ctx.fillStyle = light;
  for (let i = 0; i < 5; i++) {
    const y = -0.16 - 0.12 * i;
    ctx.beginPath();
    ctx.moveTo(-0.12, y - 0.028);
    ctx.lineTo(-1.17 + 0.31 * Math.sin(2.31 * i), y);
    ctx.lineTo(-0.22, y - 0.012);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// A soft, short-lived layer below the actors keeps faces and damage labels clear.
export function spellLight(ctx, { x, y, h }, kind, t, color) {
  if (t <= 0 || t >= 1) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(h, h);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = Math.sin(Math.PI * t);
  if (kind === 'heal' || kind === 'holy' || kind === 'summon') {
    const column = ctx.createLinearGradient(0, 0, 0, -1.55);
    column.addColorStop(0, color + '98');
    column.addColorStop(0.42, color + '3e');
    column.addColorStop(1, color + '00');
    ctx.fillStyle = column;
    for (let j = -3; j <= 3; j++) {
      const left = 0.103 * j,
        width = 0.023 + 0.045 * (Math.abs(j) % 2);
      ctx.fillRect(left - width / 2, 0, width, -1.5 + 0.22 * Math.cos(j + t * 4));
    }
    for (let j = 0; j < 10; j++) {
      const p = (t + j * 0.21) % 1;
      const px = 0.32 * Math.cos(j * 2.4 + p * 0.8),
        py = -p * 1.2;
      const r = 0.022 * Math.sin(Math.PI * p);
      ctx.fillStyle = j % 2 ? color : '#ffffff';
      ctx.beginPath();
      ctx.moveTo(px, py - r * 2);
      ctx.lineTo(px + r, py);
      ctx.lineTo(px, py + r * 2);
      ctx.lineTo(px - r, py);
      ctx.fill();
    }
  } else if (kind === 'poison' || kind === 'fire') {
    const smoke = kind === 'poison';
    for (let i = 0; i < 10; i++) {
      const p = (t + 0.23 * i) % 1;
      const x = (0.22 + 0.19 * p) * Math.sin(2.4 * i + t * 1.4),
        y = -0.12 - 0.75 * p;
      const r = (smoke ? 0.14 : 0.075) * Math.sin(Math.PI * p);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, smoke ? '#b4ef69cd' : '#fff387fd');
      g.addColorStop(0.31, color + '64');
      g.addColorStop(1, color + '00');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }
  ctx.restore();
}
