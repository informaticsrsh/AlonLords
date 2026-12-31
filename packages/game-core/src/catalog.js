import { z } from 'zod';
import rawEmpireUnits from '../data/empire-units.json' with { type: 'json' };
import rawNecropolisUnits from '../data/necropolis-units.json' with { type: 'json' };

const footprintSchema = z.object({
  rows: z.number().int().positive(),
  columns: z.number().int().positive()
});

const formulaSchema = z.object({
  base: z.number(),
  lordStat: z.enum(['vitality', 'battlePower', 'crystalRegenSpeed', 'crystalVolume']),
  multiplier: z.number(),
  resultMultiplier: z.number().positive().optional()
});

const actionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  type: z.enum(['physical', 'fire', 'holy', 'poison', 'lightning']),
  effectKind: z.enum(['damage', 'heal', 'buff', 'debuff', 'control', 'reposition', 'summon', 'lordResourceRestore']),
  rangeType: z.enum(['melee', 'ranged', 'self']),
  formula: formulaSchema,
  targetRule: z.object({
    side: z.enum(['ally', 'enemy', 'self']),
    selection: z.enum(['nearest', 'lowest_hp', 'highest_threat', 'random', 'self', 'all_in_range', 'corpse_of_dead_ally', 'lord', 'all']),
    count: z.union([z.number().int().positive(), z.string()])
  }).passthrough(),
  cooldown: z.union([z.number(), z.string(), z.null()]),
  manaCost: z.number().nullable(),
  bonusVsRaceType: z.record(z.number()).optional(),
  aoeDepth: z.number().int().positive().optional(),
  battleCooldown: z.number().int().positive().optional(),
  battleSpiritBonus: z.object({
    attackMultiplier: z.number().positive(),
    minimumBattleSpirit: z.number().min(0).max(100)
  }).optional()
}).passthrough();

const combatSchema = z.object({
  hpFormula: formulaSchema,
  attackSpeed: z.number().positive(),
  leadershipCost: z.number().int().positive(),
  // Recruitment and army capacity are deliberately separate knobs.  A horde
  // can be inexpensive to field without also being inexpensive to acquire.
  recruitmentCost: z.number().int().positive().optional(),
  actions: z.array(actionSchema).min(1),
  evolutions: z.array(z.string()),
  expToUpgrade: z.number().int().positive().nullable().optional(),
  expRewardOnKill: z.number().int().positive().optional(),
  passives: z.array(z.object({
    id: z.string(),
    effect: z.string(),
    graveCount: z.number().int().positive().optional(),
    summonDiscount: z.number().min(0).max(1).optional(),
    radius: z.number().int().nonnegative().optional(),
    recoveryDiscount: z.number().min(0).max(1).optional()
  }).passthrough()).optional()
}).passthrough();

const unitSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  faction: z.string().min(1),
  raceType: z.string().min(1),
  line: z.string().min(1),
  tier: z.number().int().min(1).max(4),
  role: z.enum(['melee', 'ranged', 'caster']),
  gridFootprint: footprintSchema,
  positionModifiers: z.array(z.object({ condition: z.string(), effect: z.string() })).default([]),
  combat: combatSchema.optional()
});

const empireDefinitions = rawEmpireUnits.map((unit) => ({
  ...unit,
  faction: unit.faction ?? 'empire',
  raceType: unit.raceType ?? 'human'
}));

// The authored catalog intentionally supports rich combat data, but unknown
// properties must never disappear into a permissive schema without a review.
// Keep this registry next to the parser so adding a mechanic requires an
// explicit resolver/schema decision and a contract-test update.
const ACTION_FIELDS = new Set([
  'id', 'name', 'type', 'effectKind', 'rangeType', 'formula', 'targetRule', 'cooldown', 'manaCost',
  'aoeDepth', 'aoeRadius', 'aoeShape', 'armorPenetrationPct', 'battleCooldown', 'battleSpiritBonus',
  'bonusEffect', 'bonusIfTargetNonFrontline', 'bonusVsActionHasManaCost', 'bonusVsRaceType', 'burnDot',
  'cleanseDebuffCount', 'condition', 'control', 'critChanceBonus', 'critMultiplier', 'dot', 'duration',
  'effect', 'executeOnCritBelowHpPct', 'healingMaxHpPct', 'ignoreResistancePct', 'includeTargetNeighbors',
  'ingredientAltCast', 'ingredientCost', 'lifestealPct', 'maxActiveSummons', 'neighborEffectMultiplier',
  'onHitControl', 'onHitDebuff', 'onHitEffect', 'onKillSpread', 'reflectPct', 'splashRadius', 'summon', 'usesPerBattle'
]);
const TARGET_RULE_FIELDS = new Set(['side', 'selection', 'count', 'aoeOrigin', 'aoeShape', 'includeTargetNeighbors', 'width']);
const PASSIVE_FIELDS = new Set([
  'id', 'appliesTo', 'condition', 'cooldown', 'effect', 'formula', 'lastRites', 'maxActiveSummons', 'shape', 'trigger', 'type',
  'graveCount', 'summonDiscount', 'radius', 'recoveryDiscount'
]);

