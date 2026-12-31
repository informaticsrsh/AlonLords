import { amount, unitLine } from './art.js';
import { actionPose, contact, impactTime, pivot, poseHeight, release, shoots } from './motion.js';
import { drawing, prepareSprites } from './sprites.js';

import { arc, arrowhead, charge, cut, footfall, memorial, shield, sigil, spellLight } from './effects.js';

// Bake a small ground silhouette per decoded drawing. On the frozen pass it
// retains its colours as a reflected image, elsewhere only the alpha is used.
function groundImage(bitmap, ice) {
  const sheet = document.createElement('canvas');
  sheet.height = 144;
  sheet.width = Math.max(1, Math.round((sheet.height * bitmap.width) / bitmap.height));
  const ctx = sheet.getContext('2d');
  ctx.drawImage(bitmap, 0, 0, sheet.width, sheet.height);
  ctx.globalCompositeOperation = ice ? 'destination-in' : 'source-in';
  const wash = ctx.createLinearGradient(0, 0, 0, sheet.height);
  wash.addColorStop(0, '#08112100');
  wash.addColorStop(0.32, ice ? '#08112124' : '#0811216a');
  wash.addColorStop(1, '#081121ec');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, sheet.width, sheet.height);
  return { sheet, ice };
}

const projections = new WeakMap();
export function projectBody(ctx, body, projector, stageWidth) {
  const { sheet, ice } = projector;
  const { x, y, h, direction, fade, loss, knock, registration, wide, tall } = body;
  // The backlight is near the centre above the horizon. A moving fighter
  // separates from the projected feet while in the air.
  const slant = ice ? 0 : (x / stageWidth - 0.5) * 0.95;
  const depth = ice ? 0.54 : 0.32;
  ctx.save();
  ctx.translate(x - direction * h * knock, y + loss * h * 0.07 + depth * (body.float ?? 0));
  ctx.globalAlpha = fade * (ice ? 0.285 : 0.46);
  ctx.transform(direction, 0, -slant, -depth, 0, 0);
  if (loss) ctx.rotate(-loss * 0.35);
  ctx.drawImage(sheet, -wide * registration, -tall, wide, tall);
  ctx.restore();
}

export function loadSprites(units, ice = false, onReady) {
  return prepareSprites(
    units,
    async (path, priority) => {
      const image = new window.Image();
      image.fetchPriority = priority;
      image.src = path;
      await image.decode();
      projections.set(image, groundImage(image, ice));
      return image;
    },
    onReady
  );
}

const clamp = t => Math.max(0, Math.min(1, t));
const interval = (t, a, b) => clamp((t - a) / (b - a));
const mix = (x, y, p) => x + (y - x) * p;
const travel = t => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

