/* global structuredClone */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { URL } from 'node:url';
import {
  choosePath,
  createGrid,
  createPaths,
  createRun,
  createUnitInstance,
  evaluateFormula,
  finishBattle,
  getBattleLordStats,
  getLord,
  generateEnemyArmy,
  getUnit,
  lords,
  moveUnit,
  recruitUnit,
  simulateBattle,
  units,
  updateArmyMember
} from '@empire/game-core';
import { createRebuildF01 } from '../../../../packages/game-core/test/fixtures/rebuildF01.js';
import { setActiveLocale, localizeUnit } from '../i18n.js';
import { anchors } from './anchors.js';
import { veteranPoses } from './veterans.js';
import { actorArt, art, commanderPortrait, costume, lordArt, portrait } from './art.js';
import { abilityValue, familyTree, lineage, healthFormula } from './progression.js';
import { abilityIcon, badgeFrame } from './abilities.js';
import { targetText, effectText, passiveText, term } from './combatCopy.js';
import {
  buildTimeline,
  definition,
  eventName,
  roundStops,
  stageLayout,
  turnForEvent,
  validPresentation
} from './timeline.js';
import { companyExperience } from '../application/results.js';
import { cameraAt, cameraViews } from './camera.js';
import { actionPose, contact, impactTime, pivot, poseHeight, poses, release, spritePoses } from './motion.js';
import { paint, projectBody } from './paint.js';
import { drawing, prepareSprites } from './sprites.js';
import { practiceStage } from './practiceStage.js';
import { nextShowcase, showcaseBattle } from './showcase.js';
import { formationSeed, resolveEncounter } from '../application/encounter.js';
import { deploymentAnchor } from './deployment.js';

const restored = value => JSON.parse(JSON.stringify(value));
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-8, `${x} != ${y}`);
const checkArt = path => assert.ok(existsSync(new URL('../../public' + path, import.meta.url)), path);
const team = group =>
  group.units.map(u => ({
    ...createUnitInstance(getUnit(u.unitId), group.lord),
    ...u,
    lord: group.lord
  }));
function guardianScenario(adjacentGuardian = true) {
  const scenario = createRebuildF01({ adjacentGuardian });
  return {
    allies: team(scenario.allies),
    enemies: team(scenario.enemies),
    allyFormationColumns: 2,
    enemyFormationColumns: 2,
    allyCrystal: scenario.allies.crystal,
    seed: scenario.seed,
    maxRounds: scenario.maxRounds
  };
}

function record(options) {
  const regular = simulateBattle(options);
  const battle = simulateBattle({ ...options, capturePresentation: true });
  const copy = {
    ...battle,
    events: battle.events.map(event => {
      const result = { ...event };
      delete result.guardianId;
      delete result.redirectedDamage;
      return result;
    })
  };
  delete copy.presentation;
  assert.deepEqual(copy, regular, 'recording must not affect simulation, RNG or rewards');
  const replay = restored({ initialAllies: options.allies, initialEnemies: options.enemies, battle });
  assert.ok(validPresentation(replay), 'a real saved turn recording must load');
  return replay;
}

function assertOutcome(replay, frames) {
  const { battle } = replay;
  assert.deepEqual(
    frames.flatMap(frame => frame.events),
    battle.events
  );
  const last = frames.at(-1);
  for (const unit of [...battle.allies, ...battle.enemies]) {
    const final = last.units.get(unit.id);
    assert.equal(final.hp, unit.hp);
    assert.deepEqual(final.position, unit.position);
    assert.deepEqual(final.effects, unit.effects ?? []);
  }
  assert.equal(last.faith, battle.battleSpirit);
  assert.equal(last.mana, battle.allyCrystal.mana);
  assert.equal(last.enemyMana, battle.enemyCrystal.mana);
  assert.equal(last.ingredients, battle.allyCrystal.necromancyIngredients);
}

test('a turn includes redirected damage, healing, death and faith at their actual time', () => {
  const replay = record(guardianScenario());
  const { frames } = buildTimeline(replay, true);
  assert.equal(frames.length, replay.battle.presentation.length);
  assert.equal(frames[0].units.get('f01-archer-a').hp, 8);
  assert.equal(frames[0].events.length, 0);
  const i = frames.findIndex(frame => frame.primary?.guardianId);
  assert.ok(i > 0);
  const strike = frames[i].primary;
  assert.equal(strike.guardianId, 'f01-guard');
  close(
    frames[i - 1].units.get(strike.guardianId).hp - frames[i].units.get(strike.guardianId).hp,
    strike.redirectedDamage
  );
  close(frames[i].units.get(strike.targetId).hp, strike.hpAfter);
  const healing = frames.find(frame => frame.primary?.type === 'heal');
  close(healing.units.get(healing.targetId).hp, healing.primary.hpAfter);
  assert.ok(healing.mana < frames[0].mana);
  const death = frames.find(frame => frame.events.some(e => e.type === 'death'));
  assert.equal(death.units.get(death.events.find(e => e.type === 'death').unitId).hp, 0);
  assert.equal(death.faith, death.events.find(e => e.type === 'faith').value);
  assertOutcome(replay, frames);
  const exposed = record(guardianScenario(false)).battle.events.find(
    e => e.targetId === 'f01-archer-a' && e.type === 'damage'
  );
  assert.equal(exposed.guardianId, undefined);
});