function unexpectedFields(value, allowed) {
  return Object.keys(value ?? {}).filter((field) => !allowed.has(field));
}

export function validateCombatCatalog(definitions) {
  const issues = [];
  for (const unit of definitions) for (const action of unit.combat?.actions ?? []) {
    for (const field of unexpectedFields(action, ACTION_FIELDS)) issues.push(`${unit.id}/${action.id}: unsupported action field '${field}'`);
    for (const field of unexpectedFields(action.targetRule, TARGET_RULE_FIELDS)) issues.push(`${unit.id}/${action.id}: unsupported targetRule field '${field}'`);
  }
  for (const unit of definitions) for (const passive of unit.combat?.passives ?? []) {
    for (const field of unexpectedFields(passive, PASSIVE_FIELDS)) issues.push(`${unit.id}/${passive.id}: unsupported passive field '${field}'`);
  }
  return issues;
}

function normalizeAction(action) {
  const legacyBattleSpiritBonus = String(action.bonusEffect ?? '').match(/\+([0-9.]+)%\s*attack\s*while\s*battleSpirit>([0-9.]+)/i);
  return {
    ...action,
    ...(action.cooldown === 'once_per_2_battles' && !action.battleCooldown ? { battleCooldown: 2 } : {}),
    ...(legacyBattleSpiritBonus && !action.battleSpiritBonus ? {
      battleSpiritBonus: {
        attackMultiplier: Number(legacyBattleSpiritBonus[1]) / 100,
        minimumBattleSpirit: Number(legacyBattleSpiritBonus[2])
      }
    } : {})
  };
}

function normalizePassive(passive) {
  if (passive.id !== 'last_rites' || passive.lastRites) return passive;
  const resistance = String(passive.effect ?? '').match(/\+([0-9.]+)%\s*physical\/holy\s*resist/i);
  const duration = String(passive.effect ?? '').match(/на\s*([0-9]+)\s*ход/i);
  const heal = String(passive.effect ?? '').match(/\+\s*heal\s*([0-9.]+)\s*\+\s*([0-9.]+)\s*\*\s*rs/i);
  return {
    ...passive,
    lastRites: {
      resistanceBonus: Number(resistance?.[1] ?? 0) / 100,
      resistanceTypes: ['physical', 'holy'],
      duration: Number(duration?.[1] ?? 0),
      ...(heal ? { healFormula: { base: Number(heal[1]), lordStat: 'crystalRegenSpeed', multiplier: Number(heal[2]) } } : {})
    }
  };
}

function normalizeCombatDefinition(unit) {
  if (!unit.combat) return unit;
  return {
    ...unit,
    combat: {
      ...unit.combat,
      actions: unit.combat.actions.map(normalizeAction),
      passives: unit.combat.passives?.map(normalizePassive)
    }
  };
}

function hasResourceFreeDamageAction(unit) {
  return unit.combat?.actions.some((action) => action.effectKind === 'damage'
    && (action.manaCost ?? 0) === 0
    && (action.ingredientCost ?? 0) === 0);
}

function createFallbackAttack(unit) {
  const isTruthOrderCaster = unit.line === 'truth_order';
  return {
    id: 'basic_fallback_attack',
    name: isTruthOrderCaster ? 'Слабкий розряд' : 'Базова атака',
    type: isTruthOrderCaster ? 'lightning' : 'physical',
    effectKind: 'damage',
    rangeType: isTruthOrderCaster ? 'ranged' : 'melee',
    formula: {
      base: unit.tier * 3,
      lordStat: 'battlePower',
      multiplier: unit.tier * 0.3
    },
    targetRule: { side: 'enemy', selection: 'nearest', count: 1 },
    cooldown: null,
    manaCost: null
  };
}

// Every combat unit must remain able to act after the crystal and any faction
// resources are depleted.  This also guards future catalog entries from
// accidentally shipping as resource-only casters.
const definitionsWithFallbackAttacks = [...empireDefinitions, ...rawNecropolisUnits].map(normalizeCombatDefinition).map((unit) => {
  if (!unit.combat || hasResourceFreeDamageAction(unit)) return unit;
  return {
    ...unit,
    combat: {
      ...unit.combat,
      actions: [...unit.combat.actions, createFallbackAttack(unit)]
    }
  };
});

const catalogIssues = validateCombatCatalog(definitionsWithFallbackAttacks);
if (catalogIssues.length) throw new Error(`Combat catalog validation failed:\n${catalogIssues.map((issue) => `- ${issue}`).join('\n')}`);

export const units = Object.freeze(unitSchema.array().parse(definitionsWithFallbackAttacks));
export const empireUnits = Object.freeze(units.filter((unit) => unit.faction === 'empire'));
export const necropolisUnits = Object.freeze(units.filter((unit) => unit.faction === 'necropolis'));

export function getUnit(id) {
  return units.find((unit) => unit.id === id) ?? null;
}

export function unitsByFaction(factionId) {
  return units.filter((unit) => unit.faction === factionId);
}

export function getEmpireUnit(id) {
  return getUnit(id);
}