function shadow(ctx, x, y, h, active) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 0.18);
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, h * 0.55);
  gradient.addColorStop(0, '#030917ec');
  gradient.addColorStop(1, '#03091700');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(0, 0, h * 0.55, 0, Math.PI * 2);
  ctx.fill();
  if (active) {
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffe0a4';
    ctx.beginPath();
    ctx.arc(0, 0, h * 0.35, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function glow(ctx, x, y, size, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, size);
  g.addColorStop(0, '#ffffee');
  g.addColorStop(0.24, color);
  g.addColorStop(1, color + '00');
  ctx.fillStyle = g;
  ctx.fillRect(x - size, y - size, size * 2, size * 2);
}

function trail(ctx, from, to, t, arrow, color, element) {
  const u = interval(t, arrow ? release : 0.31, contact);
  if (u <= 0 || u >= 1) return;
  const sx = from.x + from.direction * from.h * (arrow ? 0.405 : 0.24),
    sy = from.y - from.h * (arrow ? 0.786 : 0.76);
  const tx = to.x,
    ty = to.y - to.h * 0.58;
  const x = mix(sx, tx, u),
    y = mix(sy, ty, u) - Math.sin(u * Math.PI) * from.h * 0.17;
  const theta = Math.atan2(ty - sy - Math.cos(u * Math.PI) * Math.PI * from.h * 0.17, tx - sx);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(theta);
  const length = from.h * 0.45;
  const g = ctx.createLinearGradient(-length, 0, 0, 0);
  g.addColorStop(0, color + '00');
  g.addColorStop(1, color);
  ctx.strokeStyle = g;
  ctx.lineWidth = arrow ? 2 : 7;
  ctx.beginPath();
  ctx.moveTo(-length, 0);
  ctx.lineTo(0, 0);
  ctx.stroke();
  if (arrow) arrowhead(ctx, from.h, color, element === 'fire');
  else {
    glow(ctx, 0, 0, from.h * 0.11, color);
    for (let i = 1; i <= 5; i++) {
      const offset = from.h * 0.045 * Math.sin(i * 7 + u * 17);
      glow(ctx, -i * length * 0.138, offset, from.h * (0.044 - i * 0.006), color);
    }
  }
  ctx.restore();
}

function flash(ctx, { x, y, h }, u, color, healing) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.translate(x, y - h * 0.54);
  ctx.globalAlpha = 1 - u;
  glow(ctx, 0, 0, h * (0.42 - u * 0.19), color);
  for (let i = 0; i < 16; i++) {
    const rad = i * 2.399,
      length = h * (0.25 + (i % 5) * 0.085);
    ctx.save();
    if (healing) ctx.translate(Math.cos(rad) * h * 0.28, h * 0.25 - length * u * 1.4);
    else {
      ctx.rotate(rad);
      ctx.translate(length * u, 0);
    }
    ctx.fillStyle = i % 2 === 0 ? color : '#fff5c2';
    ctx.fillRect(0, 0, (healing ? 4 : length * 0.25) * (1 - u), 2);
    ctx.restore();
  }
  ctx.restore();
}

function label(ctx, label, x, y, size, color = '#fff0cd') {
  ctx.font = '800 ' + size + 'px Manrope, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(3, size * 0.16);
  ctx.strokeStyle = '#111320';
  ctx.strokeText(label, x, y);
  ctx.fillStyle = color;
  ctx.fillText(label, x, y);
}

function meter(ctx, unit, { x, y, h }, active, compact, previousHp, t) {
  const w = Math.min(138, Math.max(compact ? 28 : 42, h * 0.56));
  const top = y + Math.min(12, h * 0.04) + 3;
  const enemy = unit.side === 'enemy';
  const size = Math.max(10, Math.min(14, h * 0.095));
  const health = clamp(unit.hp / unit.maxHp);
  ctx.lineWidth = 1;
  ctx.fillStyle = '#090e1b';
  ctx.fillRect(x - w / 2 - 2, top - 2, w + 4, 9);
  ctx.fillStyle = '#502932';
  ctx.fillRect(x - w / 2, top, w, 5);
  if (previousHp > unit.hp && t < 0.91) {
    const tail = mix(clamp(previousHp / unit.maxHp), health, interval(t, 0.59, 0.91));
    ctx.fillStyle = '#ffc676';
    ctx.fillRect(x - w / 2, top, w * tail, 5);
  }
  ctx.fillStyle = enemy ? '#ff7867' : '#74e7ca';
  ctx.fillRect(x - w / 2, top, w * health, 5);
  ctx.strokeStyle = active ? '#ffdf8d' : enemy ? '#db7a61' : '#a7ccde';
  ctx.strokeRect(x - w / 2 - 2, top - 2, w + 4, 9);
  const hpText = compact ? '' : amount(unit.hp) + ' / ' + amount(unit.maxHp);
  if (hpText) label(ctx, hpText, x, top + size + 9, size);
  if (unit.effects?.length)
    label(
      ctx,
      unit.effects.map(e => (e.kind === 'buff' ? '↑' : e.kind === 'control' ? '×' : '↓')).join(' '),
      x,
      top - 6,
      size + 2,
      '#ffdf8d'
    );
  // Include the number, whose width can exceed a narrow bar on a high-HP unit.
  return {
    x,
    y,
    halfWidth: Math.max(w / 2 + 3, compact ? 0 : hpText.length * size * 0.33),
    bottom: top + (compact ? 9 : size + 14)
  };
}

