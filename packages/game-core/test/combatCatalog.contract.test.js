import { describe, expect, it } from 'vitest';
import { applyActionEffect, beginTurn, createDefaultTactics, createUnitInstance, evaluateFormula, selectAutomaticAction, simulateBattle, units } from '../src/index.js';

// This fixture deliberately makes every documented action meaningful: there
// are wounded and dead allies, a low-health undead caster, enough crystal and
// ingredients, and valid positions for melee, ranged and area effects.
// Keeping it data-driven means a newly added unit/action is covered without
// having to add another hand-written test case.
const TEST_LORD = {
  id: 'combat-contract-lord',
  vitality: 10,
  battlePower: 10,
  crystalVolume: 1_000,
  crystalRegenSpeed: 100
};

const enemyStrike = {
  id: 'contract_enemy_strike',
  type: 'physical',
  effectKind: 'damage',
  rangeType: 'ranged',
  formula: { base: 1, lordStat: 'battlePower', multiplier: 0 },
  targetRule: { side: 'enemy', selection: 'nearest', count: 1 },
  cooldown: null,
  manaCost: null
};

function cloneAction(action) {
  return structuredClone(action);
}

function buildScenario(definition, action) {
  const actor = {
    ...createUnitInstance(definition, TEST_LORD),
    id: `actor:${definition.id}`,
    lord: TEST_LORD,
    position: { row: 2, column: 2 },
    tactics: { actionPriority: [action.id] },
    actions: definition.combat.actions.map(cloneAction),
    hp: createUnitInstance(definition, TEST_LORD).maxHp * 0.4
  };
  const woundedAlly = {
    id: `wounded:${definition.id}`,
    hp: 20,
    maxHp: 100,
    position: { row: 2, column: 1 },
    effects: [],
    actions: []
  };
  const corpseAlly = {
    id: `corpse:${definition.id}`,
    hp: 0,
    maxHp: 100,
    position: { row: 1, column: 2 },
    effects: [],
    actions: []
  };
  const enemies = [
    {
      id: `enemy:${definition.id}:1`,
      hp: 10,
      maxHp: 100,
      position: { row: 0, column: 2 },
      raceType: 'undead',
      threat: 100,
      effects: [],
      actions: [{ ...enemyStrike, manaCost: 1 }]
    },
    {
      id: `enemy:${definition.id}:2`,
      hp: 80,
      maxHp: 100,
      position: { row: 0, column: 3 },
      raceType: 'undead',
      threat: 1,
      effects: [],
      actions: [enemyStrike]
    },
    {
      id: `enemy:${definition.id}:3`,
      hp: 70,
      maxHp: 100,
      position: { row: 1, column: 2 },
      raceType: 'undead',
      threat: 10,
      effects: [],
      actions: [enemyStrike]
    },
    {
      id: `enemy-corpse:${definition.id}`,
      hp: 0,
      maxHp: 100,
      position: { row: 1, column: 1 },
      raceType: 'undead',
      effects: [],
      actions: []
    }
  ];

  return {
    actor,
    allies: [actor, woundedAlly, corpseAlly],
    enemies,
    resource: { mana: 1_000, manaMax: 1_000, manaRegen: 0, necromancyIngredients: 1_000 }
  };
}

function actionLabel(definition, action) {
  return `${definition.id}/${action.id}`;
}

function actionCandidates(action, allies, enemies) {
  return action.targetRule.side === 'ally' ? allies : action.targetRule.side === 'self' ? [allies[0]] : enemies;
}

function expectedStatusId(action) {
  return action.onHitDebuff?.id ?? action.onHitControl?.id ?? action.control ?? (action.burnDot ? 'burn' : null)
    ?? (['buff', 'debuff', 'control'].includes(action.effectKind) ? action.id : null);
}

function expectedStatusDuration(action) {
  const fromText = String(action.effect ?? '').match(/([0-9]+)\s*ход/iu);
  return action.duration ?? action.onHitDebuff?.duration ?? action.onHitDebuff?.ticks
    ?? action.onHitControl?.duration ?? action.dot?.ticks ?? action.burnDot?.ticks ?? (fromText ? Number(fromText[1]) : action.effectKind === 'control' ? 1 : 0);
}

