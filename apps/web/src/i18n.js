export const supportedLocales = ['uk', 'en'];
export const defaultLocale = 'uk';
export const localeStorageKey = 'empire-lords.locale.v1';

const messages = {
  uk: {
    language: {
      label: 'Мова інтерфейсу',
      uk: 'Українська',
      en: 'English'
    },
    menu: {
      eyebrow: 'Імперське командування',
      title: 'Alon Lords',
      lead: 'Зберіть армію Імперії, оберіть маршрут і переживіть нескінченний забіг.',
      newGame: 'Нова гра',
      continueRun: 'Продовжити забіг',
      settings: 'Налаштування',
      currentSeed: 'Seed поточного забігу: {seed}'
    },
    faction: {
      backToMenu: '← Головне меню',
      eyebrow: 'Нова кампанія',
      title: 'Оберіть фракцію та лорда',
      listLabel: 'Список фракцій',
      lordOfFaction: 'Лорд фракції',
      lordDetails: 'Деталі лорда',
      chooseLord: 'Обрати лорда й почати',
      portrait: 'Портрет {name}',
      empire: {
        name: 'Імперія',
        feature: 'Віра',
        description: 'Починає кожен бій з 50 Віри. Віра зростає за знищення ворогів та зменшується від втрат союзників.',
        mechanic: 'Висока Віра прискорює дії армії, низька — сповільнює. Лорди Імперії по-своєму змінюють цю механіку.'
      },
      necropolis: {
        name: 'Орди Нежиті',
        feature: 'Некромантія',
        description: 'Починає похід з інгредієнтами некромантії для ритуалів, призовів і спеціальних дій.',
        mechanic: 'Нежить Некрополя повертається після бою; інгредієнти живлять заклинання та польові реакції.'
      }
    },
    campaign: {
      eyebrow: 'Кампанія · забіг',
      title: 'Воєнна рада',
      subtitle: 'Детермінований автобій · Seed {seed}',
      backToMenu: '← До головного меню',
      progressLabel: 'Прогрес забігу',
      army: 'Армія',
      deployment: 'Розстановка',
      battle: 'Бій',
      preparation: 'Підготовка до бою',
      selectedPath: 'Обраний шлях',
      completed: 'Забіг завершено',
      resourcesLabel: 'Ресурси забігу',
      lives: 'Життя',
      gold: 'Золото',
      ingredients: 'Інгредієнти',
      mines: 'Рудники',
      leadership: 'Лідерство в полі',
      difficulty: 'Складність',
      perVictory: 'перемога'
    },
    lord: {
      label: 'Лорд',
      profile: 'Профіль лорда',
      openProfile: 'Відкрити профіль лорда {name}',
      closeProfile: 'Закрити профіль лорда',
      unitRoster: 'Набір юнітів',
      factionUnits: 'Юніти фракції',
      specialStarter: 'Особливий стартовий юніт',
      hardUnlocks: 'Відкриття за складні перемоги',
      level: 'Рівень',
      experienceToLevel: 'Досвід до рівня {level}',
      skillPoints: 'Скілпойнти',
      perLevel: '+3 за рівень',
      attributes: 'Характеристики',
      availableUnits: 'Доступні юніти'
    }
  },
  en: {
    language: {
      label: 'Interface language',
      uk: 'Українська',
      en: 'English'
    },
    menu: {
      eyebrow: 'Imperial command',
      title: 'Alon Lords',
      lead: 'Build an Imperial army, choose a route, and survive an endless campaign.',
      newGame: 'New game',
      continueRun: 'Continue run',
      settings: 'Settings',
      currentSeed: 'Current run seed: {seed}'
    },
    faction: {
      backToMenu: '← Main menu',
      eyebrow: 'New campaign',
      title: 'Choose a faction and lord',
      listLabel: 'Faction list',
      lordOfFaction: 'Faction lord',
      lordDetails: 'Lord details',
      chooseLord: 'Choose lord and begin',
      portrait: 'Portrait of {name}',
      empire: {
        name: 'Empire',
        feature: 'Faith',
        description: 'Starts every battle with 50 Faith. Faith grows when enemies fall and declines when allies are lost.',
        mechanic: 'High Faith speeds up the army; low Faith slows it down. Each Empire lord changes this mechanic in a distinct way.'
      },
      necropolis: {
        name: 'Undead Hordes',
        feature: 'Necromancy',
        description: 'Begins the run with necromancy ingredients for rituals, summons, and special actions.',
        mechanic: 'Necropolis undead return after battle; ingredients fuel spells and battlefield reactions.'
      }
    },
    campaign: {
      eyebrow: 'Campaign · run',
      title: 'War council',
      subtitle: 'Deterministic auto-battle · Seed {seed}',
      backToMenu: '← Main menu',
      progressLabel: 'Run progress',
      army: 'Army',
      deployment: 'Deployment',
      battle: 'Battle',
      preparation: 'Prepare for battle',
      selectedPath: 'Selected path',
      completed: 'Run complete',
      resourcesLabel: 'Run resources',
      lives: 'Lives',
      gold: 'Gold',
      ingredients: 'Ingredients',
      mines: 'Mines',
      leadership: 'Leadership deployed',
      difficulty: 'Difficulty',
      perVictory: 'victory'
    },
    lord: {
      label: 'Lord',
      profile: 'Lord profile',
      openProfile: 'Open lord profile: {name}',
      closeProfile: 'Close lord profile',
      unitRoster: 'Unit roster',
      factionUnits: 'Faction units',
      specialStarter: 'Special starter unit',
      hardUnlocks: 'Unlocks from hard victories',
      level: 'Level',
      experienceToLevel: 'Experience to level {level}',
      skillPoints: 'Skill points',
      perLevel: '+3 per level',
      attributes: 'Attributes',
      availableUnits: 'Available units'
    }
  }
};