// When a guardian takes part of a hit, the caption above their number can
// reach the health text of the rank behind them. Shorten the upward drift
// uniformly for the whole popup, including when seeking a paused replay.
function popupBaseline(body, meters, size, value, caption, high, lift) {
  const { x, y, h } = body;
  const halfWidth = size * Math.max(value.length * 0.36, caption.length * 0.2) + 4;
  const block = size + (caption ? Math.max(10, size * 0.6) : 0) + 3;
  let ceiling = 58;
  for (const bar of meters) {
    if (bar.y >= y - h * 0.32 || Math.abs(x - bar.x) > bar.halfWidth + halfWidth) continue;
    ceiling = Math.max(ceiling, bar.bottom + block);
  }
  const start = Math.max(ceiling, y - h * (high ? 1.018 : 0.83) - (body.float ?? 0));
  return start - Math.min(start - ceiling, h * 0.18) * lift;
}

function drawBody(ctx, body) {
  const { x, y, h, direction, bitmap, attacking, loss, knock, fade, registration, wide, tall } = body;
  ctx.save();
  ctx.globalAlpha = fade;
  shadow(ctx, x, y, h, attacking);
  ctx.translate(x - direction * h * knock, y + loss * h * 0.07 - (body.float ?? 0));
  ctx.scale(direction, 1);
  if (loss) ctx.rotate(-loss * 0.35);
  ctx.drawImage(bitmap, -wide * registration, -tall, wide, tall);
  ctx.restore();
}