test('an ingredient summon joins on the casting turn, never before', () => {
  const lord = getLord('necro_lord_korvin');
  const stats = getBattleLordStats(lord);
  const allies = team({
    lord: stats,
    units: [{ id: 'mage', unitId: 'necro_cultist_t1', position: { row: 1, column: 0 } }]
  });
  const enemies = team({
    lord: stats,
    units: [{ id: 'soldier', unitId: 'empire_infantry_t1', position: { row: 0, column: 0 } }]
  });
  const replay = record({ allies, enemies, lord, seed: 91, maxRounds: 5, necromancyIngredients: 1 });
  const { frames } = buildTimeline(replay, true);
  const i = frames.findIndex(frame => frame.primary?.type === 'summon');
  assert.ok(i > 0);
  const { summonId, summon } = frames[i].primary;
  assert.ok(!frames[i - 1].units.has(summonId));
  assert.equal(frames[i].units.get(summonId).hp, summon.maxHp);
  assert.equal(frames[i].ingredients, 0);
  assert.equal(costume(summon.unitId), 'skeleton');
  assertOutcome(replay, frames);
});

test('persistent graves survive sparse turn data and disappear when spent', () => {
  const lord = getLord('necro_lord_korvin');
  const stats = getBattleLordStats(lord);
  const allies = team({
    lord: stats,
    units: [
      { id: 'keeper', unitId: 'necro_gravedigger_t1', position: { row: 0, column: 0 } },
      { id: 'mage', unitId: 'necro_cultist_t1', position: { row: 1, column: 0 } }
    ]
  });
  const enemies = team({
    lord: stats,
    units: [{ id: 'soldier', unitId: 'empire_infantry_t1', position: { row: 0, column: 0 } }]
  });
  const replay = record({ allies, enemies, lord, seed: 11, maxRounds: 4, necromancyIngredients: 1 });
  const { frames } = buildTimeline(replay, true);
  assert.ok(frames[0].tombs.some(g => g.id === 'grave:keeper'));
  assert.ok(replay.battle.presentation.some(f => !f.graves));
  const cast = frames.find(frame => frame.primary?.type === 'summon');
  assert.ok(cast);
  assert.ok(cast.tombs.every(g => g.id !== 'grave:keeper'));
  assertOutcome(replay, frames);
});

test('two lethal hits from reflection are resolved in the same turn', () => {
  const options = guardianScenario();
  const striker = options.allies[0],
    target = options.enemies[0];
  striker.hp = 1;
  striker.attackSpeed = 1;
  target.hp = 1;
  target.effects = [{ id: 'reflect', kind: 'buff', duration: 5, reflectPct: 1 }];
  const replay = record({ ...options, allies: [striker], enemies: [target], maxRounds: 1 });
  const { frames } = buildTimeline(replay, true);
  const hit = frames.find(f => f.events.some(e => e.type === 'reflect'));
  assert.ok(hit);
  assert.equal(hit.events.filter(e => e.type === 'death').length, 2);
  assert.equal(hit.units.get(striker.id).hp, 0);
  assert.equal(hit.units.get(target.id).hp, 0);
  assertOutcome(replay, frames);
});

test('missing or malformed animation data falls back to the original event log', () => {
  const replay = record(guardianScenario());
  for (const damage of [
    b => delete b.presentation,
    b => {
      b.presentation = [];
    },
    b => {
      b.presentation[1].end = b.events.length + 1;
    },
    b => {
      b.presentation[1].changes = null;
    },
    b => {
      b.presentation[0].changes[0].effects = [null];
    },
    b => {
      b.presentation[1].graves = [{ id: 'invalid', side: 'enemy', position: null }];
    },
    b => {
      b.presentation.at(-1).end = 0;
    }
  ]) {
    const copy = restored(replay);
    damage(copy.battle);
    assert.equal(validPresentation(copy), false);
    const { frames } = buildTimeline(copy, true);
    assert.equal(frames.length, replay.battle.events.length + 1);
    assertOutcome(copy, frames);
  }
});

