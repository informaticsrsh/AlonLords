const empireLordDefinitions = [
  {
    id: 'empire_lord_henrik',
    name: 'Генріх Щасливий',
    description: 'Примножує Віру за перемоги й послаблює її втрату від смертей союзників.',
    level: 1,
    leadership: 12,
    tactics: 2,
    battlePower: 3,
    vitality: 2,
    crystalVolume: 60,
    crystalRegenSpeed: 10,
    primaryFaction: 'empire',
    secondaryFactions: [],
    signatureSkill: {
      id: 'enhanced_faith',
      name: 'Посилена Віра',
      summary: 'Швидше накопичує Віру за перемоги, менше втрачає її за союзників і змінює бойову присутність залежно від Віри.',
      scalesWithLevel: true
    },
    factionBonuses: [],
    starterUnitIds: [
      'empire_infantry_t1',
      'empire_archer_t1',
      'empire_truth_t1',
      'empire_priest_t1'
    ]
  },
  {
    id: 'empire_lord_arthur',
    name: 'Артур Милосердний',
    description: 'Здорові союзники сильніше вражають поранених ворогів і можуть добити їх Ударом милосердя.',
    level: 1,
    leadership: 12,
    tactics: 2,
    battlePower: 4,
    vitality: 3,
    crystalVolume: 55,
    crystalRegenSpeed: 8,
    primaryFaction: 'empire',
    secondaryFactions: [],
    signatureSkill: {
      id: 'mercy_strike',
      name: 'Удар милосердя',
      summary: 'Здорові союзники сильніше б’ють поранених ворогів і можуть стратити майже переможену ціль.',
      scalesWithLevel: true
    },
    factionBonuses: [],
    starterUnitIds: [
      'empire_infantry_t1',
      'empire_archer_t1',
      'empire_truth_t1',
      'empire_knight_t1'
    ]
  }
];

const necropolisLordDefinitions = [
  {
    id: 'necro_lord_korvin',
    name: 'Корвін, Відступник',
    description: 'Посилює піднятий ним Гнилий полк: витривалість, шкоду та фізичний захист.',
    level: 1, leadership: 12, tactics: 2, battlePower: 3, vitality: 3, crystalVolume: 55, crystalRegenSpeed: 8,
    primaryFaction: 'necropolis', secondaryFactions: [],
    signatureSkill: {
      id: 'unliving_devotion',
      name: 'Відданість Нежиті',
      summary: 'Підсилює лише лінію Гнилого полку (necro_zombie): HP, шкоду дій та фізичний опір.',
      scalesWithLevel: true
    },
    factionBonuses: [{ id: 'unliving_devotion', trigger: 'passive', priority: 1 }],
    starterUnitIds: ['necro_zombie_t1_leper', 'necro_skeleton_t1', 'necro_cultist_t1', 'necro_gravedigger_t1']
  },
  {
    id: 'necro_lord_avern',
    name: 'Аверн, Архіліч',
    description: 'Підвищує ефективність дій, які витрачають інгредієнти некромантії.',
    level: 1, leadership: 12, tactics: 2, battlePower: 3, vitality: 2, crystalVolume: 65, crystalRegenSpeed: 10,
    primaryFaction: 'necropolis', secondaryFactions: [],
    signatureSkill: {
      id: 'necromantic_efficiency',
      name: 'Некромантична ефективність',
      summary: 'Підвищує результат дій юнітів Некрополя, що витрачають інгредієнти; альтернативний призов не масштабується.',
      scalesWithLevel: true
    },
    factionBonuses: [{ id: 'necromantic_efficiency', trigger: 'ON_ACTION_RESOLVE', priority: 6 }],
    starterUnitIds: ['necro_skeleton_t1', 'necro_vampire_t1', 'necro_plaguedoc_t1', 'necro_garrison_t1']
  },
  {
    id: 'hybrid_lord_vaylar',
    name: 'Вейлар, Хранитель Межі',
    description: 'Командує Імперією й Некрополем та відкриває обом фракціям їхні базові бонуси.',
    level: 1, leadership: 12, tactics: 2, battlePower: 3, vitality: 3, crystalVolume: 60, crystalRegenSpeed: 9,
    primaryFaction: 'empire', secondaryFactions: ['necropolis'], factionBonusGate: ['empire', 'necropolis'],
    signatureSkill: {
      id: 'border_pact',
      name: 'Пакт Межі',
      summary: 'Постійно відкриває найм і базові фракційні бонуси Імперії та Некрополя для однієї армії.',
      scalesWithLevel: false
    },
    factionBonuses: [{ id: 'border_pact', trigger: 'passive', priority: 0 }],
    starterUnitIds: ['empire_infantry_t1', 'empire_archer_t1', 'necro_skeleton_t1', 'necro_cultist_t1']
  }
];

export const lords = Object.freeze([...empireLordDefinitions, ...necropolisLordDefinitions]);
export const empireLords = Object.freeze(lords.filter((lord) => lord.primaryFaction === 'empire'));
export const necropolisLords = Object.freeze(lords.filter((lord) => lord.primaryFaction === 'necropolis'));

export const LORD_SKILL_POINTS_PER_LEVEL = 3;
export const LORD_ATTRIBUTE_UPGRADES = Object.freeze({
  leadership: { amount: 1 },
  tactics: { amount: 1 },
  battlePower: { amount: 1 },
  vitality: { amount: 1 },
  crystalVolume: { amount: 5 },
  crystalRegenSpeed: { amount: 1 }
});