// Game definitions keep stable ids; language-specific display data lives here
// so simulation, save files, and balance data never depend on a locale.
const gameContent = {
  en: {
    lords: {
      empire_lord_henrik: { name: 'Henrik the Fortunate', description: 'Increases Faith gained from victories and softens the Faith lost when allies die.' },
      empire_lord_arthur: { name: 'Arthur the Merciful', description: 'Healthy allies hit wounded enemies harder and can finish them with a Mercy Strike.' },
      necro_lord_korvin: { name: 'Korvin the Renegade', description: 'Strengthens only his raised Rotten Regiment: health, action damage, and physical resistance.' },
      necro_lord_avern: { name: 'Avern the Archlich', description: 'Increases the result of Necropolis actions that spend necromancy ingredients.' },
      hybrid_lord_vaylar: { name: 'Vaylar, Warden of the Border', description: 'Commands Empire and Necropolis troops, enabling both factions’ base bonuses in one army.' }
    },
    units: {
      empire_archer_t1: 'Militia Archer', empire_archer_t2_sniper: 'Sniper', empire_archer_t2_crossbow: 'Crossbowman', empire_archer_t3_executioner: 'Executioner Marksman', empire_archer_t3_scout: 'Scout Archer', empire_archer_t3_heavy_crossbow: 'Heavy Crossbowman', empire_archer_t3_fire_crossbow: 'Fire Crossbowman', empire_archer_t4_royal_marksman: 'Royal Marksman', empire_archer_t4_falcon_marksman: 'Falcon Marksman', empire_archer_t4_plate_breaker: 'Plate Breaker', empire_archer_t4_immolator: 'Immolator',
      empire_infantry_t1: 'Man-at-Arms', empire_infantry_t2_vanguard: 'Vanguard', empire_infantry_t2_duelist: 'Duelist', empire_infantry_t3_standard_bearer: 'Standard Bearer', empire_infantry_t3_gate_warden: 'Gate Warden', empire_infantry_t3_blade_of_justice: 'Blade of Justice', empire_infantry_t3_brawl_veteran: 'Battle Veteran', empire_infantry_t4_imperial_standard_bearer: 'Imperial Standard Bearer', empire_infantry_t4_unyielding_bastion: 'Unyielding Bastion', empire_infantry_t4_synod_blade: 'Synod Blade', empire_infantry_t4_unbreakable_veteran: 'Unbreakable Veteran',
      empire_priest_t1: 'Acolyte', empire_priest_t2_healer: 'Healer', empire_priest_t2_preacher: 'Preacher', empire_priest_t3_high_healer: 'High Healer', empire_priest_t3_relic_keeper: 'Relic Keeper', empire_priest_t3_cardinal: 'Cardinal', empire_priest_t3_confessor: 'Confessor', empire_priest_t4_faith_defender: 'Defender of Faith', empire_priest_t4_crystal_keeper: 'Crystal Keeper', empire_priest_t4_patriarch: 'Patriarch', empire_priest_t4_high_confessor: 'High Confessor',
      empire_silent_t1: 'Brother of Silence', empire_silent_t2_hammerer: 'Hammerer', empire_silent_t2_undead_slayer: 'Undead Slayer', empire_silent_t3_earthquaker: 'Earthquake Tamer', empire_silent_t3_unbreakable: 'Unbreakable', empire_silent_t3_bone_burner: 'Bone Burner', empire_silent_t3_grave_keeper: 'Grave Keeper', empire_silent_t4_seismic_breaker: 'Seismic Destroyer', empire_silent_t4_wall_of_silence: 'Wall of Silence', empire_silent_t4_order_bonfire: 'Order Bonfire', empire_silent_t4_eternal_watcher: 'Guardian of Eternal Rest',
      empire_truth_t1: 'Seer', empire_truth_t2_stormcaller: 'Stormcaller', empire_truth_t2_enforcer: 'Arbiter', empire_truth_t3_storm_lord: 'Storm Lord', empire_truth_t3_thunder_herald: 'Thunder Herald', empire_truth_t3_blind_judge: 'Blind Judge', empire_truth_t3_unmasker: 'Revealer', empire_truth_t4_storm_heart: 'Heart of the Storm', empire_truth_t4_voice_of_thunder: 'Voice of Thunder', empire_truth_t4_verdict_of_the_order: 'Verdict of the Order', empire_truth_t4_debunker: 'Exposer',
      empire_inquisition_t1: 'Investigator', empire_inquisition_t2_witch_hunter: 'Witch Hunter', empire_inquisition_t2_tormentor: 'Tormentor', empire_inquisition_t3_exorcist: 'Exorcist', empire_inquisition_t3_interrogator: 'Interrogator', empire_inquisition_t3_grand_inquisitor: 'Grand Inquisitor', empire_inquisition_t3_church_executioner: 'Church Executioner', empire_inquisition_t4_arch_inquisitor: 'Arch-Inquisitor', empire_inquisition_t4_tribunal_head: 'Head of the Tribunal', empire_inquisition_t4_supreme_inquisitor: 'Supreme Inquisitor', empire_inquisition_t4_tribunal_hand: 'Hand of the Tribunal',
      empire_knight_t1: 'Squire', empire_knight_t2_heavy_cavalry: 'Heavy Cavalry', empire_knight_t2_light_cavalry: 'Light Cavalry', empire_knight_t3_heavy_lancer: 'Heavy Lancer', empire_knight_t3_stalwart_guard: 'Stalwart Guard', empire_knight_t3_lancer_scout: 'Lancer Scout', empire_knight_t3_mounted_duelist: 'Mounted Duelist', empire_knight_t4_grand_master_lance: 'Grand Master of the Lance', empire_knight_t4_iron_phalanx: 'Iron Phalanx', empire_knight_t4_shadow_rider: 'Shadow Rider', empire_knight_t4_kings_blade: "King's Blade"
    },
    actions: {
      basic_shot: 'Shot', precise_shot: 'Precise Shot', bolt_shot: 'Bolt Shot', execution: 'Execution of the Wicked', double_shot: 'Double Shot', incendiary_bolt: 'Incendiary Bolt', volley: 'Volley', sword_strike: 'Sword Strike', bodyguard_shield: 'Bodyguard Shield', quick_strike: 'Quick Strike', banner_strike: 'Sword Strike', holy_strike: 'Consecrated Strike', staff_hit: 'Staff Strike', heal: 'Healing', battle_spirit_buff: "Spirit's Blessing", mass_heal: 'Mass Healing', revive: 'Resurrection', shield: 'Consecrated Shield', heavy_strike: 'Heavy Strike', hammer_smash: 'Hammer Swing', holy_smash: 'Consecrated Strike', ground_slam: 'Earthquake', seal_grave: 'Grave Seal', seal_all_graves: 'Seal of Eternal Rest', lightning_bolt: 'Thunder Discharge', chain_lightning: 'Chain Lightning', paralyze_bolt: 'Paralyzing Discharge', paralyze_field: 'Paralyzing Field', storm_ultimate: 'Wrath of the Storm', chain_lightning_dot: 'Chain Lightning', expose_weakness: 'Expose Weakness', silence: 'Sentence of Silence', interrogate: 'Interrogation', execute_caster: 'Punishment of the Sorcerer', mass_interrogate: 'Mass Interrogation', lance_strike: 'Lance Strike', trample: 'Trampling', cavalry_raid: 'Cavalry Raid', mobile_shield: 'Mobile Shield', holy_trample: 'Consecrated Trampling'
    },
    paths: { safe: 'Quiet Road', rich: 'Golden Road', risky: 'Dangerous Pass' },
    enemyProfiles: { safe: 'Light detachment', rich: 'Medium detachment', risky: 'Heavy detachment' },
    enemyLords: {
      enemy_lord_vanguard: 'Vanguard Captain',
      enemy_lord_legionary: 'Legion Tribune',
      enemy_lord_warlord: 'Pass Warlord'
    }
  }
};