test('every army branch has all four poses and each lord has a painting', () => {
  const roots = units.filter(u => u.tier === 1);
  assert.equal(roots.length, 15);
  assert.equal(units.length, 165);
  const outfits = new Set();
  for (const root of roots) {
    const tree = familyTree(root.id);
    assert.equal(tree.nodes.length, 11);
    assert.equal(tree.columns, 4);
    assert.equal(tree.leaves, 4);
    const equipment = new Set(),
      portraitIndexes = new Set();
    for (const { id, unit, x, y } of tree.nodes) {
      const ancestry = lineage(id);
      assert.equal(ancestry[0], root.id);
      assert.equal(ancestry.length, unit.tier);
      assert.ok(x > 0 && x < 100 && y > 0 && y < 100);
      const face = portrait(id);
      checkArt(face.src);
      portraitIndexes.add(face.index);
      equipment.add(costume(id));
      outfits.add(costume(id));
      if (unit.tier > 2) assert.equal(veteranPoses[costume(id)]?.length, 4, id);
      assert.ok(anchors[costume(id)], id);
      for (const [index, pose] of spritePoses(id).entries()) {
        checkArt(actorArt(id, pose));
        assert.ok(pivot(id, index) > 0 && pivot(id, index) < 1);
        assert.ok(poseHeight(id, index) > 0);
      }
    }
    assert.equal(portraitIndexes.size, 11);
    assert.equal(equipment.size, 11, root.id);
  }
  assert.equal(outfits.size, 165);
  assert.equal(Object.keys(veteranPoses).length, 120);
  assert.equal(Object.keys(anchors).length, 167);
  const faces = new Set();
  for (const id of [
    ...lords.map(lord => lord.id),
    'enemy_lord_vanguard',
    'enemy_lord_legionary',
    'enemy_lord_warlord'
  ]) {
    checkArt(lordArt(id));
    const face = commanderPortrait(id);
    checkArt(face.src);
    faces.add(face.index);
  }
  assert.equal(faces.size, 8);
});

test('stat previews follow the active lord and handle non-numeric abilities', () => {
  for (const lord of lords) {
    const stats = getBattleLordStats(lord);
    for (const unit of units) {
      close(evaluateFormula(healthFormula(stats, unit), stats), createUnitInstance(unit, stats).maxHp);
      for (const action of unit.combat.actions) {
        const value = abilityValue(action, stats, unit);
        if (action.id === 'consume_ingredient_heal') assert.match(value, /^[1-9][0-9]*% HP$/);
        if (action.effectKind === 'summon') assert.match(value, /^[1-9][0-9.]* HP$/);
        if (action.effectKind === 'lordResourceRestore') assert.match(value, /^\+[1-9][0-9.]*$/);
        assert.notEqual(value, 0);
        assert.doesNotMatch(String(value), /NaN|undefined|Infinity/);
      }
    }
  }
});

test('the English compendium never shows untranslated internal identifiers', () => {
  setActiveLocale('en');
  try {
    for (const unit of units.map(localizeUnit)) {
      const strings = [
        unit.name,
        ...unit.combat.actions.flatMap(action => [
          action.name,
          term(action.rangeType, false),
          term(action.effectKind, false),
          targetText(action.targetRule, false)
        ]),
        ...(unit.combat.passives ?? []).map(p => passiveText(p, false))
      ];
      for (const text of strings) assert.doesNotMatch(text, /[а-яієґ]|_|undefined|NaN/i);
    }
  } finally {
    setActiveLocale('uk');
  }
});

test('a knight fills both ranks, can move from either end and never overlaps another soldier', () => {
  const knight = { unitId: 'empire_knight_t1', instanceId: 'rider' };
  const item = { ...getUnit(knight.unitId), id: knight.instanceId };
  const grid = createGrid({ rows: 2, columns: 2 });
  assert.deepEqual(deploymentAnchor(grid, knight, 0, 0), { row: 0, column: 0 });
  assert.deepEqual(deploymentAnchor(grid, knight, 1, 0), { row: 0, column: 0 });
  const placed = moveUnit(grid, item, { row: 0, column: 0 });
  const full = moveUnit(placed, { ...getUnit('empire_archer_t1'), id: 'archer' }, { row: 1, column: 1 });
  assert.equal(deploymentAnchor(full, knight, 0, 1), null);
  const expanded = { ...full, rows: 3 };
  assert.deepEqual(deploymentAnchor(expanded, knight, 2, 0), { row: 1, column: 0 });
});

test('the stage stays within the field at all formation sizes and screen orientations', () => {
  for (const rows of [2, 3])
    for (const columns of [1, 2, 3, 4, 5]) {
      const army = new Map();
      for (const side of ['ally', 'enemy'])
        for (let row = 0; row < rows; row++)
          for (let column = 0; column < columns; column++) {
            const id = side + row + ':' + column;
            army.set(id, { side, id, unitId: 'empire_archer_t1', position: { row, column } });
          }
      const layout = stageLayout([{ units: army }]);
      assert.equal(layout.density, columns);
      for (const [width, height] of [
        [1920, 1080],
        [1366, 768],
        [390, 844],
        [360, 640],
        [844, 390]
      ]) {
        const points = new Set();
        for (const unit of army.values()) {
          const { x, y, h, direction } = layout.anchor(unit, width, height);
          assert.equal(direction, unit.side === 'ally' ? 1 : -1);
          assert.ok(x > 0 && x < width && y - h > height * 0.15 && y < height * 0.85 && h > 0);
          assert.ok(!points.has(x + ':' + y));
          points.add(x + ':' + y);
        }
      }
    }
});

