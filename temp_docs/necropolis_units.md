# Фракція «Орди Нежиті» (технічний ID: `necropolis`) — повна деталізація за схемою UnitType/Action (п.6)

`faction: "necropolis"`; у грі фракція відображається як **«Орди Нежиті»**. Переважна частина її юнітів має `race_type: "undead"`, але до армії також належать живі люди та ельфи на службі некрополя. Загальна специфіка армії, закладена в самі числа й пасивки нижче:
- **Живучі, але повільні**: `attack_speed` майже всіх ліній вищий за empire-аналоги (діють рідше), натомість HP суттєво завищений відносно "стандартної" формули архетипу.
- **Отрута**: більшість ліній наносить `type:"poison"` шкоду або накладає `on_hit_debuff` з DoT, що стакається.
- **Руйнування броні**: окрема гілка майже в кожній лінії спеціалізується на `ignore_resistance_pct` і дебафах `-resist`, а не на прямій шкоді — перемога приходить поступово, через деградацію захисту ворога.
- **Заклик великої кількості істот**: лінія Кістяного легіону (дешева, `leadership_cost` від 1) і сумон-навички Некромантів/T4-гілок Чумних лікарів існують саме для того, щоб на полі одночасно стояло багато тіл.

## Фракційний бонус: Некромантія

Лорд Ордів Нежиті стартує з **10 інгредієнтами некромантії**. Поповнення: +1 інгредієнт за кожного переможеного в бою ворога, +1 за кожного власного юніта, втраченого назавжди (permanent loss). Витрата на стратегічному шарі: інгредієнти замінюють золото при наймі базових юнітів (Прокажений, Скелет-воїн) і при їхній подальшій еволюції на наступні тіри. У бою інгредієнти живлять юнітові механіки (`ingredient_cost`/`ingredient_alt_cast` — див. розділ нижче). Гравець керує витратою через окрему панель налаштувань, де для кожного типу юніта/лінії задається умова автоматичного використання інгредієнта (напр. "лікуватись при hp < 30%" або "не витрачати, поки в запасі < 5").

### Базові орієнтири (T1) за лінією
| Лінія | Архетип | speed_base | hp_formula (T1) | atk_formula (T1) | leadership_cost (T1) |
|---|---|---|---|---|---|
| 1. Гнилий полк (зомбі) | melee tank | 8 (повільний) | `50+5*vt` | `6+0.6*bp` | 3 |
| 2. Кістяний легіон (скелети) | melee/ranged swarm | 5 | `20+2*vt` | `6+1*bp` | 1 |
| 3. Вампіри | melee elite | 3 (швидкий) | `60+6*vt` | `14+1.4*bp` | 6 |
| 4. Некроманти | caster/summoner | 6 | `30+3*vt` | `4+0.4*bp` | 5 |
| 5. Чумні лікарі | ranged/caster poison | 5 | `32+3*vt` | `5+0.5*bp` | 4 |
| 6. 33-й гарнізон | melee heavy guardian | 7 | `90+9*vt` | `9+0.9*bp` | 6 |
| 7. Прокляті духи (ельфи/примари) | melee/ranged flanker | 4 | `25+2.5*vt` | `7+0.7*bp` | 3 |
| 8. Гробарі | melee weak + економічний бонус | 6 | `15+1.5*vt` | `2+0.2*bp` | 1 |

### Правила масштабування
Ідентичні до Імперії (п.6): кожен ранг = **×1.5** до hp_formula і atk_formula відносно прямого предка; гілки одного предка відрізняються навичками/типом шкоди/attack_speed, не базовими цифрами. Де гілка міняє `attack_speed`, atk-коефіцієнт додатково множиться на `new_speed/base_speed`. `exp_reward_on_kill = leadership_cost×20`. `exp_to_upgrade`: 100/220/450/`null`.

### Ліміт активних сумонів (нове поле `max_active_summons`)
Щоб призов не був необмеженим, кожна summon-дія/пасивка (`effect_kind:"summon"`) отримує нове поле `max_active_summons: int` — максимальна кількість одночасно живих істот, покликаних САМЕ цим конкретним юнітом-джерелом. Поки хоч одна раніше покликана істота цього юніта жива, наступний виклик неможливий (дія недоступна/пропускається), доки кількість не впаде нижче ліміту — через смерть покликаної істоти або кінець бою. Ліміт зростає з рангом лінії (T2→T4), відображаючи зростання майстерності заклинача, але завжди лишається кінцевим числом, а не необмеженим накопиченням.

### Витрата інгредієнтів некромантії в бою (нове поле `ingredient_cost`)
Інгредієнти некромантії (дохід від Гробарів, лінія 8) не рідкісні — просто кількість, що зростає з прокачкою Гробаря. Витрачаються вони в бою через нове поле дії `ingredient_cost: int` (окремий від `mana_cost` ресурс-пул лорда). Використання по лініях:
- **Некроманти**: усі базові summon-дії (`raise_skeleton → mass_raising → army_of_the_dead`) отримують поле `ingredient_alt_cast` — за 1 інгредієнт дію можна виконати навіть без трупа на полі (ігнорує вимогу `target_rule.selection:"corpse_of_dead_ally"`).
- **Прокляті духи**: кожен юніт лінії 7 отримує дію `channel_crystal` — за 1 інгредієнт відновлює частину `crystalVolume` лорда (духи живляться навколишньою смертю і переливають цю енергію в кристал).
- **Чумні лікарі**: кожен юніт лінії 5 отримує дію `brew_overdose` — за 1 інгредієнт наносить потужну одноразову атаку (значно сильнішу за звичайну).
- **Зомбі, Скелети, Вампіри**: кожен юніт ліній 1, 2, 3 отримує дію `consume_ingredient_heal` — за 1 інгредієнт відновлює частину власного hp.