let activeLocale = defaultLocale;

// The first implementation predates the translation layer.  This dictionary
// keeps every legacy UI label localized while components are progressively
// converted to semantic translation keys.
const legacyEnglish = {
  'Профіль лорда': 'Lord profile', 'Відкрити профіль лорда': 'Open lord profile', 'Лорд': 'Lord', 'Набір юнітів': 'Unit roster', 'Юніти фракції': 'Faction units', 'Особливий стартовий юніт': 'Special starter unit', 'Відкриття за складні перемоги': 'Unlocks from hard victories',
  'Закрити профіль лорда': 'Close lord profile', 'Рівень': 'Level', 'Досвід до рівня': 'Experience to level', 'Скілпойнти': 'Skill points', '+3 за рівень': '+3 per level', 'Характеристики': 'Attributes', 'У бою:': 'In battle:', 'Покращити': 'Upgrade', 'Доступні юніти': 'Available units', 'Унікальна навичка': 'Unique skill', 'залежить від рівня': 'scales with level', 'Удар милосердя': 'Mercy Strike', 'Посилена Віра': 'Enhanced Faith', 'Умова': 'Condition', 'Додаткова шкода': 'Bonus damage', 'Страта': 'Execute', 'Віра за перемогу': 'Faith on victory', 'Втрата Віри': 'Faith loss', 'Присутність у бою': 'Battle presence', 'Віра понад 80': 'Faith above 80', 'Віра нижче 20': 'Faith below 20',
  'Дерево розвитку': 'Evolution tree', 'Закрити дерево розвитку': 'Close evolution tree', 'Деталі юніта': 'Unit details', 'Поточний стан': 'Current status', 'Здоров’я': 'Health', 'Досвід': 'Experience', 'Статус': 'Status', 'На полі': 'Deployed', 'У резерві': 'In reserve', 'Максимальний тір': 'Maximum tier', 'Звідки беруться характеристики': 'How attributes are calculated', 'Уміння': 'Abilities', 'Пасивні здібності': 'Passive abilities', 'Переглянути деталі': 'View details', 'Деталі': 'Details', 'Поточна форма': 'Current form', 'Максимальний рівень розвитку': 'Maximum evolution level',
  'Тактика юніта': 'Unit tactics', 'Закрити налаштування тактики': 'Close tactics settings', 'Умови перевіряються на початку кожного ходу.': 'Conditions are evaluated at the start of every turn.', '1. Порядок навичок та умови': '1. Ability order and conditions', '2. Пріоритет цілей: вороги': '2. Target priority: enemies', '3. Пріоритет цілей: союзники': '3. Target priority: allies', 'Стан союзників': 'Ally condition', 'Стан ворогів': 'Enemy condition', 'Поріг HP': 'HP threshold', 'Ефект навички на цілі': 'Ability effect on target', 'Заряд кристалу': 'Crystal charge', 'Поріг заряду': 'Charge threshold', 'Не враховувати': 'Ignore', 'Є союзник з HP не вище': 'An ally has HP no higher than', 'Усі союзники мають HP не нижче': 'All allies have HP no lower than', 'Є ворог з HP не вище': 'An enemy has HP no higher than', 'Усі доступні вороги мають HP не нижче': 'All available enemies have HP no lower than', 'Накладати, якщо ефекту ще немає': 'Apply if the effect is absent', 'Достатньо для навички': 'Enough for the ability', 'Не нижче': 'At least', 'Не вище': 'At most', 'Відновити ефективні налаштування': 'Restore recommended settings', 'Готово': 'Done',
  'Армії займають позиції': 'Armies take position', 'Зцілення': 'Healing', 'Посилення': 'Buff', 'Послаблення': 'Debuff', 'Контроль': 'Control', 'Юніт вибув': 'Unit defeated', 'Віра змінюється': 'Faith changes', 'Фізична шкода': 'Physical damage', 'Вогняна шкода': 'Fire damage', 'Свята шкода': 'Holy damage', 'Магічна шкода': 'Arcane damage', 'Крижана шкода': 'Ice damage', 'Отрута': 'Poison', 'Блискавка': 'Lightning', 'Відбиття': 'Reflect', 'Контратака': 'Counterattack', 'Критичний удар': 'Critical hit', 'Поле бою': 'Battlefield', 'Імперська Віра': 'Imperial Faith', 'Активні ефекти': 'Active effects', 'Наступна дія:': 'Next action:', 'дій не залишилось': 'no actions left', 'дія зараз': 'acting now', 'до дії:': 'until action:', 'без ефектів': 'no effects', 'ФРОНТ': 'FRONT', 'ТИЛ': 'REAR',
  'Зберіть армію': 'Build your army', 'Бракує золота': 'Not enough gold', 'Швидкість': 'Speed', 'Купити': 'Recruit', 'Недостатньо досвіду': 'Not enough experience', 'Недостатньо золота': 'Not enough gold', 'Налаштувати тактику': 'Configure tactics', 'Воскресити (10)': 'Revive (10)', 'Лікувати': 'Heal', 'Готово — обрати противника': 'Ready — choose an opponent', 'Розставте армію': 'Deploy your army', 'В резерв': 'Move to reserve', 'Оберіть маршрут і почніть бій': 'Choose a route and begin battle', 'Повернутися до Hub': 'Return to hub', 'Нагорода:': 'Reward:', 'загроза': 'threat', 'лідерство': 'leadership', 'реген': 'regen', 'Кристал:': 'Crystal:', 'Виставте хоча б одного живого юніта в межах лідерства': 'Deploy at least one living unit within the leadership limit',
  'Імперія': 'Empire', 'Віра': 'Faith', 'АВТОБІЙ': 'AUTO-BATTLE', 'Раунд': 'Round', 'Рейдери': 'Raiders', 'Ворожий кристал': 'Enemy crystal', 'Повтор бою': 'Battle replay', 'Автобій триває': 'Auto-battle in progress', 'Подія': 'Event', 'Керування повтором бою': 'Replay controls', 'Крок': 'Step', 'Продовжити': 'Resume', 'Пауза': 'Pause', 'Ворожа армія Імперії': 'Enemy army', 'Підсумок сутички': 'Battle summary', 'Перемога': 'Victory', 'Поразка': 'Defeat', 'Відкрито для набору:': 'Unlocked for recruitment:', 'Фінальний стан бою': 'Final battle state', 'Отриманий досвід': 'Experience earned', 'Переглянути бій ще раз': 'Watch battle again', 'Продовжити похід': 'Continue campaign', 'Почати новий забіг': 'Start a new run', 'Скинути забіг': 'Reset run', 'без нагороди': 'no reward',
  'Витривалість': 'Vitality', 'Бойова сила': 'Battle power', 'Регенерація кристалу': 'Crystal regeneration', 'Сила кристалу': 'Crystal power', 'Лідерство': 'Leadership', 'Тактика': 'Tactics', 'Ближній бій': 'Melee', 'Дальній бій': 'Ranged', 'Заклинач': 'Caster', 'Шкода': 'Damage', 'Ціль: себе': 'Target: self', 'Найближча доступна': 'Nearest available', 'Найслабша (найменше HP)': 'Weakest (lowest HP)', 'Найнебезпечніша (загроза)': 'Most dangerous (threat)', 'Випадкова': 'Random'
};