test('the rider is centred over two ranks, including on an otherwise empty lane', () => {
  const rider = { unitId: 'empire_knight_t1', side: 'ally', position: { row: 0, column: 0 } };
  const { anchor } = stageLayout([{ units: new Map([['rider', rider]]) }]);
  const foot = row =>
    anchor({ ...rider, unitId: 'empire_infantry_t1', position: { row, column: 0 } }, 1440, 900).x;
  close(anchor(rider, 1440, 900).x, (foot(0) + foot(1)) / 2);
});

test('all bow releases follow the draw and precede contact', () => {
  const ids = [
    'empire_archer_t1',
    'empire_archer_t2_sniper',
    'empire_archer_t2_crossbow',
    'necro_skeleton_t2_archer',
    'necro_cursed_t2_wraith_archer'
  ];
  assert.ok(release < contact);
  for (const id of ids) {
    const sample = t => poses[actionPose(id, t, false)];
    assert.equal(sample(0.1), 'windup');
    assert.equal(sample(release - 0.01), 'strike');
    assert.equal(sample(release), 'release');
    assert.equal(sample(0.98), 'ready');
  }
  const basic = spritePoses(ids[0]);
  assert.equal(basic.length, 8);
  for (const unit of units)
    for (let step = 0; step <= 100; step++) {
      assert.ok(spritePoses(unit.id)[actionPose(unit.id, step / 100, unit.role === 'melee')], unit.id);
    }
});

test('camera keeps the field covered and can be sampled on either side of a turn boundary', () => {
  const { frames, layout } = buildTimeline(record(guardianScenario()), true);
  for (const [w, h] of [
    [1920, 1080],
    [1280, 720],
    [390, 844],
    [844, 390],
    [360, 640]
  ]) {
    const views = cameraViews(frames, layout, w, h);
    assert.deepEqual(cameraAt(null, 1, 0.64), { zoom: 1, x: 0, y: 0 });
    assert.ok(views.some(v => v.zoom > 1));
    for (let i = 0; i < frames.length; i++) {
      const view = cameraAt(views, i, contact);
      for (const unit of frames[i].units.values())
        if (unit.hp > 0) {
          const { x, y } = layout.anchor(unit, w, h);
          const px = x * view.zoom + view.x,
            py = y * view.zoom + view.y;
          assert.ok(px > 0 && px < w && py > 0 && py < h * 0.9);
        }
      for (let j = 0; j <= 10; j++) {
        const { x, y, zoom } = cameraAt(views, i, j / 10);
        assert.ok(zoom >= 1 && x <= 0.01 && x + w * zoom >= w - 0.01 && y <= 0.01 && y + h * zoom >= h - 0.01);
      }
      if (i > 0)
        for (const key of ['x', 'y', 'zoom']) {
          close(cameraAt(views, i - 1, 1)[key], cameraAt(views, i, 0)[key]);
        }
    }
  }
});

test('the result shows actual experience after rank multipliers and caps', () => {
  const party = [
    { instanceId: 'sniper', unitId: 'empire_archer_t2_sniper', hp: 53.3, exp: 0 },
    { instanceId: 'rookie', unitId: 'empire_archer_t1', hp: 18, exp: 98 },
    { instanceId: 'reserve', unitId: 'empire_archer_t1', hp: 20, exp: 3 }
  ];
  const run = { ...createRun(), army: party };
  for (const [participatedInstanceIds, total] of [
    [['sniper'], 35],
    [['sniper', 'rookie'], 19.5],
    [['rookie'], 2]
  ]) {
    const { army } = finishBattle(run, { victory: true, participatedInstanceIds, battleExperienceReward: 70 });
    const report = {
      unitExperienceBefore: Object.fromEntries(
        party
          .filter(member => participatedInstanceIds.includes(member.instanceId))
          .map(member => [member.instanceId, member.exp])
      )
    };
    close(companyExperience(report, army), total);
  }
});

test('summoned creatures follow the caster art and language in old recordings', () => {
  const cases = [
    ['necro_cultist_t1', 'skeleton', 'Покликаний скелет', 'Summoned skeleton'],
    ['necro_garrison_t4_last_battalion', 'garrison-oath', 'Покликаний вартовий', 'Risen guard'],
    ['necro_plaguedoc_t3_ratcatcher', 'plague-rats', 'Чумний щур', 'Plague rat'],
    ['necro_plaguedoc_t4_ratking', 'rat-swarm', 'Рій щурів', 'Rat swarm']
  ];
  for (const [caster, art, uk, en] of cases) {
    const id = 'summon:' + caster;
    const unit = {
      id: 'summon:source:1',
      unitId: id,
      name: 'Покликаний скелет',
      side: 'ally',
      position: { row: 0, column: 0 }
    };
    assert.equal(costume(id), art);
    assert.equal(definition(unit, true).name, uk);
    assert.equal(definition(unit, false).name, en);
    assert.equal(definition(unit, false).id, id);
    checkArt(portrait(id).src);
    for (const pose of spritePoses(id)) checkArt(actorArt(id, pose));
    if (art.includes('rat')) {
      assert.equal(eventName({ actionId: 'summon_strike' }, unit, true), 'Укус');
      const { anchor } = stageLayout([{ units: new Map([[unit.id, unit]]) }]);
      assert.ok(anchor(unit, 1280, 720).h < anchor({ ...unit, unitId: caster }, 1280, 720).h * 0.6);
    }
  }
  assert.notDeepEqual(portrait('summon:' + cases[2][0]), portrait('summon:' + cases[3][0]));
});

