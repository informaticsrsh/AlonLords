import { getUnit } from '@empire/game-core';
import { localizeUnit } from '../i18n.js';
import { summonName, unitLine } from './art.js';
import { soldierName } from './deployment.js';

export function definition(unit, uk) {
  const source = getUnit(unit.unitId);
  return source ? localizeUnit(source) : { ...unit, id: unit.unitId, name: summonName(unit.unitId, uk), tier: 1 };
}

// The roster order at the end of a battle also covers later summons. Use
// the same names when seeking backwards, in the log and in the final report.
export function battleDefinition(unit, uk, army, garrison) {
  const info = definition(unit, uk);
  const roster = garrison && !unit.unitId.startsWith('summon:') ? garrison : army;
  return { ...info, name: soldierName(unit, roster, info.name) };
}

const key = ({ row, column }) => row + ':' + column;
const sorted = set => [...set].sort((a, b) => a - b);

// A stable stage for the entire playback. Empty outer lanes are cropped, never fed
// back to targeting. A knight stands halfway between its two occupied ranks.
export function stageLayout(frames) {
  const sides = {};
  for (const side of ['ally', 'enemy']) {
    const ranks = new Set(),
      lanes = new Set();
    for (const frame of frames)
      for (const unit of frame.units.values()) {
        if (unit.side !== side || !unit.position) continue;
        const depth = getUnit(unit.unitId)?.gridFootprint?.rows ?? 1;
        for (let i = 0; i < depth; i++) ranks.add(unit.position.row + i);
        lanes.add(unit.position.column);
      }
    sides[side] = { ranks: sorted(ranks), lanes: sorted(lanes) };
  }
  const density = Math.max(1, sides.ally.lanes.length, sides.enemy.lanes.length);
  // Keep the near rank above the transport and leave room under each figure
  // for its health meter. For crowded fields the camera tilts toward the floor.
  const scale = [0, 0.39, 0.221, 0.143, 0.111, 0.089][Math.min(density, 5)];
  function anchor(unit, width, height) {
    const { ranks, lanes } = sides[unit.side];
    const direction = unit.side === 'ally' ? 1 : -1;
    const position = unit.position ?? { row: 0, column: 0 };
    const lane = lanes.indexOf(position.column);
    const row = ranks.indexOf(position.row);
    // Unused graves outside the cropped formation need separate positions,
    // without stretching the active lanes or shrinking every soldier.
    if (lane < 0 || row < 0)
      return {
        x: width * (0.5 - direction * (0.024 + 0.036 * position.row)),
        y: height * (0.42 + 0.08 * position.column),
        h: Math.min(height * scale, width * 0.15, height * 0.16),
        direction
      };
    const depth = getUnit(unit.unitId)?.gridFootprint?.rows ?? 1;
    // Leave room between adjacent bases for their meters. A mounted unit
    // spans two ranks. The less crowded army can use the spare vertical room.
    const mounted = depth > 1 && getUnit(unit.unitId)?.tier > 1;
    const creature = unitLine(unit.unitId) === 'rats' ? 0.49 : mounted ? (lanes.length <= 2 ? 1.19 : 1.1) : 1;
    const size = creature * (1 + Math.min(2, density - lanes.length) * 0.14);
    const rank = row + (depth - 1) / 2;
    const z = lanes.length <= 1 ? 0 : lane / (lanes.length - 1) - 0.5;
    const distance = ranks.length <= 1 ? 0.235 : 0.119 + (rank * 0.245) / (ranks.length - 1);
    const portrait = width < height;
    const span = [0, 0, portrait ? 0.19 : 0.27, 0.365, 0.431, 0.464][Math.min(5, lanes.length)];
    const bottom = height < 520 || (width < 761 && height < 710) ? 0.766 : 0.805;
    const baseline = lanes.length === 1 ? (density === 1 ? bottom - 0.045 : bottom - 0.131) : bottom - span / 2;
    return {
      x: width * (0.5 - direction * (distance + z * 0.048)),
      y: height * (baseline + z * span),
      h:
        Math.min(height * scale, width * [0.32, 0.32, 0.23, 0.143][Math.min(ranks.length, 3)]) *
        (1 + z * 0.064) *
        size,
      direction
    };
  }
  return { density, anchor };
}

const validPosition = p =>
  Number.isInteger(p?.row) &&
  Number.isInteger(p?.column) &&
  p.row >= 0 &&
  p.column >= 0 &&
  p.row < 3 &&
  p.column < 5;
const validEffect = e =>
  typeof e?.kind === 'string' &&
  typeof e.id === 'string' &&
  (e.duration == null || Number.isFinite(e.duration)) &&
  (e.stacks == null || Number.isFinite(e.stacks));