legacyEnglish['Ворожа армія'] = 'Enemy army';

const legacyUkrainian = new Map(Object.entries(legacyEnglish).map(([ukrainian, english]) => [english, ukrainian]));

function localizeLegacyText(value, locale) {
  if (typeof value !== 'string') return value;
  const [, leading = '', text = value, trailing = ''] = value.match(/^(\s*)(.*?)(\s*)$/s) ?? [];
  const source = legacyUkrainian.get(text) ?? text;
  return `${leading}${locale === 'en' ? legacyEnglish[source] ?? source : source}${trailing}`;
}

export function observeLocalizedContent(root, locale) {
  if (!root) return () => {};
  const localizeElement = (element) => {
    if (element.nodeType === 3) {
      const localized = localizeLegacyText(element.nodeValue, locale);
      if (localized !== element.nodeValue) element.nodeValue = localized;
      return;
    }
    if (element.nodeType !== 1) return;
    ['aria-label', 'title'].forEach((attribute) => {
      const value = element.getAttribute(attribute);
      const localized = localizeLegacyText(value, locale);
      if (localized !== value) element.setAttribute(attribute, localized);
    });
    element.childNodes.forEach(localizeElement);
  };
  localizeElement(root);
  const observer = new window.MutationObserver((mutations) => mutations.forEach((mutation) => {
    if (mutation.type === 'characterData') localizeElement(mutation.target);
    mutation.addedNodes.forEach(localizeElement);
  }));
  observer.observe(root, { childList: true, subtree: true, characterData: true });
  return () => observer.disconnect();
}