// Record the renderer's commands in a plain 2D context. This covers seeking,
// projection and timed effects without a browser, GPU, timers or real audio.
function renderSample(
  timeline,
  step,
  t,
  reduced,
  width,
  height,
  images = { get: key => ({ width: 235, height: 300, key }) }
) {
  let depth = 0;
  const trace = [];
  function record(name, ...args) {
    assert.ok(
      args.every(arg => typeof arg !== 'number' || Number.isFinite(arg)),
      String(name)
    );
    trace.push([name, ...args]);
  }
  const context = new Proxy(
    {},
    {
      get(_, name) {
        return (...args) => {
          record(name, ...args);
          if (name === 'save') depth++;
          if (name === 'restore') assert.ok(--depth >= 0);
          if (name === 'createLinearGradient' || name === 'createRadialGradient') {
            return { addColorStop: (...stop) => record('addColorStop', ...stop) };
          }
        };
      },
      set(_, name, value) {
        record(name, typeof value === 'object' ? 'gradient' : value);
        return true;
      }
    }
  );
  const { frames, layout } = timeline;
  const bodies = paint(
    context,
    width,
    height,
    images,
    layout,
    frames[Math.max(0, step - 1)],
    frames[step],
    t,
    reduced,
    true,
    step
  );
  assert.equal(depth, 0);
  assert.equal(trace.filter(([name]) => name === 'drawImage').length, bodies.length);
  for (const { x, y, h } of bodies) assert.ok(Number.isFinite(x + y + h) && h > 0);
  return trace;
}

test('rendering the same impact after seeking produces the same drawing commands', () => {
  const timeline = buildTimeline(record(guardianScenario()), true);
  const { frames } = timeline;
  const original = structuredClone(frames);
  const step = frames.findIndex(frame => frame.primary?.guardianId);
  const impact = renderSample(timeline, step, 0.64, false, 1366, 768);
  assert.ok(impact.some(([command, value]) => command === 'fillText' && value === 'Захист'));
  for (const [width, height] of [
    [1366, 768],
    [390, 844],
    [844, 390]
  ])
    for (const reduced of [false, true]) {
      for (let i = 0; i < frames.length; i++)
        for (const t of [0, 0.26, 0.36, 0.45, contact, 0.64, 0.88, 0.98]) {
          renderSample(timeline, i, t, reduced, width, height);
        }
    }
  assert.deepEqual(renderSample(timeline, step, 0.64, false, 1366, 768), impact);
  assert.deepEqual(frames, original);
});

test('a journal jump opens the exact turn without replaying prior events', () => {
  const replay = record(guardianScenario());
  for (const detailed of [true, false]) {
    if (!detailed) delete replay.battle.presentation;
    const { frames } = buildTimeline(replay, true);
    for (const [n, event] of replay.battle.events.entries()) {
      const step = turnForEvent(frames, n);
      assert.ok(step > 0);
      assert.ok(frames[step].events.includes(event));
      assert.ok(frames[step - 1].end <= n && frames[step].end > n);
    }
    for (const invalid of [undefined, null, -1, NaN, replay.battle.events.length])
      assert.equal(turnForEvent(frames, invalid), 0);
  }
});

test('all action marks and end states have local art and localized effects', () => {
  checkArt(art('abilities'));
  for (const name of ['victory', 'defeat', 'draw', 'over']) checkArt(art('crest-' + name));
  for (const scene of [
    'glade',
    'crossing',
    'pass',
    'marches',
    'marches-vertical',
    'encampment',
    'crypt',
    'crowns'
  ])
    checkArt(art(scene));
  const badges = new Set();
  for (const unit of units)
    for (const action of unit.combat.actions) {
      const { index, count } = badgeFrame(action);
      assert.ok(index >= 0 && index < count);
      badges.add(abilityIcon(action));
      if (action.effectKind === 'summon') assert.equal(abilityIcon(action), 'summon');
      for (const id of [action.control, action.onHitDebuff?.id, action.onHitControl?.id, action.dot?.id].filter(
        Boolean
      )) {
        const effect = { id, duration: 3, stacks: 2 };
        assert.doesNotMatch(effectText(effect, false), /[а-яієґ]|_|Effect/i);
        assert.doesNotMatch(effectText(effect, true), /[a-z]|_|Ефект/i);
      }
    }
  assert.equal(badges.size, 16);
});