### Резисти за замовчуванням (усі юніти лінії, якщо не вказано інше)
`resistances:{physical:0, fire:-15, holy:-25, poison:100, lightning:0}` — нежить імунна до отрути (сама розкладається), але вразлива до вогню й особливо до святої шкоди (від'ємне число = дод. шкода). Гарнізон (важка броня) і Вампіри мають окремі `physical` бонуси, вказані в блоках.

---

## ЛІНІЯ 1: Гнилий полк (зомбі, melee tank, speed_base=8)

**Порядок перетворення**: людина спершу заражається (Прокажений, T1, ще живий) — і лише потім хвороба довершує справу, піднімаючи його як повноцінного зомбі (T2+, вже `race_type:"undead"`). Це усвідомлений порядок лору: не "зомбі, який потім хворіє", а "хворий, який потім стає зомбі".

```js
// T1
{
  id:"necro_zombie_t1_leper", name:"Прокажений", class_tier:1,
  faction:"necropolis", race_type:"human",
  exp_current:0, exp_to_upgrade:100, exp_reward_on_kill:40,
  attack_speed:8,
  actions:[{ id:"contagious_bite", name:"Заразний укус", type:"poison", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>6+0.6*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1, include_target_neighbors:true}, cooldown:null, mana_cost:null,
    on_hit_debuff:{id:"rot", effect:"poison DoT (стак до 5) на ціль І на сусідні до цілі клітинки", duration:3} }],
  hp_formula:(lord)=>50+5*lord.vitality,
  resistances:{physical:0,fire:0,holy:0,poison:0,lightning:0},
  leadership_cost:2, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard", effect:"+5% до hp_formula"}],
  evolutions:["necro_zombie_t2_rotten","necro_zombie_t2_bloated"]
}

// T2A
{
  id:"necro_zombie_t2_rotten", name:"Гнилий мрець", class_tier:2,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:220, exp_reward_on_kill:100,
  attack_speed:8,
  actions:[
    { id:"rotten_bite", name:"Гнилий укус", type:"poison", effect_kind:"damage", range_type:"melee",
      formula:(lord,self)=>9+0.9*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null,
      on_hit_debuff:{id:"rot", effect:"poison DoT, стак до 5", duration:3} },
    { id:"consume_ingredient_heal", name:"Спожити інгредієнт (Загоєння)", type:"physical", effect_kind:"heal", range_type:"self",
      formula:(lord,self)=>0, target_rule:{side:"self",selection:"self",count:1}, cooldown:3, mana_cost:null, ingredient_cost:1,
      effect:"лікує 40% від максимального hp_formula" }
  ],
  hp_formula:(lord)=>75+7.5*lord.vitality,
  resistances:{physical:10,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:5, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[
    {condition:"is_own_vanguard", effect:"+10% до hp_formula (гнилі маси тримають перший ряд без штрафу, на відміну від живих військ)"}
  ],
  evolutions:["necro_zombie_t3_harbinger","necro_zombie_t3_husk"]
}

// T2B
{
  id:"necro_zombie_t2_bloated", name:"Роздутий трупак", class_tier:2,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:220, exp_reward_on_kill:100,
  attack_speed:8,
  actions:[{ id:"rotten_bite", name:"Гнилий укус", type:"poison", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>9+0.9*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null,
    on_hit_debuff:{id:"rot", effect:"poison DoT, стак до 5", duration:3} }, { id:"consume_ingredient_heal", name:"Спожити інгредієнт (Загоєння)", type:"physical", effect_kind:"heal", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"self",count:1}, cooldown:3, mana_cost:null, ingredient_cost:1, effect:"лікує 40% від максимального hp_formula" }],
  passives:[{id:"death_burst", trigger:"ON_UNIT_DEATH", effect:"вибух отрути: 50% від atk-формули по всіх ворогах у сусідніх клітинках"}],
  hp_formula:(lord)=>75+7.5*lord.vitality,
  resistances:{physical:10,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:5, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard", effect:"+10% до hp_formula"}],
  evolutions:["necro_zombie_t3_plague_barrel","necro_zombie_t3_carrier"]
}

// T3A1
{
  id:"necro_zombie_t3_harbinger", name:"Вісник мору", class_tier:3,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:450, exp_reward_on_kill:150,
  attack_speed:8,
  actions:[{ id:"chain_contagion", name:"Ланцюгова зараза", type:"poison", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>13.5+1.35*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1, include_target_neighbors:true}, cooldown:null, mana_cost:null,
    on_hit_debuff:{id:"rot", effect:"poison DoT (стак до 6); при смерті цілі стак переходить на найближчого ворога", duration:3} }, { id:"consume_ingredient_heal", name:"Спожити інгредієнт (Загоєння)", type:"physical", effect_kind:"heal", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"self",count:1}, cooldown:3, mana_cost:null, ingredient_cost:1, effect:"лікує 40% від максимального hp_formula" }],
  hp_formula:(lord)=>112.5+11.25*lord.vitality,
  resistances:{physical:5,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:8, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard", effect:"+10% до hp_formula"}],
  evolutions:["necro_zombie_t4_pandemic"]
}

// T3A2
{
  id:"necro_zombie_t3_husk", name:"Порожня оболонка", class_tier:3,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:450, exp_reward_on_kill:150,
  attack_speed:8,
  actions:[{ id:"corroding_grasp", name:"Роз'їдаюча хватка", type:"poison", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>13.5+1.35*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null,
    ignore_resistance_pct:0.4, on_hit_debuff:{id:"armor_corrode", effect:"-15% фізичного resist цілі, стакається", duration:4} }, { id:"consume_ingredient_heal", name:"Спожити інгредієнт (Загоєння)", type:"physical", effect_kind:"heal", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"self",count:1}, cooldown:3, mana_cost:null, ingredient_cost:1, effect:"лікує 40% від максимального hp_formula" }],
  passives:[{id:"festering_bulk", effect:"+8% до всіх resistances за кожен власний живий поблизу зомбі-юніт (adjacent_ally_type:undead)"}],
  hp_formula:(lord)=>112.5+11.25*lord.vitality,
  resistances:{physical:18,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:8, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard", effect:"+15% до hp_formula"}],
  evolutions:["necro_zombie_t4_rotting_bastion"]
}

// T3B1
{
  id:"necro_zombie_t3_plague_barrel", name:"Чумний бочкар", class_tier:3,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:450, exp_reward_on_kill:140,
  attack_speed:8,
  actions:[{ id:"rotten_bite", name:"Гнилий укус", type:"poison", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>13.5+1.35*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null,
    on_hit_debuff:{id:"rot", effect:"poison DoT, стак до 5", duration:3} }, { id:"consume_ingredient_heal", name:"Спожити інгредієнт (Загоєння)", type:"physical", effect_kind:"heal", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"self",count:1}, cooldown:3, mana_cost:null, ingredient_cost:1, effect:"лікує 40% від максимального hp_formula" }],
  passives:[{id:"death_burst", trigger:"ON_UNIT_DEATH", effect:"вибух отрутної хмари формою хрест (aoe_shape:cross, aoe_origin:self), 80% від atk-формули, хмара лишається 2 тіки"}],
  hp_formula:(lord)=>112.5+11.25*lord.vitality,
  resistances:{physical:12,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:7, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard", effect:"+12% до hp_formula"}],
  evolutions:["necro_zombie_t4_plague_lord"]
}

// T3B2
{
  id:"necro_zombie_t3_carrier", name:"Зомбі-носій", class_tier:3,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:450, exp_reward_on_kill:140,
  attack_speed:8,
  actions:[{ id:"rotten_bite", name:"Гнилий укус", type:"poison", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>13.5+1.35*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null,
    on_hit_debuff:{id:"rot", effect:"poison DoT, стак до 5", duration:3} }, { id:"consume_ingredient_heal", name:"Спожити інгредієнт (Загоєння)", type:"physical", effect_kind:"heal", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"self",count:1}, cooldown:3, mana_cost:null, ingredient_cost:1, effect:"лікує 40% від максимального hp_formula" }],
  passives:[{id:"maggot_release", trigger:"ON_UNIT_DEATH", max_active_summons:2, effect:"призиває 2 личинкові рої (мінізагони, leadership_cost:0, hp=15+1*vt, atk=3+0.3*bp, живуть 1 бій) у вільні сусідні клітинки"}],
  hp_formula:(lord)=>112.5+11.25*lord.vitality,
  resistances:{physical:10,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:7, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard", effect:"+10% до hp_formula"}],
  evolutions:["necro_zombie_t4_swarm_host"]
}

// T4A1
{
  id:"necro_zombie_t4_plague_lord", name:"Чумний володар", class_tier:4,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:null, exp_reward_on_kill:220,
  attack_speed:8,
  actions:[{ id:"rotten_bite", name:"Гнилий укус", type:"poison", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>20.2+2.02*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null,
    on_hit_debuff:{id:"rot", effect:"poison DoT, стак до 6", duration:3} }, { id:"consume_ingredient_heal", name:"Спожити інгредієнт (Загоєння)", type:"physical", effect_kind:"heal", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"self",count:1}, cooldown:3, mana_cost:null, ingredient_cost:1, effect:"лікує 40% від максимального hp_formula" }],
  passives:[{id:"death_burst", trigger:"ON_UNIT_DEATH", effect:"вибух отрутної хмари (aoe_shape:cross, aoe_origin:self) на 120% atk-формули, хмара лишається 3 тіки й продовжує тікати навіть без юніта"}],
  hp_formula:(lord)=>168.75+16.875*lord.vitality,
  resistances:{physical:15,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:11, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard", effect:"+15% до hp_formula"}], evolutions:[]
}

// T4A2
{
  id:"necro_zombie_t4_swarm_host", name:"Носій рою", class_tier:4,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:null, exp_reward_on_kill:210,
  attack_speed:8,
  actions:[{ id:"rotten_bite", name:"Гнилий укус", type:"poison", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>20.2+2.02*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null,
    on_hit_debuff:{id:"rot", effect:"poison DoT, стак до 6", duration:3} }, { id:"consume_ingredient_heal", name:"Спожити інгредієнт (Загоєння)", type:"physical", effect_kind:"heal", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"self",count:1}, cooldown:3, mana_cost:null, ingredient_cost:1, effect:"лікує 40% від максимального hp_formula" }],
  passives:[{id:"maggot_release", trigger:"ON_UNIT_DEATH", max_active_summons:3, effect:"призиває 3 личинкові рої (leadership_cost:0, hp=20+1.5*vt, atk=4+0.4*bp)"}],
  hp_formula:(lord)=>168.75+16.875*lord.vitality,
  resistances:{physical:12,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:10, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard", effect:"+12% до hp_formula"}], evolutions:[]
}

// T4B1
{
  id:"necro_zombie_t4_pandemic", name:"Втілення пошесті", class_tier:4,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:null, exp_reward_on_kill:230,
  attack_speed:8,
  actions:[{ id:"chain_contagion", name:"Ланцюгова зараза", type:"poison", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>20.2+2.02*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1, include_target_neighbors:true}, cooldown:null, mana_cost:null,
    ignore_resistance_pct:0.3, on_hit_debuff:{id:"rot", effect:"poison DoT (стак до 8); переходить на найближчого ворога при смерті носія стаку", duration:4} }, { id:"consume_ingredient_heal", name:"Спожити інгредієнт (Загоєння)", type:"physical", effect_kind:"heal", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"self",count:1}, cooldown:3, mana_cost:null, ingredient_cost:1, effect:"лікує 40% від максимального hp_formula" }],
  hp_formula:(lord)=>168.75+16.875*lord.vitality,
  resistances:{physical:8,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:12, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard", effect:"+10% до hp_formula"}], evolutions:[]
}

// T4B2
{
  id:"necro_zombie_t4_rotting_bastion", name:"Гниючий бастіон", class_tier:4,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:null, exp_reward_on_kill:230,
  attack_speed:8,
  actions:[{ id:"corroding_grasp", name:"Роз'їдаюча хватка", type:"poison", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>20.2+2.02*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null,
    ignore_resistance_pct:0.5, on_hit_debuff:{id:"armor_corrode", effect:"-15% фіз. resist цілі, стакається до -60%", duration:4} }, { id:"consume_ingredient_heal", name:"Спожити інгредієнт (Загоєння)", type:"physical", effect_kind:"heal", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"self",count:1}, cooldown:3, mana_cost:null, ingredient_cost:1, effect:"лікує 40% від максимального hp_formula" }],
  passives:[
    {id:"festering_bulk", effect:"+10% до всіх resistances за кожен сусідній свій undead-юніт"},
    {id:"Guardian", type:"Guardian", shape:"full", trigger:"ON_TARGET_SELECTED", effect:"redirect_pct:0.4; ворог, що влучив по гвардіану, отримує armor_corrode-стак"}
  ],
  hp_formula:(lord)=>168.75+16.875*lord.vitality,
  resistances:{physical:22,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:12, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard", effect:"+15% до hp_formula"}], evolutions:[]
}
```

---

## ЛІНІЯ 2: Кістяний легіон (скелети, дешевий рій, speed_base=5)

```js
// T1
{
  id:"necro_skeleton_t1", name:"Скелет-воїн", class_tier:1,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:100, exp_reward_on_kill:20,
  attack_speed:5,
  actions:[{ id:"bone_slash", name:"Кістяний удар", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>6+1*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null }, { id:"consume_ingredient_heal", name:"Спожити інгредієнт (Загоєння)", type:"physical", effect_kind:"heal", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"self",count:1}, cooldown:3, mana_cost:null, ingredient_cost:1, effect:"лікує 40% від максимального hp_formula" }],
  hp_formula:(lord)=>20+2*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:1, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"adjacent_ally_count(>=2)", effect:"+10% до formula (кістки тримаються юрбою)"}],
  evolutions:["necro_skeleton_t2_spear","necro_skeleton_t2_archer"]
}

// T2A
{
  id:"necro_skeleton_t2_spear", name:"Скелет-списоносець", class_tier:2,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:220, exp_reward_on_kill:40,
  attack_speed:5,
  actions:[{ id:"spear_thrust", name:"Удар списом", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>9+1.5*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1,width:2}, cooldown:null, mana_cost:null }, { id:"consume_ingredient_heal", name:"Спожити інгредієнт (Загоєння)", type:"physical", effect_kind:"heal", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"self",count:1}, cooldown:3, mana_cost:null, ingredient_cost:1, effect:"лікує 40% від максимального hp_formula" }],
  hp_formula:(lord)=>30+3*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:2, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"adjacent_ally_count(>=2)", effect:"+10% до formula"}],
  evolutions:["necro_skeleton_t3_phalanx","necro_skeleton_t3_shieldwall"]
}

// T2B
{
  id:"necro_skeleton_t2_archer", name:"Скелет-лучник", class_tier:2,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:220, exp_reward_on_kill:60,
  attack_speed:4,
  actions:[{ id:"bone_arrow", name:"Кістяна стріла", type:"physical", effect_kind:"damage", range_type:"ranged",
    formula:(lord,self)=>7.2+1.2*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null }, { id:"consume_ingredient_heal", name:"Спожити інгредієнт (Загоєння)", type:"physical", effect_kind:"heal", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"self",count:1}, cooldown:3, mana_cost:null, ingredient_cost:1, effect:"лікує 40% від максимального hp_formula" }],
  hp_formula:(lord)=>30+3*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:3, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard_unshielded", effect:"-25% до formula"}],
  evolutions:["necro_skeleton_t3_volley","necro_skeleton_t3_bonepiercer"]
}

// T3A1
{
  id:"necro_skeleton_t3_phalanx", name:"Кістяна фаланга", class_tier:3,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:450, exp_reward_on_kill:80,
  attack_speed:5,
  actions:[{ id:"spear_wall", name:"Стіна списів", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>13.5+2.25*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1,width:3}, cooldown:null, mana_cost:null }, { id:"consume_ingredient_heal", name:"Спожити інгредієнт (Загоєння)", type:"physical", effect_kind:"heal", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"self",count:1}, cooldown:3, mana_cost:null, ingredient_cost:1, effect:"лікує 40% від максимального hp_formula" }],
  passives:[{id:"guardian", trigger:"ON_TARGET_SELECTED", effect:"redirect_pct:0.35"}],
  hp_formula:(lord)=>45+4.5*lord.vitality,
  resistances:{physical:8,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:4, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"adjacent_ally_count(>=2)", effect:"+15% до formula"}],
  evolutions:["necro_skeleton_t4_endless_wall"]
}

// T3A2
{
  id:"necro_skeleton_t3_shieldwall", name:"Кістяний щитовий стрій", class_tier:3,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:450, exp_reward_on_kill:80,
  attack_speed:5,
  actions:[{ id:"spear_thrust", name:"Удар списом", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>13.5+2.25*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1,width:2}, cooldown:null, mana_cost:null }, { id:"consume_ingredient_heal", name:"Спожити інгредієнт (Загоєння)", type:"physical", effect_kind:"heal", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"self",count:1}, cooldown:3, mana_cost:null, ingredient_cost:1, effect:"лікує 40% від максимального hp_formula" }],
  passives:[{id:"bone_bulwark", effect:"+10% до всіх resistances за кожен сусідній союзник (adjacent_ally_count), без стелі"}],
  hp_formula:(lord)=>45+4.5*lord.vitality,
  resistances:{physical:10,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:4, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"adjacent_ally_count(>=2)", effect:"+15% до formula"}],
  evolutions:["necro_skeleton_t4_bulwark"]
}

// T3B1
{
  id:"necro_skeleton_t3_volley", name:"Скелет-стрілець зливи", class_tier:3,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:450, exp_reward_on_kill:100,
  attack_speed:4,
  actions:[{ id:"volley", name:"Злива стріл", type:"physical", effect_kind:"damage", range_type:"ranged",
    formula:(lord,self)=>8.7+1.45*lord.battlePower, target_rule:{side:"enemy",selection:"random",count:3}, cooldown:null, mana_cost:null }, { id:"consume_ingredient_heal", name:"Спожити інгредієнт (Загоєння)", type:"physical", effect_kind:"heal", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"self",count:1}, cooldown:3, mana_cost:null, ingredient_cost:1, effect:"лікує 40% від максимального hp_formula" }],
  hp_formula:(lord)=>45+4.5*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:5, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard_unshielded", effect:"-20% до formula"}],
  evolutions:["necro_skeleton_t4_bone_storm"]
}

// T3B2
{
  id:"necro_skeleton_t3_bonepiercer", name:"Кістяний пронизувач", class_tier:3,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:450, exp_reward_on_kill:100,
  attack_speed:4,
  actions:[{ id:"piercing_bolt", name:"Пронизливий постріл", type:"physical", effect_kind:"damage", range_type:"ranged",
    formula:(lord,self)=>10.8+1.8*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null,
    ignore_resistance_pct:0.5 }, { id:"consume_ingredient_heal", name:"Спожити інгредієнт (Загоєння)", type:"physical", effect_kind:"heal", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"self",count:1}, cooldown:3, mana_cost:null, ingredient_cost:1, effect:"лікує 40% від максимального hp_formula" }],
  hp_formula:(lord)=>45+4.5*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:5, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard_unshielded", effect:"-20% до formula"}],
  evolutions:["necro_skeleton_t4_ruinbringer"]
}

// T4A1
{
  id:"necro_skeleton_t4_endless_wall", name:"Нескінченна стіна", class_tier:4,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:null, exp_reward_on_kill:140,
  attack_speed:5,
  actions:[{ id:"spear_wall", name:"Стіна списів", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>20.2+3.38*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1,width:3}, cooldown:null, mana_cost:null }, { id:"consume_ingredient_heal", name:"Спожити інгредієнт (Загоєння)", type:"physical", effect_kind:"heal", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"self",count:1}, cooldown:3, mana_cost:null, ingredient_cost:1, effect:"лікує 40% від максимального hp_formula" }],
  passives:[
    {id:"Guardian", type:"Guardian", shape:"full", trigger:"ON_TARGET_SELECTED", effect:"redirect_pct:0.45"},
    {id:"reform", trigger:"ON_UNIT_DEATH", effect:"30% шанс наприкінці ходу відновитись на тій самій клітинці без витрат leadership (кістки просто збираються назад)"}
  ],
  hp_formula:(lord)=>67.5+6.75*lord.vitality,
  resistances:{physical:12,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:7, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"adjacent_ally_count(>=2)", effect:"+20% до formula"}], evolutions:[]
}

// T4A2
{
  id:"necro_skeleton_t4_bulwark", name:"Кістяний бастіон", class_tier:4,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:null, exp_reward_on_kill:140,
  attack_speed:5,
  actions:[{ id:"spear_thrust", name:"Удар списом", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>20.2+3.38*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1,width:2}, cooldown:null, mana_cost:null }, { id:"consume_ingredient_heal", name:"Спожити інгредієнт (Загоєння)", type:"physical", effect_kind:"heal", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"self",count:1}, cooldown:3, mana_cost:null, ingredient_cost:1, effect:"лікує 40% від максимального hp_formula" }],
  passives:[{id:"bone_bulwark", effect:"+10% до всіх resistances за кожен сусідній союзник, без стелі"}],
  hp_formula:(lord)=>67.5+6.75*lord.vitality,
  resistances:{physical:15,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:7, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"adjacent_ally_count(>=2)", effect:"+20% до formula"}], evolutions:[]
}

// T4B1
{
  id:"necro_skeleton_t4_bone_storm", name:"Кістяна буря", class_tier:4,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:null, exp_reward_on_kill:180,
  attack_speed:4,
  actions:[{ id:"storm_volley", name:"Буревій стріл", type:"physical", effect_kind:"damage", range_type:"ranged",
    formula:(lord,self)=>10.1+1.69*lord.battlePower, target_rule:{side:"enemy",selection:"all_in_range",count:"aoe_radius",aoe_shape:"row",aoe_origin:"target"}, cooldown:null, mana_cost:null }, { id:"consume_ingredient_heal", name:"Спожити інгредієнт (Загоєння)", type:"physical", effect_kind:"heal", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"self",count:1}, cooldown:3, mana_cost:null, ingredient_cost:1, effect:"лікує 40% від максимального hp_formula" }],
  hp_formula:(lord)=>67.5+6.75*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:8, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard_unshielded", effect:"-20% до formula"}], evolutions:[]
}

// T4B2
{
  id:"necro_skeleton_t4_ruinbringer", name:"Вісник руїни", class_tier:4,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:null, exp_reward_on_kill:180,
  attack_speed:4,
  actions:[{ id:"piercing_bolt", name:"Пронизливий постріл", type:"physical", effect_kind:"damage", range_type:"ranged",
    formula:(lord,self)=>12.6+2.1*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null,
    ignore_resistance_pct:0.75, on_hit_debuff:{id:"armor_break", effect:"-20% фіз. resist, стакається", duration:4} }, { id:"consume_ingredient_heal", name:"Спожити інгредієнт (Загоєння)", type:"physical", effect_kind:"heal", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"self",count:1}, cooldown:3, mana_cost:null, ingredient_cost:1, effect:"лікує 40% від максимального hp_formula" }],
  hp_formula:(lord)=>67.5+6.75*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:8, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard_unshielded", effect:"-20% до formula"}], evolutions:[]
}
```

---

## ЛІНІЯ 3: Вампіри (окрема елітна лінія, melee, speed_base=3)

```js
// T1
{
  id:"necro_vampire_t1", name:"Вампір-послушник (Тралл)", class_tier:1,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:100, exp_reward_on_kill:120,
  attack_speed:3,
  actions:[{ id:"blood_claw", name:"Кривавий кіготь", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>14+1.4*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null }, { id:"consume_ingredient_heal", name:"Спожити інгредієнт (Загоєння)", type:"physical", effect_kind:"heal", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"self",count:1}, cooldown:3, mana_cost:null, ingredient_cost:1, effect:"лікує 40% від максимального hp_formula" }],
  passives:[{id:"lifedrain", effect:"лікує себе на 25% нанесеної шкоди"}],
  hp_formula:(lord)=>60+6*lord.vitality,
  resistances:{physical:5,fire:-15,holy:-30,poison:100,lightning:0},
  leadership_cost:6, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"no_adjacent_allies", effect:"+15% до formula (вампір сильніший поодинці)"}],
  evolutions:["necro_vampire_t2_duelist","necro_vampire_t2_seducer"]
}

// T2A
{
  id:"necro_vampire_t2_duelist", name:"Вампір-дуелянт", class_tier:2,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:220, exp_reward_on_kill:180,
  attack_speed:3,
  actions:[{ id:"rending_slash", name:"Розтинаючий удар", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>21+2.1*lord.battlePower, target_rule:{side:"enemy",selection:"highest_threat",count:1}, cooldown:null, mana_cost:null, crit_chance_bonus:0.2 }, { id:"consume_ingredient_heal", name:"Спожити інгредієнт (Загоєння)", type:"physical", effect_kind:"heal", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"self",count:1}, cooldown:3, mana_cost:null, ingredient_cost:1, effect:"лікує 40% від максимального hp_formula" }],
  passives:[{id:"lifedrain", effect:"лікує себе на 30% нанесеної шкоди"}],
  hp_formula:(lord)=>90+9*lord.vitality,
  resistances:{physical:8,fire:-15,holy:-30,poison:100,lightning:0},
  leadership_cost:9, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"no_adjacent_allies", effect:"+20% до formula"}],
  evolutions:["necro_vampire_t3_bloodfang","necro_vampire_t3_nightblade"]
}

// T2B
{
  id:"necro_vampire_t2_seducer", name:"Вампір-спокусник", class_tier:2,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:220, exp_reward_on_kill:180,
  attack_speed:4,
  actions:[
    { id:"blood_claw", name:"Кривавий кіготь", type:"physical", effect_kind:"damage", range_type:"melee",
      formula:(lord,self)=>15.75+1.58*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null },
    { id:"charm", name:"Чари крові", type:"holy", effect_kind:"control", range_type:"melee",
      formula:(lord,self)=>0, target_rule:{side:"enemy",selection:"lowest_hp",count:1}, cooldown:4, mana_cost:null,
      effect:"ціль 1 тік атакує власного найближчого союзника замість ворога" }
  , { id:"consume_ingredient_heal", name:"Спожити інгредієнт (Загоєння)", type:"physical", effect_kind:"heal", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"self",count:1}, cooldown:3, mana_cost:null, ingredient_cost:1, effect:"лікує 40% від максимального hp_formula" }],
  passives:[{id:"lifedrain", effect:"лікує себе на 25% нанесеної шкоди"}],
  hp_formula:(lord)=>90+9*lord.vitality,
  resistances:{physical:5,fire:-15,holy:-30,poison:100,lightning:0},
  leadership_cost:9, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"no_adjacent_allies", effect:"+15% до formula"}],
  evolutions:["necro_vampire_t3_matriarch","necro_vampire_t3_bloodmage"]
}

// T3A1
{
  id:"necro_vampire_t3_bloodfang", name:"Кривавий Ікло", class_tier:3,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:450, exp_reward_on_kill:240,
  attack_speed:3,
  actions:[{ id:"rending_slash", name:"Розтинаючий удар", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>31.5+3.15*lord.battlePower, target_rule:{side:"enemy",selection:"highest_threat",count:1}, cooldown:null, mana_cost:null,
    crit_chance_bonus:0.3, execute_on_crit_below_hp_pct:0.2 }, { id:"consume_ingredient_heal", name:"Спожити інгредієнт (Загоєння)", type:"physical", effect_kind:"heal", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"self",count:1}, cooldown:3, mana_cost:null, ingredient_cost:1, effect:"лікує 40% від максимального hp_formula" }],
  passives:[{id:"lifedrain", effect:"лікує себе на 35% нанесеної шкоди"}],
  hp_formula:(lord)=>135+13.5*lord.vitality,
  resistances:{physical:10,fire:-15,holy:-30,poison:100,lightning:0},
  leadership_cost:12, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"no_adjacent_allies", effect:"+25% до formula"}],
  evolutions:["necro_vampire_t4_blood_baron"]
}

// T3A2
{
  id:"necro_vampire_t3_nightblade", name:"Клинок ночі", class_tier:3,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:450, exp_reward_on_kill:240,
  attack_speed:3,
  actions:[
    { id:"rending_slash", name:"Розтинаючий удар", type:"physical", effect_kind:"damage", range_type:"melee",
      formula:(lord,self)=>31.5+3.15*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null,
      bonus_if_target_non_frontline:1.5 },
    { id:"shadow_step", name:"Тіньовий крок", type:"physical", effect_kind:"reposition", range_type:"melee",
      formula:(lord,self)=>0, target_rule:{side:"self",selection:"self",count:1}, cooldown:2, mana_cost:null,
      effect:"переміщує вампіра на будь-яку вільну клітинку власної сітки без кулдауну наступної атаки" }
  , { id:"consume_ingredient_heal", name:"Спожити інгредієнт (Загоєння)", type:"physical", effect_kind:"heal", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"self",count:1}, cooldown:3, mana_cost:null, ingredient_cost:1, effect:"лікує 40% від максимального hp_formula" }],
  passives:[{id:"lifedrain", effect:"лікує себе на 30% нанесеної шкоди"}],
  hp_formula:(lord)=>135+13.5*lord.vitality,
  resistances:{physical:8,fire:-15,holy:-30,poison:100,lightning:0},
  leadership_cost:12, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"no_adjacent_allies", effect:"+25% до formula"}],
  evolutions:["necro_vampire_t4_nightstalker"]
}

// T3B1
{
  id:"necro_vampire_t3_matriarch", name:"Вампірська матріарх", class_tier:3,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:450, exp_reward_on_kill:250,
  attack_speed:4,
  actions:[
    { id:"blood_claw", name:"Кривавий кіготь", type:"physical", effect_kind:"damage", range_type:"melee",
      formula:(lord,self)=>23.6+2.36*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null },
    { id:"charm", name:"Чари крові", type:"holy", effect_kind:"control", range_type:"melee",
      formula:(lord,self)=>0, target_rule:{side:"enemy",selection:"lowest_hp",count:1}, cooldown:3, mana_cost:null,
      effect:"ціль 2 тіки атакує власних союзників; матріарх лікується на 20% шкоди, яку зачарований наносить" }
  , { id:"consume_ingredient_heal", name:"Спожити інгредієнт (Загоєння)", type:"physical", effect_kind:"heal", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"self",count:1}, cooldown:3, mana_cost:null, ingredient_cost:1, effect:"лікує 40% від максимального hp_formula" }],
  passives:[{id:"lifedrain", effect:"лікує себе на 25% нанесеної шкоди"}],
  hp_formula:(lord)=>135+13.5*lord.vitality,
  resistances:{physical:5,fire:-15,holy:-30,poison:100,lightning:0},
  leadership_cost:13, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"no_adjacent_allies", effect:"+15% до formula"}],
  evolutions:["necro_vampire_t4_progenitor"]
}

// T3B2
{
  id:"necro_vampire_t3_bloodmage", name:"Кровний маг", class_tier:3,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:450, exp_reward_on_kill:250,
  attack_speed:5,
  actions:[{ id:"blood_bolt", name:"Кривавий сгусток", type:"physical", effect_kind:"damage", range_type:"ranged",
    formula:(lord,self)=>18.9+1.89*lord.battlePower, target_rule:{side:"enemy",selection:"lowest_hp",count:1}, cooldown:null, mana_cost:null }, { id:"consume_ingredient_heal", name:"Спожити інгредієнт (Загоєння)", type:"physical", effect_kind:"heal", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"self",count:1}, cooldown:3, mana_cost:null, ingredient_cost:1, effect:"лікує 40% від максимального hp_formula" }],
  passives:[{id:"lifedrain", effect:"лікує себе на 40% нанесеної шкоди (дистанційний варіант компенсовано вищим % драйну)"}],
  hp_formula:(lord)=>135+13.5*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-30,poison:100,lightning:0},
  leadership_cost:13, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_backline", effect:"+15% до formula"}],
  evolutions:["necro_vampire_t4_hemomancer"]
}

// T4A1
{
  id:"necro_vampire_t4_blood_baron", name:"Кривавий Барон", class_tier:4,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:null, exp_reward_on_kill:360,
  attack_speed:3,
  actions:[{ id:"rending_slash", name:"Розтинаючий удар", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>47.25+4.72*lord.battlePower, target_rule:{side:"enemy",selection:"highest_threat",count:1}, cooldown:null, mana_cost:null,
    crit_chance_bonus:0.4, execute_on_crit_below_hp_pct:0.25 }, { id:"consume_ingredient_heal", name:"Спожити інгредієнт (Загоєння)", type:"physical", effect_kind:"heal", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"self",count:1}, cooldown:3, mana_cost:null, ingredient_cost:1, effect:"лікує 40% від максимального hp_formula" }],
  passives:[{id:"lifedrain", effect:"лікує себе на 45% нанесеної шкоди"}],
  hp_formula:(lord)=>202.5+20.25*lord.vitality,
  resistances:{physical:15,fire:-15,holy:-30,poison:100,lightning:0},
  leadership_cost:18, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"no_adjacent_allies", effect:"+30% до formula"}], evolutions:[]
}

// T4A2
{
  id:"necro_vampire_t4_nightstalker", name:"Нічний Мисливець", class_tier:4,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:null, exp_reward_on_kill:340,
  attack_speed:3,
  actions:[
    { id:"rending_slash", name:"Розтинаючий удар", type:"physical", effect_kind:"damage", range_type:"melee",
      formula:(lord,self)=>47.25+4.72*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null,
      bonus_if_target_non_frontline:1.8 },
    { id:"shadow_step", name:"Тіньовий крок", type:"physical", effect_kind:"reposition", range_type:"melee",
      formula:(lord,self)=>0, target_rule:{side:"self",selection:"self",count:1}, cooldown:1, mana_cost:null,
      effect:"переміщує вампіра на будь-яку вільну клітинку без кулдауну атаки" }
  , { id:"consume_ingredient_heal", name:"Спожити інгредієнт (Загоєння)", type:"physical", effect_kind:"heal", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"self",count:1}, cooldown:3, mana_cost:null, ingredient_cost:1, effect:"лікує 40% від максимального hp_formula" }],
  passives:[{id:"lifedrain", effect:"лікує себе на 35% нанесеної шкоди"}],
  hp_formula:(lord)=>202.5+20.25*lord.vitality,
  resistances:{physical:10,fire:-15,holy:-30,poison:100,lightning:0},
  leadership_cost:17, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"no_adjacent_allies", effect:"+30% до formula"}], evolutions:[]
}

// T4B1
{
  id:"necro_vampire_t4_progenitor", name:"Прародителька", class_tier:4,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:null, exp_reward_on_kill:350,
  attack_speed:4,
  actions:[
    { id:"blood_claw", name:"Кривавий кіготь", type:"physical", effect_kind:"damage", range_type:"melee",
      formula:(lord,self)=>35.4+3.54*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null },
    { id:"mass_charm", name:"Масові чари", type:"holy", effect_kind:"control", range_type:"melee",
      formula:(lord,self)=>0, target_rule:{side:"enemy",selection:"all_in_range",count:"aoe_radius"}, cooldown:5, mana_cost:null,
      effect:"усі цілі 1 тік атакують власних союзників" }
  , { id:"consume_ingredient_heal", name:"Спожити інгредієнт (Загоєння)", type:"physical", effect_kind:"heal", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"self",count:1}, cooldown:3, mana_cost:null, ingredient_cost:1, effect:"лікує 40% від максимального hp_formula" }],
  passives:[{id:"lifedrain", effect:"лікує себе на 30% нанесеної шкоди"}],
  hp_formula:(lord)=>202.5+20.25*lord.vitality,
  resistances:{physical:5,fire:-15,holy:-30,poison:100,lightning:0},
  leadership_cost:19, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"no_adjacent_allies", effect:"+20% до formula"}], evolutions:[]
}

// T4B2
{
  id:"necro_vampire_t4_hemomancer", name:"Володар крові", class_tier:4,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:null, exp_reward_on_kill:350,
  attack_speed:5,
  actions:[{ id:"blood_nova", name:"Кривава нова", type:"physical", effect_kind:"damage", range_type:"ranged",
    formula:(lord,self)=>28.4+2.84*lord.battlePower, target_rule:{side:"enemy",selection:"lowest_hp",count:1,include_target_neighbors:true}, cooldown:null, mana_cost:null }, { id:"consume_ingredient_heal", name:"Спожити інгредієнт (Загоєння)", type:"physical", effect_kind:"heal", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"self",count:1}, cooldown:3, mana_cost:null, ingredient_cost:1, effect:"лікує 40% від максимального hp_formula" }],
  passives:[{id:"lifedrain", effect:"лікує себе на 50% нанесеної шкоди"}],
  hp_formula:(lord)=>202.5+20.25*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-30,poison:100,lightning:0},
  leadership_cost:18, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_backline", effect:"+20% до formula"}], evolutions:[]
}
```

---

## ЛІНІЯ 4: Некроманти (caster/summoner, speed_base=6)

```js
// T1
{
  id:"necro_cultist_t1", name:"Учень некромантії", class_tier:1,
  faction:"necropolis", race_type:"human",
  exp_current:0, exp_to_upgrade:100, exp_reward_on_kill:100,
  attack_speed:6,
  actions:[
    { id:"withering_touch", name:"В'янучий дотик", type:"poison", effect_kind:"damage", range_type:"melee",
      formula:(lord,self)=>4+0.4*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null },
    { id:"raise_skeleton", name:"Підняти скелета", type:"physical", effect_kind:"summon", range_type:"ranged",
      formula:(lord,self)=>({hp:20+2*lord.vitality, atk:6+1*lord.battlePower}), target_rule:{side:"ally",selection:"corpse_of_dead_ally",count:1}, cooldown:5, mana_cost:15, max_active_summons:1, ingredient_alt_cast:{cost:1, effect:"дозволяє виконати дію без трупа на полі — ігнорує вимогу target_rule.selection:'corpse_of_dead_ally', призначає нову істоту на вільну клітинку"} }
  ],
  hp_formula:(lord)=>30+3*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-30,poison:100,lightning:0},
  leadership_cost:5, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard_unshielded", effect:"-25% до formula"}],
  evolutions:["necro_cultist_t2_conjurer","necro_cultist_t2_defiler"]
}

// T2A
{
  id:"necro_cultist_t2_conjurer", name:"Кістяний заклинач", class_tier:2,
  faction:"necropolis", race_type:"human",
  exp_current:0, exp_to_upgrade:220, exp_reward_on_kill:160,
  attack_speed:6,
  actions:[
    { id:"withering_touch", name:"В'янучий дотик", type:"poison", effect_kind:"damage", range_type:"melee",
      formula:(lord,self)=>6+0.6*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null },
    { id:"raise_dead", name:"Підняти мертвих", type:"physical", effect_kind:"summon", range_type:"ranged",
      formula:(lord,self)=>({hp:20+2*lord.vitality, atk:6+1*lord.battlePower}), target_rule:{side:"ally",selection:"corpse_of_dead_ally",count:2}, cooldown:6, mana_cost:22, max_active_summons:2, ingredient_alt_cast:{cost:1, effect:"дозволяє виконати дію без трупа на полі — ігнорує вимогу target_rule.selection:'corpse_of_dead_ally'"} }
  ],
  hp_formula:(lord)=>45+4.5*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-30,poison:100,lightning:0},
  leadership_cost:8, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard_unshielded", effect:"-25% до formula"}],
  evolutions:["necro_cultist_t3_bone_shepherd","necro_cultist_t3_lich"]
}

// T2B
{
  id:"necro_cultist_t2_defiler", name:"Осквернювач", class_tier:2,
  faction:"necropolis", race_type:"human",
  exp_current:0, exp_to_upgrade:220, exp_reward_on_kill:160,
  attack_speed:6,
  actions:[{ id:"corpse_blast", name:"Вибух трупа", type:"poison", effect_kind:"damage", range_type:"ranged",
    formula:(lord,self)=>9+0.9*lord.battlePower, target_rule:{side:"enemy",selection:"lowest_hp",count:1}, cooldown:null, mana_cost:null,
    ignore_resistance_pct:0.3, on_hit_debuff:{id:"armor_corrode", effect:"-15% фіз. resist", duration:3} }],
  hp_formula:(lord)=>45+4.5*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-30,poison:100,lightning:0},
  leadership_cost:8, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard_unshielded", effect:"-25% до formula"}],
  evolutions:["necro_cultist_t3_plague_herald","necro_cultist_t3_soul_render"]
}

// T3A1
{
  id:"necro_cultist_t3_bone_shepherd", name:"Пастир кісток", class_tier:3,
  faction:"necropolis", race_type:"human",
  exp_current:0, exp_to_upgrade:450, exp_reward_on_kill:220,
  attack_speed:6,
  actions:[
    { id:"withering_touch", name:"В'янучий дотик", type:"poison", effect_kind:"damage", range_type:"melee",
      formula:(lord,self)=>9+0.9*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null },
    { id:"mass_raising", name:"Масове підняття", type:"physical", effect_kind:"summon", range_type:"ranged",
      formula:(lord,self)=>({hp:30+3*lord.vitality, atk:9+1.5*lord.battlePower}), target_rule:{side:"ally",selection:"corpse_of_dead_ally",count:3}, cooldown:8, mana_cost:35, max_active_summons:3, ingredient_alt_cast:{cost:1, effect:"дозволяє виконати дію без трупа на полі — ігнорує вимогу target_rule.selection:'corpse_of_dead_ally'"} }
  ],
  hp_formula:(lord)=>67.5+6.75*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-30,poison:100,lightning:0},
  leadership_cost:11, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard_unshielded", effect:"-20% до formula"}],
  evolutions:["necro_cultist_t4_death_lord"]
}

// T3A2 (заміна: замість "Вартового могил" — Ліч, ключова гілка)
{
  id:"necro_cultist_t3_lich", name:"Ліч", class_tier:3,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:450, exp_reward_on_kill:260,
  attack_speed:6,
  actions:[{ id:"death_bolt", name:"Болт смерті", type:"poison", effect_kind:"damage", range_type:"ranged",
    formula:(lord,self)=>20+2*lord.battlePower, target_rule:{side:"enemy",selection:"lowest_hp",count:1}, cooldown:null, mana_cost:null,
    ignore_resistance_pct:0.3 }],
  passives:[
    {id:"arcane_sustain", trigger:"ON_TURN_START", effect:"лікує себе на 8% від максимального hp_formula (некромант більше не витрачає силу на підняття мертвих — вона йде на власне безсмертя)"},
    {id:"deathless_form", trigger:"ON_LETHAL_DAMAGE", cooldown:"once_per_battle", effect:"замість смерті лишається живим з 1 hp"}
  ],
  hp_formula:(lord)=>90+9*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-35,poison:100,lightning:0},
  leadership_cost:13, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard_unshielded", effect:"-15% до formula"}],
  evolutions:["necro_cultist_t4_archlich"]
}

// T3B1
{
  id:"necro_cultist_t3_plague_herald", name:"Оракул чуми", class_tier:3,
  faction:"necropolis", race_type:"human",
  exp_current:0, exp_to_upgrade:450, exp_reward_on_kill:230,
  attack_speed:6,
  actions:[{ id:"plague_nova", name:"Чумна нова", type:"poison", effect_kind:"damage", range_type:"ranged",
    formula:(lord,self)=>13.5+1.35*lord.battlePower, target_rule:{side:"enemy",selection:"lowest_hp",count:1,include_target_neighbors:true,aoe_shape:"diagonal",aoe_origin:"target"}, cooldown:null, mana_cost:null,
    on_hit_debuff:{id:"rot", effect:"poison DoT, стак до 4", duration:3} }],
  hp_formula:(lord)=>67.5+6.75*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-30,poison:100,lightning:0},
  leadership_cost:12, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard_unshielded", effect:"-20% до formula"}],
  evolutions:["necro_cultist_t4_plague_prophet"]
}

// T3B2
{
  id:"necro_cultist_t3_soul_render", name:"Розривач душ", class_tier:3,
  faction:"necropolis", race_type:"human",
  exp_current:0, exp_to_upgrade:450, exp_reward_on_kill:230,
  attack_speed:6,
  actions:[{ id:"soul_rend", name:"Розрив душі", type:"poison", effect_kind:"damage", range_type:"ranged",
    formula:(lord,self)=>13.5+1.35*lord.battlePower, target_rule:{side:"enemy",selection:"lowest_hp",count:1}, cooldown:null, mana_cost:null,
    ignore_resistance_pct:0.5, on_hit_debuff:{id:"armor_corrode", effect:"-20% фіз. resist, стакається до -60%", duration:4} }],
  hp_formula:(lord)=>67.5+6.75*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-30,poison:100,lightning:0},
  leadership_cost:12, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard_unshielded", effect:"-20% до formula"}],
  evolutions:["necro_cultist_t4_soul_reaper"]
}

// T4A1 (спадкоємець Пастиря кісток — фінальний саммонер-бафер, поглинув ауру колишнього "Вартового могил")
{
  id:"necro_cultist_t4_death_lord", name:"Владика мертвих", class_tier:4,
  faction:"necropolis", race_type:"human",
  exp_current:0, exp_to_upgrade:null, exp_reward_on_kill:330,
  attack_speed:6,
  actions:[
    { id:"withering_touch", name:"В'янучий дотик", type:"poison", effect_kind:"damage", range_type:"melee",
      formula:(lord,self)=>13.5+1.35*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null },
    { id:"army_of_the_dead", name:"Армія мертвих", type:"physical", effect_kind:"summon", range_type:"ranged",
      formula:(lord,self)=>({hp:30+3*lord.vitality, atk:9+1.5*lord.battlePower}), target_rule:{side:"ally",selection:"corpse_of_dead_ally",count:"all"}, cooldown:"once_per_battle", mana_cost:60, max_active_summons:10, ingredient_alt_cast:{cost:1, effect:"дозволяє виконати дію без трупа на полі — ігнорує вимогу target_rule.selection:'corpse_of_dead_ally'"} }
  ],
  passives:[{id:"grave_ward", trigger:"ON_TURN_START", applies_to:"усі свої undead-юніти на всьому полі", effect:"+15% hp_formula, +8% усі resistances"}],
  hp_formula:(lord)=>101.2+10.12*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-30,poison:100,lightning:0},
  leadership_cost:17, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard_unshielded", effect:"-15% до formula"}], evolutions:[]
}

// T4A2 (спадкоємець Ліча — без сумонів, чиста руйнівна сила й виживання)
{
  id:"necro_cultist_t4_archlich", name:"Архіліч", class_tier:4,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:null, exp_reward_on_kill:340,
  attack_speed:6,
  actions:[
    { id:"death_bolt", name:"Болт смерті", type:"poison", effect_kind:"damage", range_type:"ranged",
      formula:(lord,self)=>30+3*lord.battlePower, target_rule:{side:"enemy",selection:"lowest_hp",count:1}, cooldown:null, mana_cost:null,
      ignore_resistance_pct:0.4 },
    { id:"soul_nova", name:"Нова душ", type:"poison", effect_kind:"damage", range_type:"ranged",
      formula:(lord,self)=>18+1.8*lord.battlePower, target_rule:{side:"enemy",selection:"lowest_hp",count:1,include_target_neighbors:true,aoe_shape:"circle",aoe_origin:"target"}, cooldown:4, mana_cost:null, ignore_resistance_pct:0.4 }
  ],
  passives:[
    {id:"arcane_sustain", trigger:"ON_TURN_START", effect:"лікує себе на 12% від максимального hp_formula"},
    {id:"deathless_form", trigger:"ON_LETHAL_DAMAGE", cooldown:"once_per_battle", effect:"замість смерті лишається живим з 15% hp"}
  ],
  hp_formula:(lord)=>135+13.5*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-35,poison:100,lightning:0},
  leadership_cost:18, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard_unshielded", effect:"-10% до formula"}], evolutions:[]
}

// T4B1
{
  id:"necro_cultist_t4_plague_prophet", name:"Пророк мору", class_tier:4,
  faction:"necropolis", race_type:"human",
  exp_current:0, exp_to_upgrade:null, exp_reward_on_kill:310,
  attack_speed:6,
  actions:[{ id:"world_plague", name:"Світова чума", type:"poison", effect_kind:"damage", range_type:"ranged",
    formula:(lord,self)=>10.1+1.01*lord.battlePower, target_rule:{side:"enemy",selection:"all",count:"all"}, cooldown:"once_per_battle", mana_cost:50,
    on_hit_debuff:{id:"rot", effect:"poison DoT, стак до 4, усьому полю ворогів", duration:4} }],
  hp_formula:(lord)=>101.2+10.12*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-30,poison:100,lightning:0},
  leadership_cost:16, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard_unshielded", effect:"-15% до formula"}], evolutions:[]
}

// T4B2
{
  id:"necro_cultist_t4_soul_reaper", name:"Женець душ", class_tier:4,
  faction:"necropolis", race_type:"human",
  exp_current:0, exp_to_upgrade:null, exp_reward_on_kill:310,
  attack_speed:6,
  actions:[{ id:"soul_harvest", name:"Жнива душ", type:"poison", effect_kind:"damage", range_type:"ranged",
    formula:(lord,self)=>20.2+2.02*lord.battlePower, target_rule:{side:"enemy",selection:"lowest_hp",count:1}, cooldown:null, mana_cost:null,
    ignore_resistance_pct:0.7, execute_on_crit_below_hp_pct:0.2, on_hit_debuff:{id:"armor_corrode", effect:"-25% фіз. resist, стакається", duration:4} }],
  hp_formula:(lord)=>101.2+10.12*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-30,poison:100,lightning:0},
  leadership_cost:16, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard_unshielded", effect:"-15% до formula"}], evolutions:[]
}
```

---

## ЛІНІЯ 5: Чумні лікарі (ranged/caster, disease dmg, speed_base=5)

```js
// T1
{
  id:"necro_plaguedoc_t1", name:"Чумний лікар", class_tier:1,
  faction:"necropolis", race_type:"human",
  exp_current:0, exp_to_upgrade:100, exp_reward_on_kill:80,
  attack_speed:5,
  actions:[{ id:"plague_bolt", name:"Чумний болт", type:"poison", effect_kind:"damage", range_type:"ranged",
    formula:(lord,self)=>5+0.5*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null,
    on_hit_debuff:{id:"plague", effect:"poison DoT, стак до 4", duration:3} }, { id:"brew_overdose", name:"Передозування вар'ва", type:"poison", effect_kind:"damage", range_type:"ranged", formula:(lord,self)=>12.5+1.25*lord.battlePower, target_rule:{side:"enemy",selection:"lowest_hp",count:1}, cooldown:4, mana_cost:null, ingredient_cost:1, ignore_resistance_pct:0.5 }],
  hp_formula:(lord)=>32+3*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:4, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard_unshielded", effect:"-25% до formula"}],
  evolutions:["necro_plaguedoc_t2_poisoner","necro_plaguedoc_t2_miasma"]
}

// T2A
{
  id:"necro_plaguedoc_t2_poisoner", name:"Отруйник", class_tier:2,
  faction:"necropolis", race_type:"human",
  exp_current:0, exp_to_upgrade:220, exp_reward_on_kill:120,
  attack_speed:5,
  actions:[{ id:"venom_bolt", name:"Отруйний болт", type:"poison", effect_kind:"damage", range_type:"ranged",
    formula:(lord,self)=>7.5+0.75*lord.battlePower, target_rule:{side:"enemy",selection:"lowest_hp",count:1}, cooldown:null, mana_cost:null,
    ignore_resistance_pct:0.3, on_hit_debuff:{id:"plague", effect:"поглиблений DoT, стак до 6", duration:4} }, { id:"brew_overdose", name:"Передозування вар'ва", type:"poison", effect_kind:"damage", range_type:"ranged", formula:(lord,self)=>18.75+1.875*lord.battlePower, target_rule:{side:"enemy",selection:"lowest_hp",count:1}, cooldown:4, mana_cost:null, ingredient_cost:1, ignore_resistance_pct:0.5 }],
  hp_formula:(lord)=>48+4.5*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:6, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard_unshielded", effect:"-20% до formula"}],
  evolutions:["necro_plaguedoc_t3_venomsmith","necro_plaguedoc_t3_corroder"]
}

// T2B
{
  id:"necro_plaguedoc_t2_miasma", name:"Розповсюджувач мору", class_tier:2,
  faction:"necropolis", race_type:"human",
  exp_current:0, exp_to_upgrade:220, exp_reward_on_kill:120,
  attack_speed:5,
  actions:[{ id:"miasma_cloud", name:"Хмара міазмів", type:"poison", effect_kind:"damage", range_type:"ranged",
    formula:(lord,self)=>6.4+0.64*lord.battlePower, target_rule:{side:"enemy",selection:"lowest_hp",count:1,include_target_neighbors:true,aoe_shape:"circle",aoe_origin:"target"}, cooldown:null, mana_cost:null,
    on_hit_debuff:{id:"plague", effect:"poison DoT, стак до 3, поширюється на нового сусіда щотік", duration:4} }, { id:"brew_overdose", name:"Передозування вар'ва", type:"poison", effect_kind:"damage", range_type:"ranged", formula:(lord,self)=>18.75+1.875*lord.battlePower, target_rule:{side:"enemy",selection:"lowest_hp",count:1}, cooldown:4, mana_cost:null, ingredient_cost:1, ignore_resistance_pct:0.5 }],
  hp_formula:(lord)=>48+4.5*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:7, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard_unshielded", effect:"-20% до formula"}],
  evolutions:["necro_plaguedoc_t3_plaguebringer","necro_plaguedoc_t3_ratcatcher"]
}

// T3A1
{
  id:"necro_plaguedoc_t3_venomsmith", name:"Отрутник-майстер", class_tier:3,
  faction:"necropolis", race_type:"human",
  exp_current:0, exp_to_upgrade:450, exp_reward_on_kill:180,
  attack_speed:5,
  actions:[{ id:"venom_bolt", name:"Отруйний болт", type:"poison", effect_kind:"damage", range_type:"ranged",
    formula:(lord,self)=>11.2+1.12*lord.battlePower, target_rule:{side:"enemy",selection:"lowest_hp",count:1}, cooldown:null, mana_cost:null,
    ignore_resistance_pct:0.3, execute_on_crit_below_hp_pct:0.2, on_hit_debuff:{id:"plague", effect:"DoT, стак до 6", duration:4} }, { id:"brew_overdose", name:"Передозування вар'ва", type:"poison", effect_kind:"damage", range_type:"ranged", formula:(lord,self)=>28.125+2.8125*lord.battlePower, target_rule:{side:"enemy",selection:"lowest_hp",count:1}, cooldown:4, mana_cost:null, ingredient_cost:1, ignore_resistance_pct:0.5 }],
  hp_formula:(lord)=>72+6.75*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:9, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard_unshielded", effect:"-15% до formula"}],
  evolutions:["necro_plaguedoc_t4_deathbringer"]
}

// T3A2
{
  id:"necro_plaguedoc_t3_corroder", name:"Кислотник", class_tier:3,
  faction:"necropolis", race_type:"human",
  exp_current:0, exp_to_upgrade:450, exp_reward_on_kill:180,
  attack_speed:5,
  actions:[{ id:"acid_spray", name:"Кислотний плювок", type:"poison", effect_kind:"damage", range_type:"ranged",
    formula:(lord,self)=>11.2+1.12*lord.battlePower, target_rule:{side:"enemy",selection:"lowest_hp",count:1}, cooldown:null, mana_cost:null,
    ignore_resistance_pct:0.6, on_hit_debuff:{id:"armor_corrode", effect:"-20% фіз. resist, стак до -60%", duration:5} }, { id:"brew_overdose", name:"Передозування вар'ва", type:"poison", effect_kind:"damage", range_type:"ranged", formula:(lord,self)=>28.125+2.8125*lord.battlePower, target_rule:{side:"enemy",selection:"lowest_hp",count:1}, cooldown:4, mana_cost:null, ingredient_cost:1, ignore_resistance_pct:0.5 }],
  hp_formula:(lord)=>72+6.75*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:9, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard_unshielded", effect:"-15% до formula"}],
  evolutions:["necro_plaguedoc_t4_acidlord"]
}

// T3B1
{
  id:"necro_plaguedoc_t3_plaguebringer", name:"Носій пошесті", class_tier:3,
  faction:"necropolis", race_type:"human",
  exp_current:0, exp_to_upgrade:450, exp_reward_on_kill:190,
  attack_speed:5,
  actions:[{ id:"growing_miasma", name:"Зростаючий міазм", type:"poison", effect_kind:"damage", range_type:"ranged",
    formula:(lord,self)=>9.6+0.96*lord.battlePower, target_rule:{side:"enemy",selection:"lowest_hp",count:1,include_target_neighbors:true,aoe_shape:"circle",aoe_origin:"target"}, cooldown:null, mana_cost:null,
    on_hit_debuff:{id:"plague", effect:"DoT, стак до 4, хмара збільшує радіус щотік", duration:5} }, { id:"brew_overdose", name:"Передозування вар'ва", type:"poison", effect_kind:"damage", range_type:"ranged", formula:(lord,self)=>28.125+2.8125*lord.battlePower, target_rule:{side:"enemy",selection:"lowest_hp",count:1}, cooldown:4, mana_cost:null, ingredient_cost:1, ignore_resistance_pct:0.5 }],
  hp_formula:(lord)=>72+6.75*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:10, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard_unshielded", effect:"-15% до formula"}],
  evolutions:["necro_plaguedoc_t4_pandemic_avatar"]
}

// T3B2
{
  id:"necro_plaguedoc_t3_ratcatcher", name:"Щуролов", class_tier:3,
  faction:"necropolis", race_type:"human",
  exp_current:0, exp_to_upgrade:450, exp_reward_on_kill:190,
  attack_speed:5,
  actions:[
    { id:"plague_bolt", name:"Чумний болт", type:"poison", effect_kind:"damage", range_type:"ranged",
      formula:(lord,self)=>11.2+1.12*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null,
      on_hit_debuff:{id:"plague", effect:"DoT, стак до 4", duration:3} },
    { id:"summon_rats", name:"Заклик щурів", type:"poison", effect_kind:"summon", range_type:"ranged",
      formula:(lord,self)=>({hp:12+1*lord.vitality, atk:3+0.3*lord.battlePower}), target_rule:{side:"ally",selection:"corpse_of_dead_ally",count:2}, cooldown:5, mana_cost:18, max_active_summons:2 }
  , { id:"brew_overdose", name:"Передозування вар'ва", type:"poison", effect_kind:"damage", range_type:"ranged", formula:(lord,self)=>28.125+2.8125*lord.battlePower, target_rule:{side:"enemy",selection:"lowest_hp",count:1}, cooldown:4, mana_cost:null, ingredient_cost:1, ignore_resistance_pct:0.5 }],
  hp_formula:(lord)=>72+6.75*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:10, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard_unshielded", effect:"-15% до formula"}],
  evolutions:["necro_plaguedoc_t4_ratking"]
}

// T4A1
{
  id:"necro_plaguedoc_t4_deathbringer", name:"Вісник смерті", class_tier:4,
  faction:"necropolis", race_type:"human",
  exp_current:0, exp_to_upgrade:null, exp_reward_on_kill:280,
  attack_speed:5,
  actions:[{ id:"venom_bolt", name:"Отруйний болт", type:"poison", effect_kind:"damage", range_type:"ranged",
    formula:(lord,self)=>16.9+1.69*lord.battlePower, target_rule:{side:"enemy",selection:"lowest_hp",count:1}, cooldown:null, mana_cost:null,
    ignore_resistance_pct:0.4, execute_on_crit_below_hp_pct:0.3, crit_chance_bonus:0.25, on_hit_debuff:{id:"plague", effect:"DoT, стак до 8", duration:4} }, { id:"brew_overdose", name:"Передозування вар'ва", type:"poison", effect_kind:"damage", range_type:"ranged", formula:(lord,self)=>42.1875+4.21875*lord.battlePower, target_rule:{side:"enemy",selection:"lowest_hp",count:1}, cooldown:4, mana_cost:null, ingredient_cost:1, ignore_resistance_pct:0.5 }],
  hp_formula:(lord)=>108+10.12*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:14, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard_unshielded", effect:"-10% до formula"}], evolutions:[]
}

// T4A2
{
  id:"necro_plaguedoc_t4_acidlord", name:"Володар кислоти", class_tier:4,
  faction:"necropolis", race_type:"human",
  exp_current:0, exp_to_upgrade:null, exp_reward_on_kill:260,
  attack_speed:5,
  actions:[{ id:"acid_spray", name:"Кислотний плювок", type:"poison", effect_kind:"damage", range_type:"ranged",
    formula:(lord,self)=>16.9+1.69*lord.battlePower, target_rule:{side:"enemy",selection:"lowest_hp",count:1}, cooldown:null, mana_cost:null,
    ignore_resistance_pct:0.8, on_hit_debuff:{id:"armor_corrode", effect:"-25% фіз. resist, без стелі стаку", duration:5} }, { id:"brew_overdose", name:"Передозування вар'ва", type:"poison", effect_kind:"damage", range_type:"ranged", formula:(lord,self)=>42.1875+4.21875*lord.battlePower, target_rule:{side:"enemy",selection:"lowest_hp",count:1}, cooldown:4, mana_cost:null, ingredient_cost:1, ignore_resistance_pct:0.5 }],
  passives:[{id:"corrosive_field", trigger:"ON_TURN_START", applies_to:"весь ворожий фронт", effect:"-3% фіз. resist щотік, некумулятивно з власним on_hit_debuff"}],
  hp_formula:(lord)=>108+10.12*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:13, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard_unshielded", effect:"-10% до formula"}], evolutions:[]
}

// T4B1
{
  id:"necro_plaguedoc_t4_pandemic_avatar", name:"Аватар пандемії", class_tier:4,
  faction:"necropolis", race_type:"human",
  exp_current:0, exp_to_upgrade:null, exp_reward_on_kill:270,
  attack_speed:5,
  actions:[{ id:"field_miasma", name:"Польовий міазм", type:"poison", effect_kind:"damage", range_type:"ranged",
    formula:(lord,self)=>14.4+1.44*lord.battlePower, target_rule:{side:"enemy",selection:"lowest_hp",count:1,include_target_neighbors:true,aoe_shape:"circle",aoe_origin:"target"}, cooldown:null, mana_cost:null,
    on_hit_debuff:{id:"plague", effect:"DoT, стак до 6, хмара поширюється на все поле за 3 тіки", duration:6} }, { id:"brew_overdose", name:"Передозування вар'ва", type:"poison", effect_kind:"damage", range_type:"ranged", formula:(lord,self)=>42.1875+4.21875*lord.battlePower, target_rule:{side:"enemy",selection:"lowest_hp",count:1}, cooldown:4, mana_cost:null, ingredient_cost:1, ignore_resistance_pct:0.5 }],
  hp_formula:(lord)=>108+10.12*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:14, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard_unshielded", effect:"-10% до formula"}], evolutions:[]
}

// T4B2
{
  id:"necro_plaguedoc_t4_ratking", name:"Щурячий король", class_tier:4,
  faction:"necropolis", race_type:"human",
  exp_current:0, exp_to_upgrade:null, exp_reward_on_kill:270,
  attack_speed:5,
  actions:[
    { id:"plague_bolt", name:"Чумний болт", type:"poison", effect_kind:"damage", range_type:"ranged",
      formula:(lord,self)=>16.9+1.69*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null,
      on_hit_debuff:{id:"plague", effect:"DoT, стак до 6", duration:4} },
    { id:"summon_rat_swarm", name:"Заклик рою щурів", type:"poison", effect_kind:"summon", range_type:"ranged",
      formula:(lord,self)=>({hp:18+1.5*lord.vitality, atk:4.5+0.45*lord.battlePower}), target_rule:{side:"ally",selection:"corpse_of_dead_ally",count:4}, cooldown:6, mana_cost:30, max_active_summons:4 }
  , { id:"brew_overdose", name:"Передозування вар'ва", type:"poison", effect_kind:"damage", range_type:"ranged", formula:(lord,self)=>42.1875+4.21875*lord.battlePower, target_rule:{side:"enemy",selection:"lowest_hp",count:1}, cooldown:4, mana_cost:null, ingredient_cost:1, ignore_resistance_pct:0.5 }],
  hp_formula:(lord)=>108+10.12*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:13, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard_unshielded", effect:"-10% до formula"}], evolutions:[]
}
```

---

## ЛІНІЯ 6: 33-й гарнізон (елітні полеглі люди-охоронці некроманта, melee heavy, speed_base=7)

**Лор**: сотні років тому загін з 33 солдатів вирушив схопити молодого некроманта — і не повернувся. Замість полону вони отримали вічну службу: тіла не гниють, як у звичайної нежиті, а зберігають повну броню й дисципліну. Досі йдуть у бій під тим самим прапором, що й тоді.

```js
// T1
{
  id:"necro_garrison_t1", name:"Вартовий 33-го", class_tier:1,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:100, exp_reward_on_kill:120,
  attack_speed:7,
  actions:[{ id:"disciplined_strike", name:"Дисциплінований удар", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>9+0.9*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null }],
  passives:[{id:"guardian", trigger:"ON_TARGET_SELECTED", effect:"redirect_pct:0.4 (прикриває будь-якого сусіднього союзника за поточною логікою ядра)"}],
  hp_formula:(lord)=>90+9*lord.vitality,
  resistances:{physical:20,fire:-10,holy:-20,poison:100,lightning:0},
  leadership_cost:6, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard", effect:"+15% до всіх resistances (роками тримали стрій)"}],
  evolutions:["necro_garrison_t2_oathbreaker","necro_garrison_t2_bannerman"]
}

// T2A
{
  id:"necro_garrison_t2_oathbreaker", name:"Клятвопорушник", class_tier:2,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:220, exp_reward_on_kill:180,
  attack_speed:7,
  actions:[{ id:"broken_oath_strike", name:"Удар зламаної клятви", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>13.5+1.35*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null,
    ignore_resistance_pct:0.4, on_hit_debuff:{id:"armor_break", effect:"-15% фіз. resist, стак", duration:4} }],
  hp_formula:(lord)=>135+13.5*lord.vitality,
  resistances:{physical:22,fire:-10,holy:-20,poison:100,lightning:0},
  leadership_cost:9, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard", effect:"+15% до всіх resistances"}],
  evolutions:["necro_garrison_t3_ironoath","necro_garrison_t3_doomguard"]
}

// T2B
{
  id:"necro_garrison_t2_bannerman", name:"Прапороносець мертвих", class_tier:2,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:220, exp_reward_on_kill:180,
  attack_speed:7,
  actions:[{ id:"disciplined_strike", name:"Дисциплінований удар", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>13.5+1.35*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1,width:2}, cooldown:null, mana_cost:null }],
  passives:[{id:"deathless_banner", trigger:"ON_TURN_START", applies_to:"усі свої undead-юніти в радіусі 2", effect:"+8% до formula атаки, +5% усі resistances"}],
  hp_formula:(lord)=>135+13.5*lord.vitality,
  resistances:{physical:18,fire:-10,holy:-20,poison:100,lightning:0},
  leadership_cost:9, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard", effect:"+15% до всіх resistances"}],
  evolutions:["necro_garrison_t3_deathless_captain","necro_garrison_t3_wraithbanner"]
}

// T3A1
{
  id:"necro_garrison_t3_ironoath", name:"Залізна клятва", class_tier:3,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:450, exp_reward_on_kill:260,
  attack_speed:7,
  actions:[{ id:"broken_oath_strike", name:"Удар зламаної клятви", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>20.2+2.02*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null,
    ignore_resistance_pct:0.6, on_hit_debuff:{id:"armor_break", effect:"-20% фіз. resist, стак до -60%", duration:4} }],
  passives:[{id:"guardian", trigger:"ON_TARGET_SELECTED", effect:"redirect_pct:0.45"}],
  hp_formula:(lord)=>202.5+20.25*lord.vitality,
  resistances:{physical:26,fire:-10,holy:-20,poison:100,lightning:0},
  leadership_cost:12, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard", effect:"+18% до всіх resistances"}],
  evolutions:["necro_garrison_t4_grand_oathkeeper"]
}

// T3A2
{
  id:"necro_garrison_t3_doomguard", name:"Страж прокляття", class_tier:3,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:450, exp_reward_on_kill:260,
  attack_speed:7,
  actions:[{ id:"counter_strike", name:"Контрудар прокляття", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>20.2+2.02*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null }],
  passives:[{id:"cursed_retaliation", trigger:"ON_DAMAGE_DEALT", condition:"attacker targeted self", effect:"негайно контратакує на 60% formula, ігноруючи чергу attack_speed"}],
  hp_formula:(lord)=>202.5+20.25*lord.vitality,
  resistances:{physical:24,fire:-10,holy:-20,poison:100,lightning:0},
  leadership_cost:12, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard", effect:"+18% до всіх resistances"}],
  evolutions:["necro_garrison_t4_eternal_champion"]
}

// T3B1
{
  id:"necro_garrison_t3_deathless_captain", name:"Безсмертний капітан", class_tier:3,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:450, exp_reward_on_kill:270,
  attack_speed:7,
  actions:[
    { id:"disciplined_strike", name:"Дисциплінований удар", type:"physical", effect_kind:"damage", range_type:"melee",
      formula:(lord,self)=>20.2+2.02*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1,width:2}, cooldown:null, mana_cost:null },
    { id:"rally_the_fallen", name:"Згуртувати полеглих", type:"physical", effect_kind:"summon", range_type:"ranged",
      formula:(lord,self)=>({hp:20+2*lord.vitality, atk:6+1*lord.battlePower}), target_rule:{side:"ally",selection:"corpse_of_dead_ally",count:1}, cooldown:5, mana_cost:null, max_active_summons:1 }
  ],
  passives:[{id:"deathless_banner", trigger:"ON_TURN_START", applies_to:"усі свої undead-юніти в радіусі 3", effect:"+12% до formula атаки, +8% усі resistances"}],
  hp_formula:(lord)=>202.5+20.25*lord.vitality,
  resistances:{physical:20,fire:-10,holy:-20,poison:100,lightning:0},
  leadership_cost:13, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard", effect:"+18% до всіх resistances"}],
  evolutions:["necro_garrison_t4_last_battalion"]
}

// T3B2
{
  id:"necro_garrison_t3_wraithbanner", name:"Прапор привида", class_tier:3,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:450, exp_reward_on_kill:270,
  attack_speed:7,
  actions:[{ id:"dread_strike", name:"Удар жаху", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>20.2+2.02*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1,width:2}, cooldown:null, mana_cost:null }],
  passives:[{id:"fear_aura", trigger:"ON_TURN_START", applies_to:"весь ворожий фронт у радіусі 2", effect:"-10% до їхньої formula (жах паралізує)"}],
  hp_formula:(lord)=>202.5+20.25*lord.vitality,
  resistances:{physical:20,fire:-10,holy:-20,poison:100,lightning:0},
  leadership_cost:13, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard", effect:"+18% до всіх resistances"}],
  evolutions:["necro_garrison_t4_dread_herald"]
}

// T4A1
{
  id:"necro_garrison_t4_grand_oathkeeper", name:"Великий хранитель клятви", class_tier:4,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:null, exp_reward_on_kill:340,
  attack_speed:7,
  actions:[{ id:"broken_oath_strike", name:"Удар зламаної клятви", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>30.4+3.04*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null,
    ignore_resistance_pct:0.7, on_hit_debuff:{id:"armor_break", effect:"-25% фіз. resist, без стелі стаку", duration:5} }],
  passives:[{id:"guardian", trigger:"ON_TARGET_SELECTED", effect:"redirect_pct:0.5"}],
  hp_formula:(lord)=>303.8+30.38*lord.vitality,
  resistances:{physical:30,fire:-10,holy:-20,poison:100,lightning:0},
  leadership_cost:17, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard", effect:"+20% до всіх resistances"}], evolutions:[]
}

// T4A2
{
  id:"necro_garrison_t4_eternal_champion", name:"Вічний чемпіон", class_tier:4,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:null, exp_reward_on_kill:340,
  attack_speed:7,
  actions:[{ id:"counter_strike", name:"Контрудар прокляття", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>30.4+3.04*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null }],
  passives:[{id:"cursed_retaliation", trigger:"ON_DAMAGE_DEALT", condition:"attacker targeted self", effect:"негайна контратака на 80% formula, ігноруючи чергу attack_speed"}],
  hp_formula:(lord)=>303.8+30.38*lord.vitality,
  resistances:{physical:28,fire:-10,holy:-20,poison:100,lightning:0},
  leadership_cost:17, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard", effect:"+20% до всіх resistances"}], evolutions:[]
}

// T4B1
{
  id:"necro_garrison_t4_last_battalion", name:"Останній батальйон", class_tier:4,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:null, exp_reward_on_kill:350,
  attack_speed:7,
  actions:[
    { id:"disciplined_strike", name:"Дисциплінований удар", type:"physical", effect_kind:"damage", range_type:"melee",
      formula:(lord,self)=>30.4+3.04*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1,width:2}, cooldown:null, mana_cost:null },
    { id:"rally_the_fallen", name:"Згуртувати полеглих", type:"physical", effect_kind:"summon", range_type:"ranged",
      formula:(lord,self)=>({hp:30+3*lord.vitality, atk:9+1.5*lord.battlePower}), target_rule:{side:"ally",selection:"corpse_of_dead_ally",count:2}, cooldown:4, mana_cost:null, max_active_summons:2 }
  ],
  passives:[{id:"deathless_banner", trigger:"ON_TURN_START", applies_to:"усі свої undead-юніти на всьому полі", effect:"+15% до formula атаки, +10% усі resistances"}],
  hp_formula:(lord)=>303.8+30.38*lord.vitality,
  resistances:{physical:24,fire:-10,holy:-20,poison:100,lightning:0},
  leadership_cost:18, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard", effect:"+20% до всіх resistances"}], evolutions:[]
}

// T4B2
{
  id:"necro_garrison_t4_dread_herald", name:"Вісник жаху", class_tier:4,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:null, exp_reward_on_kill:350,
  attack_speed:7,
  actions:[{ id:"dread_strike", name:"Удар жаху", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>30.4+3.04*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1,width:2}, cooldown:null, mana_cost:null,
    on_hit_debuff:{id:"armor_break", effect:"-15% фіз. resist", duration:3} }],
  passives:[{id:"fear_aura", trigger:"ON_TURN_START", applies_to:"весь ворожий фронт у радіусі 3", effect:"-16% до їхньої formula"}],
  hp_formula:(lord)=>303.8+30.38*lord.vitality,
  resistances:{physical:24,fire:-10,holy:-20,poison:100,lightning:0},
  leadership_cost:18, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_vanguard", effect:"+20% до всіх resistances"}], evolutions:[]
}
```

---

## ЛІНІЯ 7: Прокляті духи (безтілесні духи та ельфи-привиди на службі нежиті, speed_base=4)

**Лор**: некрополь піднімає не лише плоть — душі загиблих, що не знайшли спокою (розвідники, мисливці, випадкові жертви), лишаються безтілесними стражденними духами. Окремо — ельфи-розвідники, що загинули, вистежуючи некроманта, зберегли влучність і свідомість, тепер служать йому прокляли стрільцями.

```js
// T1
{
  id:"necro_cursed_t1", name:"Проклята душа", class_tier:1,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:100, exp_reward_on_kill:60,
  attack_speed:4,
  actions:[{ id:"feral_claw", name:"Дикий кіготь", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>7+0.7*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null }, { id:"channel_crystal", name:"Живлення кристала", type:"holy", effect_kind:"lord_resource_restore", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"lord",count:1}, cooldown:"once_per_battle", mana_cost:null, ingredient_cost:1, effect:"відновлює 10 crystalVolume лорда" }],
  hp_formula:(lord)=>25+2.5*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:3, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"no_adjacent_allies", effect:"+15% до formula (діє як самотній розвідник)"}],
  evolutions:["necro_cursed_t2_anguished_spirit","necro_cursed_t2_wraith_archer"]
}

// T2A (заміна: замість "Зграї упирячих вовків" — безтілесний дух)
{
  id:"necro_cursed_t2_anguished_spirit", name:"Стражденний дух", class_tier:2,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:220, exp_reward_on_kill:100,
  attack_speed:3,
  actions:[{ id:"spectral_lash", name:"Спектральний удар", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>7.9+0.79*lord.battlePower, target_rule:{side:"enemy",selection:"random",count:2}, cooldown:null, mana_cost:null }, { id:"channel_crystal", name:"Живлення кристала", type:"holy", effect_kind:"lord_resource_restore", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"lord",count:1}, cooldown:"once_per_battle", mana_cost:null, ingredient_cost:1, effect:"відновлює 16 crystalVolume лорда" }],
  passives:[{id:"incorporeal", effect:"безтілесність: 20% шанс повністю уникнути фізичної атаки (evasion_chance:0.2 проти type:physical)"}],
  hp_formula:(lord)=>37.5+3.75*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:5, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"no_adjacent_allies", effect:"+15% до formula"}],
  evolutions:["necro_cursed_t3_tormentor","necro_cursed_t3_gloom_reaper"]
}

// T2B
{
  id:"necro_cursed_t2_wraith_archer", name:"Ельф-привид (Лучник тіней)", class_tier:2,
  faction:"necropolis", race_type:"elf",
  exp_current:0, exp_to_upgrade:220, exp_reward_on_kill:100,
  attack_speed:4,
  actions:[{ id:"cursed_arrow", name:"Прокляла стріла", type:"poison", effect_kind:"damage", range_type:"ranged",
    formula:(lord,self)=>10.5+1.05*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null,
    ignore_resistance_pct:0.2, on_hit_debuff:{id:"curse_rot", effect:"poison DoT, стак до 3", duration:3} }, { id:"channel_crystal", name:"Живлення кристала", type:"holy", effect_kind:"lord_resource_restore", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"lord",count:1}, cooldown:"once_per_battle", mana_cost:null, ingredient_cost:1, effect:"відновлює 16 crystalVolume лорда" }],
  hp_formula:(lord)=>37.5+3.75*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:6, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_backline", effect:"+10% до formula, +15% crit_chance (колишня влучність ельфа)"}],
  evolutions:["necro_cursed_t3_soulpiercer","necro_cursed_t3_banshee"]
}

// T3A1 (заміна: замість "Вовка-альфи" — Волаючий мучитель)
{
  id:"necro_cursed_t3_tormentor", name:"Волаючий мучитель", class_tier:3,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:450, exp_reward_on_kill:150,
  attack_speed:3,
  actions:[{ id:"tormenting_wail", name:"Мордуючий стогін", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>11.9+1.19*lord.battlePower, target_rule:{side:"enemy",selection:"random",count:2}, cooldown:null, mana_cost:null }, { id:"channel_crystal", name:"Живлення кристала", type:"holy", effect_kind:"lord_resource_restore", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"lord",count:1}, cooldown:"once_per_battle", mana_cost:null, ingredient_cost:1, effect:"відновлює 24 crystalVolume лорда" }],
  passives:[
    {id:"incorporeal", effect:"evasion_chance:0.25 проти type:physical"},
    {id:"spirit_call", trigger:"ON_UNIT_KILL", max_active_summons:2, effect:"25% шанс, що дух убитого приєднається до орди — покликати ще одного Стражденного духа (leadership_cost:0) на сусідню клітинку"}
  ],
  hp_formula:(lord)=>56.2+5.62*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:7, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"no_adjacent_allies", effect:"+20% до formula"}],
  evolutions:["necro_cursed_t4_anguish_lord"]
}

// T3A2 (заміна: замість "Зграї ненажер" — Морок-жнець)
{
  id:"necro_cursed_t3_gloom_reaper", name:"Морок-жнець", class_tier:3,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:450, exp_reward_on_kill:150,
  attack_speed:3,
  actions:[{ id:"gloom_strike", name:"Удар мороку", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>11.9+1.19*lord.battlePower, target_rule:{side:"enemy",selection:"random",count:2}, cooldown:null, mana_cost:null }, { id:"channel_crystal", name:"Живлення кристала", type:"holy", effect_kind:"lord_resource_restore", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"lord",count:1}, cooldown:"once_per_battle", mana_cost:null, ingredient_cost:1, effect:"відновлює 24 crystalVolume лорда" }],
  passives:[
    {id:"incorporeal", effect:"evasion_chance:0.25 проти type:physical"},
    {id:"lifedrain", effect:"лікує себе на 20% нанесеної шкоди"},
    {id:"spectral_frenzy", effect:"+8% до formula за кожного сусіднього союзника (adjacent_ally_count), без стелі"}
  ],
  hp_formula:(lord)=>56.2+5.62*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:7, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"adjacent_ally_count(>=2)", effect:"+15% до formula"}],
  evolutions:["necro_cursed_t4_sorrow_choir"]
}

// T3B1
{
  id:"necro_cursed_t3_soulpiercer", name:"Душепронизувач", class_tier:3,
  faction:"necropolis", race_type:"elf",
  exp_current:0, exp_to_upgrade:450, exp_reward_on_kill:160,
  attack_speed:4,
  actions:[{ id:"cursed_arrow", name:"Прокляла стріла", type:"poison", effect_kind:"damage", range_type:"ranged",
    formula:(lord,self)=>15.75+1.58*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null,
    ignore_resistance_pct:0.5, on_hit_debuff:{id:"armor_curse", effect:"-20% фіз. resist, стак", duration:4} }, { id:"channel_crystal", name:"Живлення кристала", type:"holy", effect_kind:"lord_resource_restore", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"lord",count:1}, cooldown:"once_per_battle", mana_cost:null, ingredient_cost:1, effect:"відновлює 24 crystalVolume лорда" }],
  hp_formula:(lord)=>56.2+5.62*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:8, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_backline", effect:"+15% до formula, +15% crit_chance"}],
  evolutions:["necro_cursed_t4_wraithlord"]
}

// T3B2
{
  id:"necro_cursed_t3_banshee", name:"Банші", class_tier:3,
  faction:"necropolis", race_type:"elf",
  exp_current:0, exp_to_upgrade:450, exp_reward_on_kill:160,
  attack_speed:4,
  actions:[
    { id:"cursed_arrow", name:"Прокляла стріла", type:"poison", effect_kind:"damage", range_type:"ranged",
      formula:(lord,self)=>13.1+1.31*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null },
    { id:"wailing_scream", name:"Волаючий крик", type:"holy", effect_kind:"debuff", range_type:"ranged",
      formula:(lord,self)=>0, target_rule:{side:"enemy",selection:"all_in_range",count:"aoe_radius",aoe_shape:"circle",aoe_origin:"self"}, cooldown:4, mana_cost:null,
      effect:"-20% до formula усіх цілей на 2 тіки (страх)" }
  , { id:"channel_crystal", name:"Живлення кристала", type:"holy", effect_kind:"lord_resource_restore", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"lord",count:1}, cooldown:"once_per_battle", mana_cost:null, ingredient_cost:1, effect:"відновлює 24 crystalVolume лорда" }],
  hp_formula:(lord)=>56.2+5.62*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:8, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_backline", effect:"+10% до formula"}],
  evolutions:["necro_cursed_t4_wailing_terror"]
}

// T4A1 (заміна: замість "Володаря лютих вовків" — Володар страждань)
{
  id:"necro_cursed_t4_anguish_lord", name:"Володар страждань", class_tier:4,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:null, exp_reward_on_kill:240,
  attack_speed:3,
  actions:[{ id:"tormenting_wail", name:"Мордуючий стогін", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>17.9+1.79*lord.battlePower, target_rule:{side:"enemy",selection:"random",count:2}, cooldown:null, mana_cost:null }, { id:"channel_crystal", name:"Живлення кристала", type:"holy", effect_kind:"lord_resource_restore", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"lord",count:1}, cooldown:"once_per_battle", mana_cost:null, ingredient_cost:1, effect:"відновлює 36 crystalVolume лорда" }],
  passives:[
    {id:"incorporeal", effect:"evasion_chance:0.3 проти type:physical"},
    {id:"spirit_call", trigger:"ON_UNIT_KILL", max_active_summons:3, effect:"40% шанс покликати ще одного Стражденного духа (leadership_cost:0)"},
    {id:"call_the_bound", trigger:"ON_BATTLE_START", max_active_summons:3, effect:"одразу призиває 2 Стражденних духи (leadership_cost:0) на сусідні клітинки (спільний ліміт із spirit_call — не більше 3 покликаних одночасно)"}
  ],
  hp_formula:(lord)=>84.4+8.44*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:11, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"no_adjacent_allies", effect:"+25% до formula"}], evolutions:[]
}

// T4A2 (заміна: замість "Смертельного вию" — Хор скорботних)
{
  id:"necro_cursed_t4_sorrow_choir", name:"Хор скорботних", class_tier:4,
  faction:"necropolis", race_type:"undead",
  exp_current:0, exp_to_upgrade:null, exp_reward_on_kill:240,
  attack_speed:3,
  actions:[{ id:"gloom_strike", name:"Удар мороку", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>17.9+1.79*lord.battlePower, target_rule:{side:"enemy",selection:"random",count:2}, cooldown:null, mana_cost:null }, { id:"channel_crystal", name:"Живлення кристала", type:"holy", effect_kind:"lord_resource_restore", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"lord",count:1}, cooldown:"once_per_battle", mana_cost:null, ingredient_cost:1, effect:"відновлює 36 crystalVolume лорда" }],
  passives:[
    {id:"incorporeal", effect:"evasion_chance:0.3 проти type:physical"},
    {id:"lifedrain", effect:"лікує себе на 30% нанесеної шкоди"},
    {id:"spectral_frenzy", effect:"+8% до formula за кожного сусіднього союзника, без стелі"}
  ],
  hp_formula:(lord)=>84.4+8.44*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:11, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"adjacent_ally_count(>=2)", effect:"+20% до formula"}], evolutions:[]
}

// T4B1
{
  id:"necro_cursed_t4_wraithlord", name:"Володар привидів", class_tier:4,
  faction:"necropolis", race_type:"elf",
  exp_current:0, exp_to_upgrade:null, exp_reward_on_kill:250,
  attack_speed:4,
  actions:[{ id:"cursed_arrow", name:"Прокляла стріла", type:"poison", effect_kind:"damage", range_type:"ranged",
    formula:(lord,self)=>23.6+2.36*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null,
    ignore_resistance_pct:0.75, on_hit_debuff:{id:"armor_curse", effect:"-25% фіз. resist, без стелі стаку", duration:5} }, { id:"channel_crystal", name:"Живлення кристала", type:"holy", effect_kind:"lord_resource_restore", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"lord",count:1}, cooldown:"once_per_battle", mana_cost:null, ingredient_cost:1, effect:"відновлює 36 crystalVolume лорда" }],
  hp_formula:(lord)=>84.4+8.44*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:12, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_backline", effect:"+20% до formula, +20% crit_chance"}], evolutions:[]
}

// T4B2
{
  id:"necro_cursed_t4_wailing_terror", name:"Волаючий жах", class_tier:4,
  faction:"necropolis", race_type:"elf",
  exp_current:0, exp_to_upgrade:null, exp_reward_on_kill:250,
  attack_speed:4,
  actions:[
    { id:"cursed_arrow", name:"Прокляла стріла", type:"poison", effect_kind:"damage", range_type:"ranged",
      formula:(lord,self)=>19.7+1.97*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null,
      on_hit_debuff:{id:"curse_rot", effect:"poison DoT, стак до 4", duration:4} },
    { id:"wailing_scream", name:"Волаючий крик", type:"holy", effect_kind:"debuff", range_type:"ranged",
      formula:(lord,self)=>0, target_rule:{side:"enemy",selection:"all",count:"all"}, cooldown:"once_per_battle", mana_cost:null,
      effect:"-25% до formula усіх ворогів на полі на 2 тіки" }
  , { id:"channel_crystal", name:"Живлення кристала", type:"holy", effect_kind:"lord_resource_restore", range_type:"self", formula:(lord,self)=>0, target_rule:{side:"self",selection:"lord",count:1}, cooldown:"once_per_battle", mana_cost:null, ingredient_cost:1, effect:"відновлює 36 crystalVolume лорда" }],
  hp_formula:(lord)=>84.4+8.44*lord.vitality,
  resistances:{physical:0,fire:-15,holy:-25,poison:100,lightning:0},
  leadership_cost:12, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_backline", effect:"+15% до formula"}], evolutions:[]
}
```

---

## ЛІНІЯ 8: Гробарі (слабкий бойовий юніт з економічним бонусом, speed_base=6, механіка "Упокоєння")

**Лор**: живі люди, що обслуговують кладовища некрополя. Слабкі бійці — лопата не меч, — але саме вони живлять Некромантів ресурсами: щодня (стратегічний шар) готують інгредієнти некромантії, а на самому полі бою заздалегідь готують труп (не сумон, а ресурс — будь-яка summon-дія Некромантів через `target_rule.selection:"corpse_of_dead_ally"` може взяти цю мітку так само, як труп полеглого союзника). Лінія навмисно лишається бойово слабкою на всіх 4 тірах — цінність тут в економіці, а не в dps.

```js
// T1
{
  id:"necro_gravedigger_t1", name:"Гробар", class_tier:1,
  faction:"necropolis", race_type:"human",
  exp_current:0, exp_to_upgrade:100, exp_reward_on_kill:10,
  attack_speed:6,
  actions:[{ id:"shovel_strike", name:"Удар лопатою", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>2+0.2*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null }],
  passives:[
    {id:"battlefield_grave", trigger:"ON_BATTLE_START", effect:"створює 1 мітку трупа (corpse marker) на вільній клітинці свого боку"},
    {id:"daily_interment", trigger:"ON_STRATEGIC_DAY_START", effect:"поки юніт живий і присутній в армії — щодня дає 1 набір інгредієнтів некромантії"}
  ],
  hp_formula:(lord)=>15+1.5*lord.vitality,
  resistances:{physical:0,fire:0,holy:0,poison:0,lightning:0},
  leadership_cost:1, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_backline", effect:"+15% до hp_formula (це ресурс, а не боєць — варто прикривати)"}],
  evolutions:["necro_gravedigger_t2_warden","necro_gravedigger_t2_gatherer"]
}

// T2A
{
  id:"necro_gravedigger_t2_warden", name:"Гробар-охоронець кладовища", class_tier:2,
  faction:"necropolis", race_type:"human",
  exp_current:0, exp_to_upgrade:220, exp_reward_on_kill:20,
  attack_speed:6,
  actions:[{ id:"shovel_strike", name:"Удар лопатою", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>3+0.3*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null }],
  passives:[
    {id:"battlefield_grave", trigger:"ON_BATTLE_START", effect:"створює 2 мітки трупа на вільних клітинках свого боку"},
    {id:"daily_interment", trigger:"ON_STRATEGIC_DAY_START", effect:"1 набір інгредієнтів некромантії/день"}
  ],
  hp_formula:(lord)=>22.5+2.25*lord.vitality,
  resistances:{physical:0,fire:0,holy:0,poison:0,lightning:0},
  leadership_cost:2, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_backline", effect:"+15% до hp_formula"}],
  evolutions:["necro_gravedigger_t3_deep_digger","necro_gravedigger_t3_defiler"]
}

// T2B
{
  id:"necro_gravedigger_t2_gatherer", name:"Гробар-заготівельник", class_tier:2,
  faction:"necropolis", race_type:"human",
  exp_current:0, exp_to_upgrade:220, exp_reward_on_kill:20,
  attack_speed:6,
  actions:[{ id:"shovel_strike", name:"Удар лопатою", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>3+0.3*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null }],
  passives:[
    {id:"battlefield_grave", trigger:"ON_BATTLE_START", effect:"1 мітка трупа на вільній клітинці свого боку"},
    {id:"daily_interment", trigger:"ON_STRATEGIC_DAY_START", effect:"2 набори інгредієнтів некромантії/день"}
  ],
  hp_formula:(lord)=>22.5+2.25*lord.vitality,
  resistances:{physical:0,fire:0,holy:0,poison:0,lightning:0},
  leadership_cost:2, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_backline", effect:"+15% до hp_formula"}],
  evolutions:["necro_gravedigger_t3_embalmer","necro_gravedigger_t3_crypt_keeper"]
}

// T3A1
{
  id:"necro_gravedigger_t3_deep_digger", name:"Копач глибоких могил", class_tier:3,
  faction:"necropolis", race_type:"human",
  exp_current:0, exp_to_upgrade:450, exp_reward_on_kill:35,
  attack_speed:6,
  actions:[{ id:"shovel_strike", name:"Удар лопатою", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>4.5+0.45*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null }],
  passives:[
    {id:"battlefield_grave", trigger:"ON_BATTLE_START", effect:"створює 3 мітки трупа на вільних клітинках свого боку"},
    {id:"grave_replenish", trigger:"ON_TURN_START", cooldown:3, effect:"кожні 3 тіки додає ще 1 мітку трупа, якщо є вільна клітинка (навіть посеред бою)"},
    {id:"daily_interment", trigger:"ON_STRATEGIC_DAY_START", effect:"1 набір інгредієнтів некромантії/день"}
  ],
  hp_formula:(lord)=>33.75+3.375*lord.vitality,
  resistances:{physical:0,fire:0,holy:0,poison:0,lightning:0},
  leadership_cost:3, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_backline", effect:"+15% до hp_formula"}],
  evolutions:["necro_gravedigger_t4_grave_archivist"]
}

// T3A2
{
  id:"necro_gravedigger_t3_defiler", name:"Осквернювач кладовищ", class_tier:3,
  faction:"necropolis", race_type:"human",
  exp_current:0, exp_to_upgrade:450, exp_reward_on_kill:35,
  attack_speed:6,
  actions:[{ id:"shovel_strike", name:"Удар лопатою", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>4.5+0.45*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null }],
  passives:[
    {id:"battlefield_grave", trigger:"ON_BATTLE_START", effect:"2 мітки трупа на вільних клітинках свого боку"},
    {id:"corpse_defilement", trigger:"ON_TURN_START", applies_to:"усі юніти лінії Некромантів у радіусі 3", effect:"-20% до mana_cost їхніх summon-дій"},
    {id:"daily_interment", trigger:"ON_STRATEGIC_DAY_START", effect:"1 набір інгредієнтів некромантії/день"}
  ],
  hp_formula:(lord)=>33.75+3.375*lord.vitality,
  resistances:{physical:0,fire:0,holy:0,poison:0,lightning:0},
  leadership_cost:3, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_backline", effect:"+15% до hp_formula"}],
  evolutions:["necro_gravedigger_t4_high_defiler"]
}

// T3B1
{
  id:"necro_gravedigger_t3_embalmer", name:"Майстер бальзамування", class_tier:3,
  faction:"necropolis", race_type:"human",
  exp_current:0, exp_to_upgrade:450, exp_reward_on_kill:35,
  attack_speed:6,
  actions:[{ id:"shovel_strike", name:"Удар лопатою", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>4.5+0.45*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null }],
  passives:[
    {id:"battlefield_grave", trigger:"ON_BATTLE_START", effect:"1 мітка трупа на вільній клітинці свого боку"},
    {id:"daily_interment", trigger:"ON_STRATEGIC_DAY_START", effect:"3 набори інгредієнтів некромантії/день"}
  ],
  hp_formula:(lord)=>33.75+3.375*lord.vitality,
  resistances:{physical:0,fire:0,holy:0,poison:0,lightning:0},
  leadership_cost:3, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_backline", effect:"+15% до hp_formula"}],
  evolutions:["necro_gravedigger_t4_keeper_of_repose"]
}

// T3B2
{
  id:"necro_gravedigger_t3_crypt_keeper", name:"Хранитель крипти", class_tier:3,
  faction:"necropolis", race_type:"human",
  exp_current:0, exp_to_upgrade:450, exp_reward_on_kill:35,
  attack_speed:6,
  actions:[{ id:"shovel_strike", name:"Удар лопатою", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>4.5+0.45*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null }],
  passives:[
    {id:"battlefield_grave", trigger:"ON_BATTLE_START", effect:"1 мітка трупа на вільній клітинці свого боку"},
    {id:"daily_interment", trigger:"ON_STRATEGIC_DAY_START", effect:"2 набори інгредієнтів некромантії/день"},
    {id:"crypt_upkeep", effect:"-15% до вартості пост-бойового відновлення/воскресіння власних undead-юнітів (стратегічний шар)"}
  ],
  hp_formula:(lord)=>33.75+3.375*lord.vitality,
  resistances:{physical:0,fire:0,holy:0,poison:0,lightning:0},
  leadership_cost:3, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_backline", effect:"+15% до hp_formula"}],
  evolutions:["necro_gravedigger_t4_crypt_archivist"]
}

// T4A1
{
  id:"necro_gravedigger_t4_grave_archivist", name:"Архіваріус могил", class_tier:4,
  faction:"necropolis", race_type:"human",
  exp_current:0, exp_to_upgrade:null, exp_reward_on_kill:60,
  attack_speed:6,
  actions:[{ id:"shovel_strike", name:"Удар лопатою", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>6.75+0.675*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null }],
  passives:[
    {id:"battlefield_grave", trigger:"ON_BATTLE_START", effect:"створює 4 мітки трупа на вільних клітинках свого боку"},
    {id:"grave_replenish", trigger:"ON_TURN_START", cooldown:2, effect:"кожні 2 тіки додає ще 1 мітку трупа, якщо є вільна клітинка"},
    {id:"daily_interment", trigger:"ON_STRATEGIC_DAY_START", effect:"1 набір інгредієнтів некромантії/день"}
  ],
  hp_formula:(lord)=>50.6+5.06*lord.vitality,
  resistances:{physical:0,fire:0,holy:0,poison:0,lightning:0},
  leadership_cost:4, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_backline", effect:"+15% до hp_formula"}], evolutions:[]
}

// T4A2
{
  id:"necro_gravedigger_t4_high_defiler", name:"Верховний осквернювач", class_tier:4,
  faction:"necropolis", race_type:"human",
  exp_current:0, exp_to_upgrade:null, exp_reward_on_kill:60,
  attack_speed:6,
  actions:[{ id:"shovel_strike", name:"Удар лопатою", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>6.75+0.675*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null }],
  passives:[
    {id:"battlefield_grave", trigger:"ON_BATTLE_START", effect:"2 мітки трупа на вільних клітинках свого боку"},
    {id:"corpse_defilement", trigger:"ON_TURN_START", applies_to:"усі юніти лінії Некромантів на всьому полі", effect:"-35% до mana_cost їхніх summon-дій"},
    {id:"daily_interment", trigger:"ON_STRATEGIC_DAY_START", effect:"1 набір інгредієнтів некромантії/день"}
  ],
  hp_formula:(lord)=>50.6+5.06*lord.vitality,
  resistances:{physical:0,fire:0,holy:0,poison:0,lightning:0},
  leadership_cost:4, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_backline", effect:"+15% до hp_formula"}], evolutions:[]
}

// T4B1
{
  id:"necro_gravedigger_t4_keeper_of_repose", name:"Хранитель Упокоєння", class_tier:4,
  faction:"necropolis", race_type:"human",
  exp_current:0, exp_to_upgrade:null, exp_reward_on_kill:60,
  attack_speed:6,
  actions:[{ id:"shovel_strike", name:"Удар лопатою", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>6.75+0.675*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null }],
  passives:[
    {id:"battlefield_grave", trigger:"ON_BATTLE_START", effect:"1 мітка трупа на вільній клітинці свого боку"},
    {id:"daily_interment", trigger:"ON_STRATEGIC_DAY_START", effect:"5 наборів інгредієнтів некромантії/день"}
  ],
  hp_formula:(lord)=>50.6+5.06*lord.vitality,
  resistances:{physical:0,fire:0,holy:0,poison:0,lightning:0},
  leadership_cost:4, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_backline", effect:"+15% до hp_formula"}], evolutions:[]
}

// T4B2
{
  id:"necro_gravedigger_t4_crypt_archivist", name:"Архіваріус крипт", class_tier:4,
  faction:"necropolis", race_type:"human",
  exp_current:0, exp_to_upgrade:null, exp_reward_on_kill:60,
  attack_speed:6,
  actions:[{ id:"shovel_strike", name:"Удар лопатою", type:"physical", effect_kind:"damage", range_type:"melee",
    formula:(lord,self)=>6.75+0.675*lord.battlePower, target_rule:{side:"enemy",selection:"nearest",count:1}, cooldown:null, mana_cost:null }],
  passives:[
    {id:"battlefield_grave", trigger:"ON_BATTLE_START", effect:"1 мітка трупа на вільній клітинці свого боку"},
    {id:"daily_interment", trigger:"ON_STRATEGIC_DAY_START", effect:"2 набори інгредієнтів некромантії/день"},
    {id:"crypt_upkeep", effect:"-30% до вартості пост-бойового відновлення/воскресіння власних undead-юнітів (стратегічний шар, армія цілком)"}
  ],
  hp_formula:(lord)=>50.6+5.06*lord.vitality,
  resistances:{physical:0,fire:0,holy:0,poison:0,lightning:0},
  leadership_cost:4, grid_footprint:{rows:1,cols:1},
  positional_modifiers:[{condition:"is_own_backline", effect:"+15% до hp_formula"}], evolutions:[]
}
```

---

## Підсумок

8 ліній (88 юнітів), деталізовані за схемою `UnitType`/`Action`. Ключові механіки фракції:

- **Заклик великої кількості істот, але з лімітом**: Кістяний легіон (leadership_cost 1-8, наддешевий і з `reform` на T4A), сумон-дерево Некромантів (`raise_skeleton → mass_raising → army_of_the_dead`, кульмінація — воскресіння усіх трупів на полі разом), Зомбі-носій (личинкові рої при смерті), Щуролов/Щурячий король (заклик щурів), Стражденний дух/Володар страждань (розмноження від убивств). Усі summon-дії тепер мають `max_active_summons` — конкретний покликач не може тримати нескінченну орду одночасно, ліміт росте з тіром (1→2→3→10 на фінальній "Армії мертвих").
- **Гробарі й "Упокоєння"**: 8-ма лінія, навмисно слабка бойово на всіх 4 тірах (atk 2→6.75+0.675bp), але з наскрізним економічним бонусом — щодня дає інгредієнти некромантії (стратегічний шар, кількість росте з прокачкою, без рідкісності) і щобою готує трупи на полі ще до першої смерті. Дві гілки розвитку: "Охоронець кладовища" (більше трупів на полі, аж до поповнення посеред бою й здешевлення mana_cost сумонів Некромантів) і "Заготівельник" (більше інгредієнтів/день, здешевлення пост-бойового відновлення нежиті).
- **Витрата інгредієнтів у бою**: інгредієнти — не пасивний ресурс, кожна лінія має свій спосіб їх спалити. Некроманти (`raise_skeleton`/`mass_raising`/`army_of_the_dead`) можуть сумонити без трупа на полі (`ingredient_alt_cast`). Прокляті духи — `channel_crystal`, відновлюють crystalVolume лорда (10→36 залежно від тіру). Чумні лікарі — `brew_overdose`, потужна одноразова атака (12.5+1.25bp → 42.19+4.22bp). Зомбі, Скелети й Вампіри — `consume_ingredient_heal`, самолікування на 40% від максимального hp_formula.
- **Живучі, але повільні**: `attack_speed` 5-8 у всіх ліній, окрім Вампірів (3-5, свідомий виняток — "окрема сильна лінія", а не масова армія) і Проклятих духів (3-4, фланкери). HP-коефіцієнти навмисно завищені відносно Імперії при заниженому atk на T1.
- **Прокажений → зомбі, а не навпаки**: лінія 1 починається живою людиною-носієм хвороби (T1, `race_type:"human"`) і лише на T2 остаточно перетворюється на нежить — свідомий порядок лору (спершу зараза, потім смерть і підняття).
- **Ліч як альтернатива сумону**: гілка Некромантів розгалужується на T3 — "Пастир кісток" далі нарощує масовість сумонів (→ "Владика мертвих", ультимативний призивач+бафер), тоді як "Ліч" (T3) повністю відмовляється від сумону заради потужної прямої шкоди й виживання (`arcane_sustain`, `deathless_form`) → "Архіліч" (T4).
- **Отруєння ворога**: `type:"poison"` + `on_hit_debuff` зі стаками DoT — основна зброя Гнилого полку, Чумних лікарів, гілки Осквернювача/Розривача душ у Некромантів, Ельфів-привидів.
- **Руйнування броні**: окрема гілка майже в кожній лінії (Порожня оболонка/Втілення пошесті у Зомбі, Пронизувач/Вісник руїни у Скелетів, Розривач душ/Женець душ у Некромантів, Кислотник/Володар кислоти у Чумних лікарів, Клятвопорушник/Великий хранитель клятви у Гарнізону, Душепронизувач/Володар привидів у Проклятих духах) — `ignore_resistance_pct` + стакований `-resist` дебафф замість прямої шкоди, перемога через поступову деградацію захисту ворога.
- **Вампіри окремою елітною лінією**: найдорожчі юніти фракції (6-19 leadership), найвищий одиничний dps і lifesteal, без масовості — свідомий контраст іншим лініям.
- **33-й гарнізон**: єдина лінія з `race_type:"human"`→`"undead"` переходом за лором (не підняті некромантом, а самі стали вічними слугами) — важкі танки з найвищим фізичним resist у фракції. Їхній `guardian` перенаправляє частину шкоди від будь-якого сусіднього союзника, як це працює в поточному ядрі.
- **Прокляті духи**: єдина лінія з `race_type:"elf"` + безтілесний `"undead"` дух — фланкери-примари (evasion проти фізичної шкоди замість броні) та прокляті стрільці (ельфи, precision+curse), а не типова тілесна нежить.
- **Гробарі — єдина повністю жива (`race_type:"human"`) бойова лінія фракції поруч з базовим тіром Прокаженого й Учня некромантії**: не піднята нежить, а звичайні смертні на службі некрополя.

### Що варто уточнити далі
- Точні числа `leadership_cost`/`mana_cost` — орієнтовні, потребують балансового проходу симуляцією (як і в Empire-документі).
- Формула `summon` (`{hp, atk}` як прямий об'єкт у `formula`) — розширення поверх базової схеми п.6, де `formula` завжди повертав number; тут повертає структуру для нового юніта. Варто формалізувати в game_concept.md як окремий підтип `Action.formula` для `effect_kind:"summon"`.
- Чи потрібен `race_type:"human"` → `"undead"` перехід (33-й гарнізон, Прокажений→зомбі, Некромант→Ліч) як окреме поле `original_race_type` для лору/синергій.
- Механіка "Упокоєння" (інгредієнти некромантії, стратегічний шар) описана на рівні концепту — потребує формалізації в game_concept.md: як саме ресурс витрачається (чи є конкретний рецепт/ритуал, чи це просто прискорювач `mana_cost` для сумонів Некромантів).
- `evasion_chance` (Прокляті духи) — нове поле для схеми: шанс повністю ігнорувати конкретний `type` шкоди; варто звірити з тим, чи є вже подібний механізм в базовій схемі (п.6), щоб не дублювати.

