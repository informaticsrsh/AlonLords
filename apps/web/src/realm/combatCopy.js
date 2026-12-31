// Text for the compendium and the tactical controls. Keep numbers in the
// catalog – a different rank may carry a different value of the same passive.
const words = {
  melee: ['Ближній бій', 'Melee'],
  ranged: ['Дальній бій', 'Ranged'],
  caster: ['Заклинач', 'Caster'],
  self: ['На себе', 'Self'],
  lord: ['Лорд', 'Lord'],
  damage: ['Шкода', 'Damage'],
  heal: ['Зцілення', 'Healing'],
  buff: ['Посилення', 'Buff'],
  debuff: ['Ослаблення', 'Debuff'],
  control: ['Контроль', 'Control'],
  summon: ['Призов', 'Summon'],
  reposition: ['Зміна позиції', 'Movement'],
  lordResourceRestore: ['Заряд кристала', 'Crystal charge'],
  battleSpirit: ['Віра', 'Faith'],
  physical: ['Фізична', 'Physical'],
  holy: ['Свята', 'Holy'],
  fire: ['Вогняна', 'Fire'],
  poison: ['Отрута', 'Poison'],
  lightning: ['Блискавка', 'Lightning'],
  battlePower: ['Бойова сила', 'Battle power'],
  vitality: ['Витривалість', 'Vitality'],
  crystalRegenSpeed: ['Регенерація кристала', 'Crystal regeneration'],
  enemy: ['Вороги', 'Enemies'],
  ally: ['Союзники', 'Allies'],
  nearest: ['Найближча ціль', 'Nearest'],
  lowest_hp: ['Найменше здоров’я', 'Lowest HP'],
  highest_threat: ['Найбільша загроза', 'Highest threat'],
  random: ['Випадково', 'Random'],
  all_in_range: ['У радіусі дії', 'In range'],
  corpse_of_dead_ally: ['Могили', 'Graves'],
  all: ['Усі', 'All'],
  army_wide: ['Усе військо', 'Whole army'],
  aoe_radius: ['У зоні дії', 'In the area'],
  dot: ['Періодична шкода', 'Damage over time'],
  stun: ['Оглушення', 'Stun'],
  paralyze: ['Параліч', 'Paralysis'],
  silence: ['Мовчання', 'Silence'],
  fear: ['Страх', 'Fear'],
  charm: ['Чари', 'Charm'],
  mass_charm: ['Масові чари', 'Mass charm'],
  armor_break: ['Розкол броні', 'Armour break'],
  armor_break_aoe: ['Розкол броні', 'Armour break'],
  armor_corrode: ['Корозія броні', 'Corroded armour'],
  armor_curse: ['Прокляття броні', 'Armour curse'],
  plague: ['Чума', 'Plague'],
  burn: ['Горіння', 'Burning'],
  rot: ['Гниття', 'Rot'],
  curse_rot: ['Прокляття гниття', 'Curse of rot'],
  bodyguard_shield: ['Щит охоронця', 'Bodyguard’s shield'],
  battle_spirit_buff: ['Благословення духу', 'Blessed spirit'],
  shield: ['Освячений щит', 'Hallowed shield'],
  ground_slam: ['Землетрус', 'Ground slam'],
  mobile_shield: ['Рухомий щит', 'Mobile shield'],
  last_rites: ['Останній обряд', 'Last rites'],
  seal_grave: ['Печать могили', 'Sealed grave'],
  seal_all_graves: ['Печать вічного спокою', 'Seal of eternal rest'],
  no_resurrection: ['Без воскресіння', 'Cannot resurrect'],
  expose_weakness: ['Викриття слабкості', 'Exposed weakness'],
  interrogate: ['Допит', 'Interrogation'],
  mass_interrogate: ['Масовий допит', 'Mass interrogation'],
  paralyze_bolt: ['Паралізуючий розряд', 'Paralyzing bolt'],
  paralyze_field: ['Паралізуюче поле', 'Paralyzing field'],
  wailing_scream: ['Волаючий крик', 'Wailing scream']
};
export function term(id, uk) {
  return words[id]?.[uk ? 0 : 1] ?? id;
}

export function effectText(effect, uk) {
  const name = (words[effect.id] ?? words[effect.kind])?.[uk ? 0 : 1] ?? (uk ? 'Ефект' : 'Effect');
  const count = effect.stacks > 1 ? ' ×' + effect.stacks : '';
  const time =
    effect.duration > 0 ? ' · ' + effect.duration + (uk ? ' х.' : effect.duration === 1 ? ' turn' : ' turns') : '';
  return name + count + time;
}

export function targetText({ side, selection, count }, uk) {
  if (side === 'self') return term(selection, uk);
  const limit =
    typeof count === 'number'
      ? count
      : count?.startsWith('aoe_radius+')
        ? (uk ? 'Радіус +' : 'Radius +') + count.slice(11)
        : term(count, uk);
  return [...new Set([term(side, uk), term(selection, uk), limit])].filter(Boolean).join(' · ');
}