test('mounted and summoned characters fit the active lanes independently of the opposing army', () => {
  const rider = { unitId: 'empire_knight_t2_heavy_cavalry', side: 'ally', position: { row: 0, column: 0 } };
  const foot = { ...rider, unitId: 'empire_knight_t1' };
  const others = Array.from({ length: 5 }, (_, column) => ({
    unitId: 'necro_skeleton_t1',
    side: 'enemy',
    position: { row: 0, column }
  }));
  for (let n = 1; n <= 5; n++) {
    const { anchor } = stageLayout([{ units: new Map([rider, ...others.slice(0, n)].entries()) }]);
    for (const [w, h] of [
      [1366, 768],
      [320, 568],
      [390, 844],
      [844, 390]
    ]) {
      const knight = anchor(rider, w, h);
      assert.ok(knight.h > anchor(foot, w, h).h);
      assert.ok(knight.y - knight.h > h * 0.18);
      assert.ok(knight.x - knight.h * 0.49 > 0);
    }
  }
});

test('round marks correspond to real changes and remain separated on long replays', () => {
  const turns = rounds => rounds.map(round => ({ round }));
  assert.deepEqual(roundStops([]), []);
  assert.deepEqual(roundStops(turns([1, 1, 1, 1])), []);
  assert.deepEqual(roundStops(turns([1, 1, 2, 2, 3, 3, 3, 4, 4])), [2, 4, 7]);
  const frames = Array.from({ length: 590 }, (_, i) => ({ round: 1 + Math.floor(i / 4) }));
  const stops = roundStops(frames);
  assert.ok(stops.length > 5 && stops.length <= 19);
  for (const [n, i] of stops.entries()) {
    assert.notEqual(frames[i].round, frames[i - 1].round);
    assert.ok(i - (stops[n - 1] ?? 0) >= (frames.length - 1) / 20);
    assert.ok(frames.length - 1 - i >= (frames.length - 1) / 20);
  }
});

test('the exhibition is a repeatable, complete opening encounter in either locale', () => {
  for (const locale of ['uk', 'en']) {
    setActiveLocale(locale);
    try {
      const { lord, playback } = showcaseBattle();
      assert.equal(lord.id, 'empire_lord_henrik');
      assert.equal(playback.showcase, true);
      assert.equal(playback.initialAllies.length, 3);
      assert.equal(playback.initialEnemies.length, 3);
      assert.ok(validPresentation(restored(playback)));
      const { frames } = buildTimeline(playback, locale === 'uk');
      assertOutcome(playback, frames);
      assert.ok(frames.some(f => f.primary?.damageType === 'lightning'));
      assert.ok(frames.some(f => f.primary?.type === 'heal'));
      assert.deepEqual(playback, showcaseBattle().playback);
      for (const unit of [...playback.initialAllies, ...playback.initialEnemies]) {
        assert.ok(unit.position.row >= 0 && unit.position.column >= 0);
        if (locale === 'en') assert.doesNotMatch(unit.name, /[а-яієґ]/i);
      }
    } finally {
      setActiveLocale('uk');
    }
  }
});

test('preparing either presentation preserves the run, enemy preview, consequences and cooldowns', () => {
  const start = createRun({ seed: 731 });
  const empty = choosePath(start, createPaths(1, 731)[0]);
  assert.equal(resolveEncounter(empty), undefined);
  const recruited = recruitUnit(start, 'empire_archer_t1');
  const positioned = updateArmyMember(recruited, recruited.army[0].instanceId, {
    position: { row: 0, column: 0 }
  });
  const path = createPaths(start.difficulty, start.seed)[0];
  const run = choosePath(positioned, path);
  const copy = structuredClone(run);
  const classic = resolveEncounter(run, false);
  const current = resolveEncounter(run);
  assert.deepEqual(run, copy);
  assert.deepEqual(current.result, classic.result);
  assert.equal(classic.replay.battle.presentation, undefined);
  assert.ok(validPresentation(current.replay));
  const expected = generateEnemyArmy({
    pathId: path.id,
    difficulty: run.difficulty,
    seed: formationSeed(run, path)
  });
  assert.deepEqual(
    current.replay.initialEnemies.map(e => [e.id, e.position]),
    expected.units.map(e => [e.id, e.position])
  );
  assert.deepEqual(finishBattle(run, current.result), finishBattle(run, classic.result));
  assert.equal(resolveEncounter({ ...run, economicLimit: 0 }), undefined);
});

test('impact holds start after contact and preserve the turn clock', () => {
  assert.equal(impactTime(contact, true), contact);
  assert.equal(impactTime(0.59, true), 0.55);
  assert.equal(impactTime(0.86, true), 0.86);
  let prev = 0;
  for (let i = 0; i <= 1000; i++) {
    const t = i / 1000;
    assert.equal(impactTime(t, false), t);
    const now = impactTime(t, true);
    assert.ok(now >= prev && now <= t + 0.0001 && now >= contact === t >= contact);
    prev = now;
  }
  assert.equal(prev, 1);
});