// Time is passed in by the player. Nothing here owns a timer or advances combat.
export function paint(ctx, width, height, images, layout, before, after, t, reduced, uk, step = 0) {
  ctx.clearRect(0, 0, width, height);
  const decisive = after.events.some(event => event.isCritical || event.type === 'death');
  t = impactTime(t, !reduced && decisive);
  const resolved = t >= contact;
  const frame = resolved ? after : before;
  const actorId = after.actorId;
  const targetId = after.targetId;
  const bodies = [];
  const byId = new Map();
  const compact = layout.density >= 4 || width < 670 || height < 565 || (layout.density >= 3 && height < 880);
  for (const unit of frame.units.values()) {
    const previous = before.units.get(unit.id);
    if (unit.hp <= 0 && (!previous?.hp || t > 0.97)) continue;
    const anchor = layout.anchor(unit, width, height);
    if (previous?.position && resolved && !reduced) {
      const origin = layout.anchor(previous, width, height);
      const u = travel(interval(t, contact, 0.8));
      anchor.x = mix(origin.x, anchor.x, u);
      anchor.y = mix(origin.y, anchor.y, u);
    }
    const body = { ...anchor, unit };
    if (!reduced && unitLine(unit.unitId) === 'cursed')
      body.float = anchor.h * (0.055 + 0.024 * Math.sin((step + t) * 3.1 + anchor.x));
    bodies.push(body);
    byId.set(unit.id, body);
  }
  const actor = byId.get(actorId),
    target = byId.get(targetId);
  const combat = actor && target && actor !== target;
  const melee = combat && after.melee;
  const arrow = actor && shoots(actor.unit.unitId) && after.primary?.type === 'damage';
  const type = after.primary?.type;
  const element = after.primary?.damageType ?? after.action?.type;
  const color =
    type === 'heal'
      ? '#55eca7'
      : type === 'summon'
        ? '#79ebcf'
        : ({ poison: '#9ad859', fire: '#ff813a', lightning: '#74bbff', holy: '#ffde86' }[element] ??
          (melee || arrow ? '#ffc557' : '#74bbff'));
  const spell = actor && !melee && !arrow && after.primary?.actionId;
  let start;
  const advance = interval(t, 0.17, 0.475),
    retreat = interval(t, 0.68, 0.97);
  if (melee && !reduced) {
    start = { ...actor };
    const dash = travel(advance) * (1 - travel(retreat));
    const { bitmap: weapon, pose } = drawing(images, actor.unit.unitId, 2);
    const reach =
      (weapon.width / weapon.height) *
      actor.h *
      poseHeight(actor.unit.unitId, pose) *
      (1 - pivot(actor.unit.unitId, pose)) *
      0.94;
    actor.x = mix(actor.x, target.x - actor.direction * (reach + target.h * 0.055), dash);
    actor.y = mix(actor.y, target.y, dash);
    const lift = unitLine(actor.unit.unitId) === 'knight' ? 0.065 : 0.11;
    actor.float =
      (actor.float ?? 0) + actor.h * lift * (Math.sin(advance * Math.PI) + 0.5 * Math.sin(retreat * Math.PI));
  }
  const u = interval(t, contact, 0.91);
  ctx.save();
  if (!reduced && target && decisive && t > 0.325 && t < 0.91) {
    const { x, y, h } = target;
    const mask = ctx.createRadialGradient(x, y - h * 0.52, h * 0.4, x, y - h * 0.52, h * 2.05);
    mask.addColorStop(0, '#03102400');
    mask.addColorStop(1, '#03102470');
    ctx.globalAlpha = interval(t, 0.325, 0.55) * (1 - interval(t, 0.59, 0.91));
    ctx.fillStyle = mask;
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 1;
  }
  if (!reduced && melee && u > 0 && u < 1)
    ctx.translate(Math.sin(u * 25) * 4 * (1 - u), Math.sin(u * 16) * 2 * (1 - u));
  bodies.sort((a, b) => Number(a === actor) - Number(b === actor) || a.y - b.y);
  for (const body of bodies) {
    const { unit } = body;
    const previous = before.units.get(unit.id);
    const injured = previous && previous.hp > unit.hp;
    const attacking = body === actor && after.primary?.actionId && after.primary?.type !== 'control_skip';
    let pose = 0;
    if (!reduced && attacking) pose = actionPose(unit.unitId, t, melee);
    if (injured && (t < 0.78 || !unit.hp)) pose = 3;
    const loss = !unit.hp ? interval(t, 0.59, 0.97) : 0;
    const dodge = after.events.some(e => e.targetId === unit.id && e.isEvaded);
    const knock = reduced
      ? 0
      : dodge
        ? Math.sin(Math.PI * interval(t, 0.32, 0.8)) * 0.21
        : injured
          ? Math.sin(Math.PI * Math.sqrt(u)) * 0.095
          : 0;
    const fade = loss ? 1 - loss : !previous?.hp && resolved ? interval(t, 0.51, 0.71) : 1;
    const { bitmap, pose: shown } = drawing(images, unit.unitId, pose);
    const tall = body.h * poseHeight(unit.unitId, shown);
    Object.assign(body, {
      bitmap,
      tall,
      wide: (tall * bitmap.width) / bitmap.height,
      registration: pivot(unit.unitId, shown),
      attacking,
      loss: reduced ? 0 : loss,
      knock,
      fade
    });
    const projector = projections.get(bitmap);
    if (projector) projectBody(ctx, body, projector, width);
  }

  for (const marker of frame.tombs) {
    const fresh = resolved && after.events.some(e => e.corpseMarker?.id === marker.id);
    memorial(ctx, layout.anchor(marker, width, height), fresh && !reduced ? interval(t, 0.79, 0.98) : 1);
  }
  if (start) {
    charge(ctx, actor, advance, false);
    charge(ctx, actor, retreat, true);
    footfall(ctx, start, interval(t, 0.17, 0.68));
    footfall(ctx, actor, interval(t, 0.455, 0.72));
  }
  if (!reduced && spell) sigil(ctx, actor, interval(t, 0.03, 0.75), color);
  if (!reduced && actor && after.primary?.actionId) {
    const kind = type === 'heal' || type === 'summon' ? type : element;
    if (kind !== 'physical' && kind !== 'lightning') {
      const lit = new Set();
      for (const event of after.events) {
        const subject = byId.get(event.targetId ?? event.summonId);
        if (!subject || !event.actionId || event.isEvaded || lit.has(subject.unit.id)) continue;
        lit.add(subject.unit.id);
        spellLight(ctx, subject, kind, interval(t, 0.44, 0.99), color);
      }
    }
  }
  const meters = [];
  for (const body of bodies) {
    const { unit } = body;
    drawBody(ctx, body);
    if (unit.hp > 0) {
      // At contact the moving fighter crosses the stationary ranks. Don't
      // put another soldier's health bar through the foreground silhouette.
      const crossing = melee && !reduced && t > 0.25 && t < 0.91;
      const obstructs =
        crossing &&
        body !== actor &&
        body !== target &&
        Math.abs(body.x - actor.x) < actor.h * 0.65 &&
        body.y > actor.y - actor.h - 0.13 * actor.h &&
        body.y < actor.y;
      const overlap = crossing && body === actor && Math.abs(body.x - target.x) < Math.max(48, body.h * 0.67);
      if (!obstructs && !overlap)
        meters.push(
          meter(ctx, unit, body, actor === body, compact, reduced ? null : before.units.get(unit.id)?.hp, t)
        );
    }
  }
  if (!reduced && actor) {
    const seen = new Set();
    for (const event of after.events) {
      const victim = byId.get(event.targetId ?? event.summonId);
      const guardian = byId.get(event.guardianId);
      if (!victim || seen.has(victim.unit.id) || !event.actionId) continue;
      seen.add(victim.unit.id);
      if (guardian) shield(ctx, victim, guardian, u);
      if (melee && !event.isEvaded && event.type === 'damage') cut(ctx, victim, u, actor.direction);
      if (event.type === 'heal' || event.type === 'summon' || event.type === 'buff')
        sigil(ctx, victim, interval(t, 0.31, 0.96), color);
      if (melee || victim === actor) continue;
      if (element === 'lightning') arc(ctx, actor, victim, t);
      else trail(ctx, actor, victim, t, arrow, color, element);
    }
  }
  for (const body of bodies) {
    const { unit, x, h } = body;
    if (!resolved || t >= 0.975) continue;
    const previous = before.units.get(unit.id);
    const delta = unit.hp - (previous?.hp ?? unit.hp);
    const guarding = after.events.some(e => e.guardianId === unit.id);
    const evaded = after.events.some(e => e.targetId === unit.id && e.isEvaded);
    const critical = after.events.some(e => e.targetId === unit.id && e.isCritical);
    const received = after.events.find(e => e.targetId === unit.id && e.actionId);
    if (!delta && !evaded && !received && !(body === target && after.primary?.actionId)) continue;
    if (!reduced && u < 1 && !evaded) flash(ctx, body, u, delta > 0 ? '#51efa8' : color, delta > 0);
    const marker =
      { heal: '+0', damage: '0', buff: '↑', debuff: '↓', control: '×', summon: '✦', reposition: '↔' }[
        received?.type ?? type
      ] ?? '';
    const value = evaded
      ? uk
        ? 'Ухил'
        : 'Evade'
      : delta
        ? (delta > 0 ? '+' : '−') + amount(Math.abs(delta))
        : marker;
    const size = Math.min(47, Math.max(compact ? 15 : 18, h * 0.19));
    const high = layout.density <= 2 && !melee;
    const caption = received?.isImmune ? (uk ? 'Імунітет' : 'Immune')
      : guarding ? (uk ? 'Захист' : 'Guard') : critical ? (uk ? 'Критично' : 'Critical') : '';
    const textY = popupBaseline(body, meters, size, value, caption, high, reduced ? 0 : u);
    ctx.save();
    if (!reduced) ctx.globalAlpha = 1 - interval(t, 0.84, 0.975);
    if (caption) label(ctx, caption, x, textY - size, Math.max(10, size * 0.53), '#ffda77');
    if (value) label(ctx, value, x, textY, size, delta > 0 ? '#92ffe0' : critical ? '#ffda77' : '#fff1db');
    ctx.restore();
  }
  ctx.restore();
  return bodies;
}