export function passiveText(p, uk) {
  const description = p.effect ?? '';
  const numbers = description.match(/\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  const [n, m] = numbers;
  const pct = (description.match(/(\d+(?:\.\d+)?)%/)?.[1] ?? Math.round(n * 100)) + '%';
  const titles = {
    hard_to_hit: ['Ухил у ближньому бою', 'Melee evasion', pct],
    guardian: [
      'Приймає частину шкоди сусіда',
      'Intercepts damage for an adjacent ally',
      Math.round(n * 100) + '%'
    ],
    banner_aura: [
      'Знамено підсилює атаку союзників',
      'War banner grants allied attack',
      '+' + pct + (m ? ' · ' + (uk ? 'опір' : 'resistance') + ' +' + m + '%' : '')
    ],
    shieldwall: ['Зменшує шкоду по фронту', 'Reduces front line damage', pct],
    counter_attack: ['Контратака в ближньому бою', 'Counterattack in melee'],
    steady_regen: ['Відновлює здоров’я на початку ходу', 'Restores HP at turn start', pct],
    lifesteal_on_counter: ['Лікування від контратаки', 'Life stolen on counterattack', pct],
    last_rites: [
      'Опір фізичній та святій шкоді після смерті союзника',
      'Physical and holy resistance after an ally dies',
      pct + ' · ' + p.lastRites?.duration + (uk ? ' ходи' : ' turns')
    ],
    silent_immunity: ['Імунітет до страху, німоти й чарів', 'Immune to fear, silence and charm'],
    heavy_plate: ['Відбиває отриману шкоду', 'Reflects incoming damage', pct],
    inner_sight: [
      'Виявляє прихованих, імунітет до сліпоти та ілюзій',
      'Reveals hidden units, immune to blindness and illusions'
    ],
    detect_hidden: ['Розпізнає прихованих ворогів', 'Reveals hidden enemies'],
    fear_aura: ['Аура страху знижує атаку ворогів', 'Fear aura reduces enemy attack', pct],
    bastion_aura: ['Аура бастіону зменшує отриману шкоду', 'Bastion aura reduces incoming damage', pct],
    lone_duel: ['Більше шкоди по самотній цілі', 'Bonus against isolated targets', pct],
    death_burst: ['Після загибелі отруює ворогів поблизу', 'On death, poisons nearby enemies'],
    festering_bulk: ['Опір за кожного сусіда з нежиті', 'Resistance per adjacent undead ally', pct],
    maggot_release: ['Після загибелі лишає рої личинок', 'Leaves swarms on death', p.maxActiveSummons],
    bone_bulwark: ['Опір за кожного сусіднього союзника', 'Resistance per adjacent ally', pct],
    reform: ['Шанс відновитися на місці загибелі', 'Chance to reform on the same tile', pct],
    lifedrain: ['Лікування від завданої шкоди', 'Damage returned as health', pct],
    arcane_sustain: ['Відновлення здоров’я щохід', 'HP restored each turn', pct],
    deathless_form: [
      'Один раз за бій переживає смертельний удар',
      'Survives a lethal hit once per battle',
      (description.includes('%') ? pct : n) + ' HP'
    ],
    grave_ward: [
      'Захист нежиті',
      'Undead ward',
      '+' + n + '% HP · ' + (uk ? 'опір' : 'resistance') + ' +' + m + '%'
    ],
    corrosive_field: [
      'Зменшує фізичний опір ворожого фронту',
      'Reduces enemy front line physical resistance',
      pct
    ],
    deathless_banner: [
      'Прапор підсилює атаку й опір нежиті',
      'Banner grants undead attack and resistance',
      '+' + n + '% · +' + m + '%'
    ],
    cursed_retaliation: ['Негайна контратака', 'Immediate retaliation', pct],
    incorporeal: ['Ухил від фізичної атаки', 'Physical evasion', pct],
    spirit_call: ['Шанс покликати духа після вбивства', 'Chance to call a spirit on kill', pct],
    spectral_frenzy: ['Сила атаки за кожного союзника поруч', 'Attack per adjacent ally', pct],
    call_the_bound: ['На початку бою викликає духів', 'Calls spirits at battle start', n],
    battlefield_grave: ['Могили на початку бою', 'Graves at battle start', p.graveCount ?? n],
    daily_interment: ['Щоденний збір інгредієнтів у цьому режимі не діє', 'Daily ingredient gathering is inactive in this mode'],
    grave_replenish: [`Створює могилу на вільній клітинці кожні ${p.cooldown} ходи`, `Adds a grave to a free cell every ${p.cooldown} turns`],
    corpse_defilement: [
      'Знижка на призов для некромантів ' + (p.radius ? 'у радіусі ' + p.radius + ' клітинок' : 'на всьому полі'),
      'Summoning discount for necromancers ' + (p.radius ? 'within ' + p.radius + ' cells' : 'anywhere on the field'),
      pct
    ],
    crypt_upkeep: ['Знижує вартість відновлення нежиті', 'Reduces undead recovery cost', pct]
  };
  const row = titles[p.id.toLowerCase()];
  return row ? [row[uk ? 0 : 1], row[2]].filter(Boolean).join(' · ') : description;
}