test('a paused lightning hit shows both the bolt and damage, without retaining final damage labels', () => {
  const timeline = buildTimeline(showcaseBattle().playback, true);
  const step = timeline.frames.findIndex(f => f.primary?.damageType === 'lightning');
  const active = renderSample(timeline, step, 0.64, false, 1920, 1080);
  const quiet = renderSample(timeline, step, 0.64, true, 1920, 1080);
  const hasArc = trace => trace.some(([cmd, color]) => cmd === 'strokeStyle' && color === '#e9fdff');
  const lossLabel = trace => trace.some(([cmd, value]) => cmd === 'fillText' && value.startsWith('−'));
  assert.ok(hasArc(active) && !hasArc(quiet));
  assert.ok(lossLabel(active) && lossLabel(quiet));
  assert.equal(lossLabel(renderSample(timeline, timeline.frames.length - 1, 1, false, 1920, 1080)), false);
});

test('ground projections follow the sprite pivot and reflect vertically on ice', () => {
  for (const direction of [-1, 1]) {
    for (const ice of [false, true]) {
      const base = {
        x: direction === 1 ? 200 : 800,
        y: 450,
        h: 130,
        direction,
        fade: 1,
        loss: 0,
        knock: 0,
        wide: 120,
        tall: 100,
        registration: 0.34
      };
      let matrix, draw;
      const ctx = {
        save() {},
        restore() {},
        translate() {},
        transform(...a) {
          matrix = a;
        },
        drawImage(...a) {
          draw = a;
        }
      };
      projectBody(ctx, base, { sheet: 'silhouette', ice }, 1000);
      assert.equal(matrix[0], direction);
      assert.ok(matrix[3] < 0);
      if (ice) assert.ok(matrix[2] === 0);
      else assert.equal(Math.sign(matrix[2]), direction);
      close(draw[1] + base.wide * base.registration, 0);
      close(draw[2] + base.tall, 0);
      assert.ok(ctx.globalAlpha > 0 && ctx.globalAlpha < 0.5);
    }
  }
});

test('all illustrated practice moves fit the camp, codex and evolution stage without changing scale', () => {
  // Packed alpha WebPs have a VP8X canvas with two 24-bit minus-one dimensions.
  for (const { id, role } of units) {
    const cells = spritePoses(id).map(pose => {
      if (pose === 'hit') return null;
      const data = readFileSync(new URL('../../public' + actorArt(id, pose), import.meta.url));
      assert.equal(data.toString('ascii', 12, 16), 'VP8X');
      return { width: data.readUIntLE(24, 3) + 1, height: data.readUIntLE(27, 3) + 1 };
    });
    const sample = practiceStage(id, cells, role === 'melee');
    for (const [w, h] of [
      [784, 562],
      [360, 425],
      [142, 230],
      [270, 132]
    ]) {
      const start = sample(w, h, -0.14);
      close(start.left + start.width / 2, w / 2);
      const stance = sample(w, h, 0.12);
      for (let i = -14; i <= 110; i += 2) {
        const t = i / 100;
        const frame = sample(w, h, t);
        assert.ok(frame.left >= -1e-7 && frame.left + frame.width <= w + 1e-7 && frame.top >= -1e-7, id + ' ' + t);
        close(frame.top + frame.height, h);
        if (t > 0.04 && t < 0.94) close(frame.h, stance.h);
        if (role !== 'melee' && t > 0.04 && t < 0.94) close(frame.x, stance.x);
      }
      close(start.x, sample(w, h, 1.1).x);
    }
  }
});

test('the stage can render a complete skirmish while action drawings are still in flight', async () => {
  const timeline = buildTimeline(showcaseBattle().playback, true);
  const actors = [...timeline.frames.at(-1).units.values()];
  const calls = [];
  let unlock, staged;
  const pending = new Promise(resolve => {
    unlock = resolve;
  });
  const full = await prepareSprites(
    [...actors, ...actors],
    async (key, priority) => {
      calls.push([key, priority]);
      if (!key.endsWith('-ready.webp')) await pending;
      return { key, width: 220, height: 310 };
    },
    images => {
      staged = images;
      assert.equal(images.size, actors.length);
      for (let i = 0; i < timeline.frames.length; i++) {
        const trace = renderSample(timeline, i, 0.64, false, 1280, 720, images);
        for (const [name, image] of trace) if (name === 'drawImage') assert.ok(image.key.endsWith('-ready.webp'));
      }
      unlock();
    }
  );
  assert.notEqual(full, staged);
  assert.ok(full.size > actors.length);
  assert.equal(full.size, calls.length);
  assert.ok(
    calls.slice(0, actors.length).every(([key, priority]) => key.endsWith('-ready.webp') && priority === 'high')
  );
  assert.ok(calls.slice(actors.length).every(([, priority]) => priority === 'auto'));
  assert.equal(drawing(full, 'empire_archer_t1', 4).pose, 4);
});