export function experienceToNextLordLevel(level = 1) {
  return 50 + Math.max(0, level - 1) * 25;
}

export function createLordProgress() {
  return {
    level: 1,
    experience: 0,
    skillPoints: 0,
    attributes: Object.fromEntries(Object.keys(LORD_ATTRIBUTE_UPGRADES).map((attribute) => [attribute, 0]))
  };
}

export function normalizeLordProgress(progress) {
  const defaults = createLordProgress();
  const attributes = Object.fromEntries(Object.keys(LORD_ATTRIBUTE_UPGRADES).map((attribute) => [
    attribute,
    Math.max(0, Number(progress?.attributes?.[attribute] ?? 0) || 0)
  ]));
  // Refund ranks spent in the short-lived signature-skill version of progression.
  // That skill is now correctly driven only by the lord level.
  const legacyRefund = Math.max(0, Number(progress?.skillRank ?? 1) - 1) || 0;
  return {
    level: Math.max(1, Number(progress?.level ?? defaults.level)),
    experience: Math.max(0, Number(progress?.experience ?? defaults.experience)),
    skillPoints: Math.max(0, Number(progress?.skillPoints ?? defaults.skillPoints)) + legacyRefund,
    attributes
  };
}

export function addLordExperience(progress, amount = 0) {
  const next = normalizeLordProgress(progress);
  next.experience += Math.max(0, Number(amount) || 0);
  while (next.experience >= experienceToNextLordLevel(next.level)) {
    next.experience -= experienceToNextLordLevel(next.level);
    next.level += 1;
    next.skillPoints += LORD_SKILL_POINTS_PER_LEVEL;
  }
  return next;
}

export function getLordSkillEffects(lord) {
  const level = Math.max(1, Number(lord?.level ?? 1));
  if (lord?.id === 'empire_lord_arthur') {
    return {
      level,
      healthyAllyThreshold: Math.max(0.5, (90 - 2 * level) / 100),
      woundedTargetThreshold: Math.min(0.49, (18 + 1.6 * level) / 100),
      mercyDamageMultiplier: (15 + 2 * level) / 100,
      executeThreshold: Math.min(0.19, (6 + 0.7 * level) / 100)
    };
  }
  if (lord?.id === 'necro_lord_korvin') {
    const progress = Math.max(0, Math.min(19, level - 1)) / 19;
    return {
      level,
      hpFormulaMultiplier: 1 + (1 + 9 * progress) / 100,
      actionDamageMultiplier: 1 + (1 + 9 * progress) / 100,
      physicalResistanceBonus: 10 + 20 * progress
    };
  }
  if (lord?.id === 'necro_lord_avern') {
    return { level, ingredientEffectMultiplier: 1 + (10 + 40 * Math.max(0, Math.min(19, level - 1)) / 19) / 100 };
  }
  if (lord?.id === 'hybrid_lord_vaylar') {
    return { level, factionBonusGate: ['empire', 'necropolis'], hirePool: ['empire', 'necropolis'] };
  }
  if (lord?.id !== 'empire_lord_henrik') return { level };
  return {
    level,
    faithGainMultiplier: Math.min(1.3 + 0.03 * level, 2),
    faithLossMultiplier: Math.max(0.5, 1 - 0.02 * level),
    highFaithSpeedMultiplier: Math.min(1.5, 1.2 + 0.015 * level),
    highFaithResistanceBonus: 0.005 * level,
    highFaithCritBonus: 0.003 * level,
    lowFaithSpeedMultiplier: Math.min(1, 0.8 + 0.01 * level)
  };
}

/** Finalize per-unit modifiers declared by faction lords. */
export function getUnitFinalizeModifiers(lord, unit) {
  const skill = getLordSkillEffects(lord);
  if (lord?.id === 'necro_lord_korvin' && unit?.faction === 'necropolis' && unit.id.startsWith('necro_zombie')) {
    return {
      hpFormulaMultiplier: skill.hpFormulaMultiplier,
      actionDamageMultiplier: skill.actionDamageMultiplier,
      resistanceBonuses: { physical: skill.physicalResistanceBonus }
    };
  }
  return { hpFormulaMultiplier: 1, actionDamageMultiplier: 1, resistanceBonuses: {} };
}

/** ON_ACTION_RESOLVE modifier for effects that spend necromancy ingredients. */
export function getActionResolveMultiplier(lord, actor, action) {
  if (lord?.id !== 'necro_lord_avern' || actor?.faction !== 'necropolis' || !(action?.ingredientCost > 0)) return 1;
  return getLordSkillEffects(lord).ingredientEffectMultiplier;
}

export function getEmpireLord(id) {
  return getLord(id);
}

export function getLord(id) {
  return lords.find((lord) => lord.id === id) ?? null;
}

export function lordsByFaction(factionId) {
  return lords.filter((lord) => lord.primaryFaction === factionId);
}

export function getLordStarterUnitIds(lordId) {
  return [...(getLord(lordId)?.starterUnitIds ?? [])];
}

export function getBattleLordStats(lord) {
  if (lord.id !== 'empire_lord_henrik') return lord;
  const presence = Math.min(0.7 + 0.015 * ((lord.level ?? 1) - 1), 0.9);
  return {
    ...lord,
    battlePower: lord.battlePower * presence,
    vitality: lord.vitality * presence,
    crystalRegenSpeed: lord.crystalRegenSpeed * presence
  };
}