// Recordings predate the scene player. Treat turn data as optional, even on
// a new save, so an unreadable animation cannot strand a committed result.
export function validPresentation({ battle, initialAllies, initialEnemies }) {
  const frames = battle.presentation;
  if (!Array.isArray(frames) || !frames.length || frames[0]?.end !== 0 || frames[0]?.actorId !== null)
    return false;
  const limits = new Map([...initialAllies, ...initialEnemies].map(u => [u.id, u.maxHp]));
  let offset = 0;
  for (const source of frames) {
    if (
      !source ||
      !Number.isInteger(source.end) ||
      source.end < offset ||
      source.end > battle.events.length ||
      !Number.isInteger(source.round) ||
      source.round < 0 ||
      !Array.isArray(source.changes) ||
      ![source.faith, source.mana, source.enemyMana, source.ingredients].every(Number.isFinite)
    )
      return false;
    if (source.actorId !== null && !limits.has(source.actorId)) return false;
    for (; offset < source.end; offset++) {
      const event = battle.events[offset];
      if (event.summon) limits.set(event.summon.id, event.summon.maxHp);
    }
    if (
      !source.changes.every(
        c =>
          c &&
          limits.has(c.id) &&
          Number.isFinite(c.hp) &&
          c.hp >= 0 &&
          c.hp <= limits.get(c.id) &&
          (!c.position || validPosition(c.position)) &&
          Array.isArray(c.effects) &&
          c.effects.every(validEffect)
      )
    )
      return false;
    if (
      source.graves !== undefined &&
      (!Array.isArray(source.graves) ||
        !source.graves.every(
          g => g && typeof g.id === 'string' && ['ally', 'enemy'].includes(g.side) && validPosition(g.position)
        ))
    )
      return false;
  }
  return offset === battle.events.length;
}

function legacyFrames(battle) {
  const frames = [{ end: 0, changes: [], faith: 50, round: 1 }];
  battle.events.forEach((event, i) => {
    const changes = [];
    if (event.targetId && event.hpAfter != null)
      changes.push({
        id: event.targetId,
        hp: event.hpAfter,
        effects: event.effectsAfter ?? [],
        ...(event.positionAfter && { position: event.positionAfter })
      });
    if (event.type === 'death') changes.push({ id: event.unitId, hp: 0 });
    if (event.attackerId && event.attackerEffectsAfter)
      changes.push({ id: event.attackerId, effects: event.attackerEffectsAfter });
    if (event.type === 'control_skip' && event.effectsAfter)
      changes.push({ id: event.unitId, effects: event.effectsAfter });
    const faith = ['faith', 'battleSpirit'].includes(event.type) ? event.value : frames.at(-1).faith;
    frames.push({
      end: i + 1,
      actorId: event.attackerId ?? event.unitId ?? event.sourceId,
      changes,
      faith,
      round: event.round
    });
  });
  return frames;
}

export function buildTimeline(replay, uk, garrison) {
  const { battle, initialAllies, initialEnemies } = replay;
  const detailed = validPresentation(replay);
  const sources = detailed ? battle.presentation : legacyFrames(battle);
  const units = new Map();
  const add = (unit, side) => {
    const info = side === 'ally'
      ? battleDefinition(unit, uk, battle.allies, garrison)
      : battleDefinition(unit, uk, battle.enemies);
    units.set(unit.id, { ...unit, side, definition: info });
  };
  initialAllies.forEach(unit => add(unit, 'ally'));
  initialEnemies.forEach(unit => add(unit, 'enemy'));
  let start = 0,
    graves = [];
  const frames = sources.map(source => {
    const events = battle.events.slice(start, source.end);
    start = source.end;
    graves = source.graves ?? graves;
    for (const event of events) {
      if (event.summon) add(event.summon, event.side === 'enemy' ? 'enemy' : 'ally');
      if (!detailed && event.corpseMarker && ['ally', 'enemy'].includes(event.corpseMarker.side))
        graves = [...graves, event.corpseMarker];
    }
    for (const { id, hp, position, effects } of source.changes) {
      const old = units.get(id);
      if (old)
        units.set(id, {
          ...old,
          hp: hp ?? old.hp,
          position: position ?? old.position,
          effects: effects ?? old.effects
        });
    }
    const primary = events.find(e => e.actionId) ?? events[0];
    const actor = units.get(source.actorId);
    const targetId = primary?.targetId ?? primary?.summonId ?? primary?.unitId;
    const action = actor?.definition.combat?.actions.find(a => a.id === primary?.actionId);
    return {
      ...source,
      graves,
      events,
      primary,
      action,
      targetId,
      units: new Map(units),
      round: source.round || 1,
      melee: action?.rangeType === 'melee' || primary?.actionId === 'summon_strike',
      mana: source.mana ?? null
    };
  });
  // Always finish at the recorded outcome including crystal ticks between turns.
  const final = frames.at(-1);
  for (const unit of [...battle.allies, ...battle.enemies]) {
    const prev = final.units.get(unit.id);
    if (prev)
      final.units.set(unit.id, {
        ...prev,
        hp: unit.hp,
        position: unit.position ?? prev.position,
        effects: unit.effects ?? []
      });
  }
  final.faith = battle.battleSpirit ?? replay.report?.faith ?? final.faith;
  final.mana = battle.allyCrystal?.mana ?? replay.report?.crystal?.mana ?? final.mana;
  final.enemyMana = battle.enemyCrystal?.mana ?? final.enemyMana;
  final.ingredients = battle.allyCrystal?.necromancyIngredients ?? final.ingredients;
  for (const frame of frames) {
    const occupied = new Set();
    for (const unit of frame.units.values())
      if (unit.hp > 0 && unit.position) {
        const { row, column } = unit.position;
        const depth = getUnit(unit.unitId)?.gridFootprint?.rows ?? 1;
        for (let i = 0; i < depth; i++) occupied.add(unit.side + key({ row: row + i, column }));
      }
    frame.tombs = (frame.graves ?? []).filter(g => {
      const tile = g.side + key(g.position);
      if (occupied.has(tile)) return false;
      occupied.add(tile);
      return true;
    });
  }
  return { frames, layout: stageLayout(frames) };
}