test('a failed pose uses an available drawing and that drawing’s own registration', async () => {
  const archer = 'empire_archer_t1',
    fighter = 'empire_infantry_t1';
  const remaining = new Set([actorArt(archer, 'windup'), actorArt(fighter)]);
  const decoded = await prepareSprites(
    [{ unitId: archer }, { unitId: fighter }],
    async key => {
      if (!remaining.has(key)) throw Error('not cached');
      return { key, width: 230, height: 324 };
    },
    () => assert.fail('not all standing drawings are available')
  );
  for (const [unitId, index] of [
    [archer, 1],
    [fighter, 0]
  ])
    for (const pose of [0, 1, 2, 3]) {
      const sprite = drawing(decoded, unitId, pose);
      assert.equal(sprite.pose, index);
      assert.equal(sprite.bitmap.key, actorArt(unitId, poses[index]));
    }
});

test('an entirely unavailable combatant prevents a partial battlefield and can be retried', async () => {
  const actors = [{ unitId: 'empire_archer_t1' }, { unitId: 'empire_infantry_t1' }];
  const before = structuredClone(actors);
  await assert.rejects(
    prepareSprites(
      actors,
      async key => {
        if (key.includes('infantry-')) throw Error('offline');
        return { key };
      },
      () => assert.fail('do not start a battle with a missing combatant')
    ),
    /infantry-ready/
  );
  const retry = await prepareSprites(actors, async key => ({ key }));
  for (const { unitId } of actors) assert.ok(retry.has(actorArt(unitId)));
  assert.deepEqual(actors, before);
});

test('the guard caption remains clear of the protected soldier’s HP through the entire impact', () => {
  const timeline = buildTimeline(record(guardianScenario()), true);
  const step = timeline.frames.findIndex(frame => frame.primary?.guardianId);
  const { guardianId, targetId } = timeline.frames[step].primary;
  // Recreate adjacent files of the three-lane crossing, with the guardian
  // directly below a shorter comrade. Other bodies remain across the field.
  const layout = {
    density: 3,
    anchor: (unit, w, h) => {
      if (unit.id === targetId) return { x: w * 0.82, y: h * 0.44, h: h * 0.138, direction: -1 };
      if (unit.id === guardianId) return { x: w * 0.844, y: h * 0.6225, h: h * 0.143, direction: -1 };
      return { x: w * 0.25, y: h * 0.65, h: h * 0.14, direction: 1 };
    }
  };
  for (const [width, height] of [
    [1920, 1080],
    [1600, 900]
  ]) {
    for (const reduced of [false, true])
      for (const t of [contact, 0.58, 0.64, 0.8, 0.91]) {
        const trace = renderSample({ ...timeline, layout }, step, t, reduced, width, height);
        const labels = trace.filter(([name]) => name === 'fillText');
        const guard = labels.find(([, text]) => text === 'Захист');
        const health = labels.find(([, text, x]) => text.includes(' / ') && Math.abs(x - width * 0.82) < 1);
        assert.ok(guard && health);
        assert.ok(guard[3] - health[3] > 15, 'HP and Guard must not touch');
        assert.ok(guard[3] < height * 0.61);
      }
  }
});

test('the exhibition cycle reaches the grave, the duel and the original company without stale turns', () => {
  assert.equal(nextShowcase(3, 1), 1);
  assert.equal(nextShowcase(1, -1), 3);
  for (const invalid of [0, 4, 1.2, NaN, null]) assert.equal(showcaseBattle(invalid), null);
  const start = showcaseBattle();
  for (const number of [2, 3]) {
    const { lord, playback } = showcaseBattle(number);
    const ice = number === 2;
    assert.equal(lord.id, ice ? 'necro_lord_korvin' : 'empire_lord_arthur');
    assert.equal(playback.report.path.id, ice ? 'risky' : 'safe');
    assert.equal(playback.initialEnemies.length, ice ? 4 : 1);
    assert.equal(playback.initialAllies.length, ice ? 3 : 1);
    assert.ok(validPresentation(restored(playback)));
    const timeline = buildTimeline(playback, true);
    assertOutcome(playback, timeline.frames);
    const events = playback.battle.events;
    if (ice) {
      assert.ok(events.some(e => e.guardianId));
      assert.ok(events.some(e => e.type === 'summon'));
    } else {
      assert.ok(events.some(e => e.actionId === 'lance_strike'));
      assert.ok(events.some(e => e.actionId === 'plague_bolt'));
    }
    for (const [w, h] of [
      [1920, 1080],
      [844, 390],
      [320, 568]
    ]) {
      for (let step = 0; step < timeline.frames.length; step++) {
        renderSample(timeline, step, 0.64, false, w, h);
      }
    }
  }
  assert.deepEqual(start, showcaseBattle(nextShowcase(3, 1)));
});
