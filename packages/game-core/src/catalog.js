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
  }),
  cooldown: z.union([z.number(), z.string(), z.null()]),
  manaCost: z.number().nullable(),
  bonusVsRaceType: z.record(z.number()).optional()
}).passthrough();

const combatSchema = z.object({
  hpFormula: formulaSchema,
  attackSpeed: z.number().positive(),
  leadershipCost: z.number().int().positive(),
  actions: z.array(actionSchema).min(1),
  evolutions: z.array(z.string()),
  expToUpgrade: z.number().int().positive().nullable().optional(),
  expRewardOnKill: z.number().int().positive().optional(),
  passives: z.array(z.object({ id: z.string(), effect: z.string() }).passthrough()).optional()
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

export const units = Object.freeze(unitSchema.array().parse([...empireDefinitions, ...rawNecropolisUnits]));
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