function expectedStackLimit(action) {
  const text = `${action.effect ?? ''} ${action.onHitDebuff?.effect ?? ''}`;
  const declared = action.burnDot?.stacksMax ?? action.onHitDebuff?.stacksMax;
  const fromText = text.match(/стак(?:ається|ується)?\s*(?:до)?\s*([0-9]+)/iu);
  return declared ?? (fromText ? Number(fromText[1]) : null);
}

function isStackingAction(action) {
  return action.burnDot?.stacksMax || /стак/iu.test(`${action.effect ?? ''} ${action.onHitDebuff?.effect ?? ''}`);
}

describe('combat catalog contract', () => {
  it('gives every combat unit a weak damage action that consumes no resource', () => {
    for (const definition of units) {
      const hasFreeAttack = definition.combat.actions.some((action) => action.effectKind === 'damage'
        && (action.manaCost ?? 0) === 0
        && (action.ingredientCost ?? 0) === 0);
      expect(hasFreeAttack, `${definition.id} needs a resource-free fallback attack`).toBe(true);
    }
  });

  it('selects a resource-free damage action when the crystal and ingredients are empty', () => {
    const depletedResource = { mana: 0, manaMax: 1_000, manaRegen: 0, necromancyIngredients: 0 };
    for (const definition of units) {
      const { actor, allies, enemies } = buildScenario(definition, definition.combat.actions[0]);
      const fallback = definition.combat.actions.find((action) => action.effectKind === 'damage'
        && (action.manaCost ?? 0) === 0
        && (action.ingredientCost ?? 0) === 0);
      actor.tactics = { actionPriority: [fallback.id] };
      const selected = selectAutomaticAction(actor, allies, enemies, depletedResource);
      expect(selected, `${definition.id} should act without resources`).toMatchObject({ id: fallback.id, effectKind: 'damage' });
      expect(selected.manaCost ?? 0, `${definition.id} fallback uses no crystal energy`).toBe(0);
      expect(selected.ingredientCost ?? 0, `${definition.id} fallback uses no ingredients`).toBe(0);
    }
  });

  it('contains actions with unique IDs per unit, finite formulas and complete target rules', () => {
    for (const definition of units) {
      const actionIds = definition.combat.actions.map((action) => action.id);
      expect(new Set(actionIds).size, `${definition.id} has duplicate action IDs`).toBe(actionIds.length);
      for (const action of definition.combat.actions) {
        expect(Number.isFinite(action.formula.base), `${actionLabel(definition, action)} base`).toBe(true);
        expect(Number.isFinite(action.formula.multiplier), `${actionLabel(definition, action)} multiplier`).toBe(true);
        expect(action.targetRule).toEqual(expect.objectContaining({ side: expect.any(String), selection: expect.any(String) }));
      }
    }
  });

  it('honours an explicit first-priority skill for every documented action', () => {
    for (const definition of units) {
      for (const action of definition.combat.actions) {
        const { actor, allies, enemies, resource } = buildScenario(definition, action);
        const selected = selectAutomaticAction(actor, allies, enemies, resource);
        expect(selected?.id, `${actionLabel(definition, action)} should be selected when it is first and its prerequisites are met`).toBe(action.id);
      }
    }
  });

  it('falls through an ordered priority queue when higher-priority skills are unavailable', () => {
    for (const definition of units) {
      for (let index = 1; index < definition.combat.actions.length; index += 1) {
        const action = definition.combat.actions[index];
        const { actor, allies, enemies, resource } = buildScenario(definition, action);
        actor.tactics.actionPriority = definition.combat.actions.map((candidate) => candidate.id);
        actor.cooldowns = Object.fromEntries(definition.combat.actions.slice(0, index).map((candidate) => [candidate.id, 1]));
        const selected = selectAutomaticAction(actor, allies, enemies, resource);
        expect(selected?.id, `${actionLabel(definition, action)} should be chosen after unavailable higher priorities`).toBe(action.id);
      }
    }
  });

  it('applies every non-summon skill to the correct targets with its documented combat semantics', () => {
    for (const definition of units) {
      for (const action of definition.combat.actions) {
        if (['summon', 'lordResourceRestore'].includes(action.effectKind)) continue;
        const { actor, allies, enemies } = buildScenario(definition, action);
        const candidates = actionCandidates(action, allies, enemies);
        for (const candidate of candidates) {
          candidate.effects = [{ id: 'seeded_buff', kind: 'buff', duration: 3 }];
          if (action.cleanseDebuffCount) candidate.effects.push({ id: 'seeded_debuff', kind: 'debuff', duration: 3 });
        }
        const positionsBefore = new Map(candidates.map((candidate) => [candidate.id, candidate.position ? { ...candidate.position } : null]));
        const resolution = applyActionEffect(action, TEST_LORD, candidates, () => 0.99, actor, candidates, allies);
        const label = actionLabel(definition, action);

        expect(resolution.targets.length, `${label} should resolve at least one target`).toBeGreaterThan(0);
        expect(resolution.targets.every((target) => candidates.includes(target)), `${label} must not affect a unit outside its target side`).toBe(true);
        expect(Number.isFinite(resolution.amount), `${label} resolves a finite formula`).toBe(true);

        if (action.effectKind === 'damage') {
          expect(resolution.changes.every((change) => change.hpAfter <= change.hpBefore), `${label} must not increase target HP`).toBe(true);
          expect(resolution.changes.every((change) => change.damage >= 0), `${label} has non-negative damage`).toBe(true);
        }
        if (action.effectKind === 'heal') {
          expect(resolution.changes.every((change) => change.hpAfter >= change.hpBefore), `${label} must not reduce target HP`).toBe(true);
          expect(resolution.changes.every((change) => change.hpAfter <= resolution.targets.find((target) => target.id === change.targetId).maxHp), `${label} cannot overheal`).toBe(true);
          if (action.cleanseDebuffCount) expect(resolution.targets.every((target) => !target.effects.some((effect) => effect.id === 'seeded_debuff')), `${label} cleanses the documented debuff`).toBe(true);
        }
        if (action.onHitDebuff && /purge/i.test(action.onHitDebuff.effect ?? '')) {
          expect(resolution.targets.every((target) => !target.effects.some((effect) => effect.id === 'seeded_buff')), `${label} purges buffs`).toBe(true);
        }

        const statusId = expectedStatusId(action);
        if (statusId) {
          const affected = resolution.targets.filter((target) => target.effects.some((effect) => effect.id === statusId));
          expect(affected.length, `${label} applies status ${statusId}`).toBeGreaterThan(0);
          for (const target of affected) {
            const status = target.effects.find((effect) => effect.id === statusId);
            expect(status.duration, `${label} stores the documented duration`).toBe(expectedStatusDuration(action));
            if (action.dot || action.burnDot || action.onHitDebuff?.ticks) expect(status.damagePerTurn, `${label} creates a damaging DoT`).toBeGreaterThan(0);
          }
        }
        if (action.effectKind === 'reposition' || action.onHitEffect?.effectKind === 'reposition') {
          expect(resolution.targets.some((target) => target.position?.row !== positionsBefore.get(target.id)?.row), `${label} repositions its target`).toBe(true);
        }
        if (typeof action.onHitEffect === 'string' && action.onHitEffect.includes('mana_burn:')) {
          expect(resolution.targets.some((target) => target.mana === 0), `${label} burns the documented target mana`).toBe(true);
        }
        if (action.aoeShape || action.splashRadius || action.targetRule.width || action.includeTargetNeighbors) {
          expect(resolution.targets.length, `${label} should expand beyond its primary target`).toBeGreaterThan(1);
        }
      }
    }
  });

  it('refreshes non-stacking statuses and applies declared stack limits and DoT scaling', () => {
    for (const definition of units) {
      for (const action of definition.combat.actions.filter(isStackingAction)) {
        const { actor, allies, enemies } = buildScenario(definition, action);
        const candidates = actionCandidates(action, allies, enemies);
        for (const candidate of candidates) {
          candidate.hp = candidate.maxHp = 100_000;
        }
        const casts = Math.min((expectedStackLimit(action) ?? 3) + 1, 4);
        let target;
        for (let index = 0; index < casts; index += 1) {
          const resolution = applyActionEffect(action, TEST_LORD, candidates, () => 0.99, actor, candidates, allies);
          target = resolution.targets[0];
        }
        const status = target.effects.find((effect) => effect.id === expectedStatusId(action));
        expect(status, `${actionLabel(definition, action)} applies its stackable status`).toBeDefined();
        const expectedStacks = Math.min(casts, expectedStackLimit(action) ?? casts);
        expect(status.stacks, `${actionLabel(definition, action)} retains stack count`).toBe(expectedStacks);
        expect(status.maxStacks, `${actionLabel(definition, action)} retains its stack limit`).toBe(expectedStackLimit(action));
        if (status.damagePerTurn) {
          const afterTurn = beginTurn(target);
          expect(target.hp - afterTurn.hp, `${actionLabel(definition, action)} scales DoT with stacks`).toBe(status.damagePerTurn * status.stacks);
        }
      }
    }
  });

  it('refreshes every repeated non-stacking status instead of duplicating it', () => {
    for (const definition of units) {
      for (const action of definition.combat.actions.filter((candidate) => expectedStatusId(candidate) && !isStackingAction(candidate))) {
        const { actor, allies, enemies } = buildScenario(definition, action);
        const candidates = actionCandidates(action, allies, enemies);
        for (const candidate of candidates) {
          if (action.targetRule.selection !== 'corpse_of_dead_ally' || candidate.hp > 0) candidate.hp = candidate.maxHp = 100_000;
        }
        const first = applyActionEffect(action, TEST_LORD, candidates, () => 0.99, actor, candidates, allies);
        const second = applyActionEffect(action, TEST_LORD, candidates, () => 0.99, actor, candidates, allies);
        const targetId = first.targets[0].id;
        const target = second.targets.find((candidate) => candidate.id === targetId);
        expect(target.effects.filter((effect) => effect.id === expectedStatusId(action)), `${actionLabel(definition, action)} keeps one refreshed status`).toHaveLength(1);
      }
    }
  });

  it('executes every documented action in a controlled battle and records its outcome', () => {
    for (const definition of units) {
      for (const action of definition.combat.actions) {
        const { actor, allies, enemies, resource } = buildScenario(definition, action);
        const battle = simulateBattle({
          allies,
          enemies,
          lord: TEST_LORD,
          enemyCrystal: resource,
          necromancyIngredients: resource.necromancyIngredients,
          seed: 1,
          maxRounds: 1
        });
        const events = battle.events.filter((event) => event.attackerId === actor.id && event.actionId === action.id);

        expect(events.length, `${actionLabel(definition, action)} should create a battle event`).toBeGreaterThan(0);
        if (action.effectKind === 'summon') {
          const event = events[0];
          const summon = battle.allies.find((unit) => unit.id === event.summonId);
          expect(summon).toMatchObject({ sourceInstanceId: actor.id, hp: evaluateFormula(action.summon.hpFormula, TEST_LORD), maxHp: evaluateFormula(action.summon.hpFormula, TEST_LORD) });
          expect(event.usedIngredientAltCast, `${actionLabel(definition, action)} should consume a corpse before using the alternate cast`).toBe(false);
        }
        if (action.effectKind === 'lordResourceRestore') {
          expect(events[0].amount, `${actionLabel(definition, action)} restores the lord resource`).toBeGreaterThan(0);
        }
        expect([...battle.allies, ...battle.enemies].every((unit) => Number.isFinite(unit.hp) && Number.isFinite(unit.maxHp)), `${actionLabel(definition, action)} leaves finite HP`).toBe(true);
        expect(battle.events.every((event) => [event.amount, event.hpBefore, event.hpAfter].filter((value) => value !== undefined).every(Number.isFinite)), `${actionLabel(definition, action)} leaves finite event values`).toBe(true);
      }
    }
  });

  it('runs every unit through a multi-round battle with its default tactics', () => {
    for (const definition of units) {
      const { actor, allies, enemies, resource } = buildScenario(definition, definition.combat.actions[0]);
      actor.tactics = createDefaultTactics(definition);
      const battle = simulateBattle({
        allies,
        enemies,
        lord: TEST_LORD,
        enemyCrystal: resource,
        necromancyIngredients: resource.necromancyIngredients,
        seed: 42,
        maxRounds: 3
      });

      expect(battle.round, `${definition.id} should finish its smoke battle`).toBeGreaterThan(0);
      expect([...battle.allies, ...battle.enemies].every((unit) => Number.isFinite(unit.hp) && Number.isFinite(unit.maxHp)), `${definition.id} leaves finite battle state`).toBe(true);
    }
  });
});