export function setActiveLocale(locale) {
  activeLocale = supportedLocales.includes(locale) ? locale : defaultLocale;
}

function gameTranslation(section, id, fallback) {
  return gameContent[activeLocale]?.[section]?.[id] ?? fallback;
}

export function localizeUnit(unit) {
  if (!unit) return unit;
  const unitId = unit.unitId ?? unit.id;
  return {
    ...unit,
    name: gameTranslation('units', unitId, unit.name),
    combat: unit.combat && {
      ...unit.combat,
      actions: unit.combat.actions?.map((action) => ({ ...action, name: gameTranslation('actions', action.id, action.name) }))
    }
  };
}

export function localizeLord(lord) {
  if (!lord) return lord;
  const content = gameContent[activeLocale]?.lords?.[lord.id];
  return content ? { ...lord, ...content } : lord;
}

export function localizePath(path) {
  return path ? { ...path, name: gameTranslation('paths', path.id, path.name) } : path;
}

export function localizeEnemyArmy(army, pathId) {
  return army ? {
    ...army,
    label: gameTranslation('enemyProfiles', pathId, army.label),
    lord: army.lord ? { ...army.lord, name: gameTranslation('enemyLords', army.lord.id, army.lord.name) } : army.lord,
    units: army.units?.map(localizeUnit)
  } : army;
}

function messageAtPath(locale, path) {
  return path.split('.').reduce((value, part) => value?.[part], messages[locale]);
}

export function getStoredLocale() {
  const savedLocale = window.localStorage.getItem(localeStorageKey);
  return supportedLocales.includes(savedLocale) ? savedLocale : defaultLocale;
}

export function translate(locale, key, values = {}) {
  const template = messageAtPath(locale, key) ?? messageAtPath(defaultLocale, key) ?? key;
  return template.replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? `{${name}}`));
}

export function translateActive(key, values = {}) {
  return translate(activeLocale, key, values);
}