// A single turn may include several targets, a death and a faith change.
// Its recorded end offset is exclusive, just like Array.slice.
export function turnForEvent(frames, eventIndex) {
  if (!Number.isInteger(eventIndex) || eventIndex < 0) return 0;
  const index = frames.findIndex(frame => frame.end > eventIndex);
  return Math.max(0, index);
}

// A finished simulation can contain dozens of identical, ineffective attacks.
// Keep all frames for seeking and replays. Only the first viewing of a draw
// may jump over the middle of a completely unchanged final sequence.
export function repeatedImmunity(frames, outcome) {
  if (outcome !== 'draw') return null;
  const last = frames.length - 1;
  const hit = frames[last]?.primary;
  if (!hit?.isImmune) return null;
  let first = last + 1;
  for (let index = last; index > 0; index--) {
    const frame = frames[index];
    const before = frames[index - 1];
    const attack = frame.primary;
    if (frame.events.length !== 1 || frame.changes?.length !== 0 || frame.graves !== before.graves ||
      frame.mana !== before.mana || frame.enemyMana !== before.enemyMana ||
      frame.ingredients !== before.ingredients || frame.faith !== before.faith ||
      !attack?.isImmune || attack.isCritical || attack.effect || attack.hpBefore !== attack.hpAfter ||
      attack.attackerId !== hit.attackerId || attack.actionId !== hit.actionId || attack.targetId !== hit.targetId) break;
    first = index;
  }
  return last - first >= 5 ? { from: first + 1, to: last, skipped: last - first - 2 } : null;
}

// Round boundaries on long recordings must stay far enough apart that
// the thumb can still be read, even on narrow screens.
export function roundStops(frames) {
  const stops = [];
  const last = frames.length - 1;
  const gap = Math.max(1, Math.ceil(last / 20));
  for (let i = 1; i <= last - gap; i++) {
    if (frames[i - 1].round === frames[i].round || i - (stops.at(-1) ?? 0) < gap) continue;
    stops.push(i);
  }
  return stops;
}

export function eventName(event, actor, uk) {
  if (!event) return actor ? (uk ? 'Стан бійця' : 'Status effect') : uk ? 'До бою' : 'To arms';
  if (event.actionId === 'summon_strike') {
    if (unitLine(actor?.unitId) === 'rats') return uk ? 'Укус' : 'Bite';
    return uk ? 'Удар покликаного' : 'Summoned strike';
  }
  const action = actor?.definition.combat?.actions.find(a => a.id === event.actionId);
  if (action) return action.name;
  return (
    (uk
      ? {
          attack: 'Атака',
          damage: 'Удар',
          heal: 'Зцілення',
          summon: 'Призов',
          death: 'Загибель',
          faith: 'Віра',
          control_skip: 'Пропуск ходу',
          lastRites: 'Останній обряд',
          counter: 'Контратака',
          reflect: 'Відбиття',
          battleSpirit: 'Віра',
          lordResourceRestore: 'Заряд кристала'
        }
      : {
          attack: 'Attack',
          damage: 'Strike',
          heal: 'Healing',
          summon: 'Summon',
          death: 'Defeat',
          faith: 'Faith',
          control_skip: 'Turn skipped',
          lastRites: 'Last rites',
          counter: 'Counter',
          reflect: 'Reflect',
          battleSpirit: 'Faith',
          lordResourceRestore: 'Crystal charge'
        })[event.type] ?? event.type
  );
}
