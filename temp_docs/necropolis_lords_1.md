# Фракція «Орди Нежиті» (технічний ID: `necropolis`) — Лорди (за схемою LordType/Modifier, п.1-2)

Обидва лорди — `primary_faction: "necropolis"`, без `secondary_factions`; у UI їхня фракція називається **«Орди Нежиті»**. Схема читання блоків (`id`/`trigger`/`condition`/`effect`/`priority`/`duration`) ідентична empire_lords_1.md — тут не повторюється.

---

## Лорд 1: Корвін, Відступник

**Концепція**: Корвін — колишній лицар-відступник, що зберіг рештки бойової майстерності й передає їх зомбі (лінія 1, Гнилий полк — `necro_zombie_*`), яких особисто підняв. Бонус діє тільки на цю лінію, росте з рівнем лорда: HP, шкода дій і фізична броня.

```js
{
  id: "necro_lord_korvin",
  name: "Корвін, Відступник",
  primary_faction: "necropolis",
  secondary_factions: [],

  faction_bonuses: [
    {
      id: "unliving_devotion",
      trigger: "passive",
      condition: (ctx) => ctx.unit.faction === "necropolis" && ctx.unit.id.startsWith("necro_zombie"),
      effect: (state, lord) => {
        const hpBonusPct   = 1 + 9  * (lord.level - 1) / 19;  // 1% (lvl1) → 10% (lvl20)
        const dmgBonusPct  = 1 + 9  * (lord.level - 1) / 19;  // 1% (lvl1) → 10% (lvl20)
        const armorBonus   = 10 + 20 * (lord.level - 1) / 19; // +10 (lvl1) → +30 (lvl20)

        state.unit.hp_formula_mult     = (state.unit.hp_formula_mult ?? 1) * (1 + hpBonusPct / 100);
        state.unit.action_damage_mult  = (state.unit.action_damage_mult ?? 1) * (1 + dmgBonusPct / 100);
        state.unit.resistances.physical = (state.unit.resistances.physical ?? 0) + armorBonus;
      },
      priority: 1,
      duration: "permanent"
    }
  ]
}
```

### Пояснення логіки

- `condition` фільтрує лише юнітів лінії 1 (`id` починається з `necro_zombie` — Прокажений і всі його T2-T4 еволюції: Гнилий мрець/Роздутий трупак і далі по дереву). Інші лінії некрополя цей модифікатор не зачіпає.
- `trigger: "passive"` — діє постійно, перераховується щоразу, коли формули юніта (hp_formula, formula дій) застосовуються.
- `hp_formula_mult` — множник на підсумкове `hp_formula(lord)` юніта (як зазвичай застосовуються finalize-модифікатори поверх базової формули з UnitType).
- `action_damage_mult` — множник на результат `formula(lord,self)` будь-якої дії юніта (базова атака чи спецнавик — Корвін підсилює обидва, бо в лінії 1 немає чіткого поділу "базова атака / навик" крім `consume_ingredient_heal`, який на шкоду не впливає).
- `resistances.physical` — пряме додавання цілого числа (не %) до фізичного резисту, тобто "броня" в термінах ТЗ.

### Прогресія по рівнях

| Рівень | HP бонус | Шкода дій бонус | Броня (physical resist) |
|---|---|---|---|
| 1  | 1.0%  | 1.0%  | +10 |
| 5  | 2.9%  | 2.9%  | +14.2 |
| 10 | 5.3%  | 5.3%  | +19.5 |
| 15 | 7.6%  | 7.6%  | +24.7 |
| 20 | 10.0% | 10.0% | +30 |

---

## Лорд 2: Аверн, Архіліч

**Концепція**: Аверн відмовився від живих слуг заради чистої некромантії — його присутність на полі підвищує віддачу від кожного витраченого інгредієнта некромантії для **всіх** юнітів армії (heal `consume_ingredient_heal`, шкода `brew_overdose`, відновлення `crystalVolume` через `channel_crystal`). Дія `ingredient_alt_cast` (сумон без трупа) залишається бінарною й цим бонусом не масштабується.

```js
{
  id: "necro_lord_avern",
  name: "Аверн, Архіліч",
  primary_faction: "necropolis",
  secondary_factions: [],

  faction_bonuses: [
    {
      id: "necromantic_efficiency",
      trigger: "ON_ACTION_RESOLVE",
      condition: (ctx) => ctx.actor.faction === "necropolis" && ctx.action.ingredient_cost > 0,
      effect: (state, lord, ctx) => {
        const effBonusPct = 10 + 40 * (lord.level - 1) / 19; // +10% (lvl1) → +50% (lvl20)
        ctx.result.value *= (1 + effBonusPct / 100);
        // ctx.result.value — уже порахований ефект дії (heal-обсяг consume_ingredient_heal,
        // шкода brew_overdose, обсяг відновленого crystalVolume у channel_crystal)
      },
      priority: 6,
      duration: "permanent"
    }
  ]
}
```

### Пояснення логіки

- Спрацьовує на будь-яку завершену дію (`ON_ACTION_RESOLVE`) будь-якого юніта некрополя, у якої є `ingredient_cost > 0` — тобто саме ті дії, що описані в necropolis_units.md: `consume_ingredient_heal` (Зомбі/Скелети/Вампіри), `brew_overdose` (Чумні лікарі), `channel_crystal` (Прокляті духи).
- `ingredient_alt_cast` Некромантів не потрапляє під умову сам по собі: це вкладений альтернативний режим summon-дії, а не дія з `ingredient_cost`. Він лише обходить вимогу трупа, тому масштабувати в ньому нічого.
- `effBonusPct` — та сама м'яка прогресія 10%→50% за рівень.
- `ctx.result.value *= ...` — множиться вже порахований базовий ефект дії, тобто інгредієнт витрачається той самий (1 шт.), але віддача з нього більша — це і є "ефективність використання", а не здешевлення вартості.
- `priority: 6` — застосовується після базового підрахунку `ctx.result.value` дії, але до будь-яких пізніших фінальних модифікаторів бою (аналогічно `priority` у прикладах Артура/Генріха).

### Прогресія по рівнях

| Рівень | Бонус ефективності інгредієнтів |
|---|---|
| 1  | 10.0% |
| 5  | 18.4% |
| 10 | 28.9% |
| 15 | 39.5% |
| 20 | 50.0% |

---

---

## Лорд 3 (гібридний): Вейлар, Хранитель Межі

**Концепція**: `primary_faction: "empire"`, `secondary_factions: ["necropolis"]`. За базовим правилом (п.1 game_concept.md) секондарна фракція дає лише доступ до найму, без бойового бонусу. Спецнавик Вейлара — **виняток із цього правила**: він постійний, не залежить від `lord.level` (на відміну від усіх інших лордів вище) і знімає обмеження "бонус тільки для primary_faction" саме для нього особисто.

```js
{
  id: "hybrid_lord_vaylar",
  name: "Вейлар, Хранитель Межі",
  primary_faction: "empire",
  secondary_factions: ["necropolis"],

  faction_bonuses: [
    {
      id: "border_pact",
      trigger: "passive",
      condition: (ctx) => ["empire", "necropolis"].includes(ctx.unit.faction), // а не лише primary_faction, як за замовчуванням
      effect: (state, lord) => {
        // Знімає стандартне обмеження engine: faction_bonus зазвичай гейтиться по unit.faction === lord.primary_faction.
        // Для Вейлара гейт розширено до [primary_faction, ...secondary_factions] без винятку.
        state.faction_bonus_gate = [lord.primary_faction, ...lord.secondary_factions];

        // Явно підтверджує (а не лише дублює) доступ до найму обох фракцій —
        // secondary_factions і так дає найм за базовим правилом, але спецнавик
        // гарантує, що цей доступ не може бути звужений іншими ефектами/оверрайдами.
        state.hire_pool_locked = [lord.primary_faction, ...lord.secondary_factions];
      },
      priority: 0, // застосовується першим — розширює гейт ДО того, як інші faction_bonuses (базові Імперії/Некрополя) перевірять умову
      duration: "permanent"
    }
  ]
}
```

### Пояснення логіки

- `condition` без `lord.level` — на відміну від Корвіна/Аверна вище, тут немає жодної формули масштабування: навик або є, або немає, і працює однаково з 1-го рівня.
- `border_pact` не додає власного бойового ефекту (шкоди/HP/резисту) — він **вмикає** дію базових фракційних бонусів обох фракцій одночасно:
  - Імперія: стандартна механіка Бойового духу/Віри (`battleSpirit`, п.1 game_concept.md) — діє на empire-юнітів у його армії.
  - Некрополь: базовий фракційний бонус нежиті — "undead-юніти автопіднімаються з 50% HP після бою без оплати золотом" (п.1 game_concept.md) — діє на necropolis-юнітів у його армії.
  - Обидва бонуси активні **одночасно в одній армії** — унікальний випадок, оскільки за замовчуванням лорд отримує бонус лише однієї (primary) фракції.
- `priority: 0` — має відпрацювати раніше за самі базові фракційні модифікатори Імперії/Некрополя, бо саме він визначає, чи взагалі проходить їх `condition` для конкретного юніта під командуванням Вейлара.
- Якщо Вейлар отримає власних унікальних faction_bonuses (аналогічних Корвіну/Генріху) пізніше — вони мають додаватись `priority > 0`, щоб рахуватись поверх уже розширеного гейту.
- Найм: `secondary_factions: ["necropolis"]` і так технічно дозволяє найм некрополя за базовим правилом (п.1) — рядок про найм у ТЗ тому реалізовано як явне підтвердження/захист цього доступу (`hire_pool_locked`), а не як нова можливість.

---

## Уточнення
- `hp_formula_mult` / `action_damage_mult` — нові поля finalize-етапу, не описані явно в п.6; передбачається, що вони застосовуються так само, як інші множники поверх базової `formula`.
- `ON_ACTION_RESOLVE` і `ctx.result.value` — новий `BattleEvent`/поле контексту, потрібні для Аверна; їх потрібно додати до ядра разом із ресурсом інгредієнтів.
- Корвінів бонус навмисно не чіпає `consume_ingredient_heal` (це heal, не damage) — Аверн і Корвін комбінуються без перетину ефектів.
- Вейлар — єдиний лорд у документі без прив'язки спецнавику до `lord.level`; `state.faction_bonus_gate`/`hire_pool_locked` — нові поля, потрібні для формалізації в game_concept.md як офіційний механізм "розширення гейту бонусу" для гібридних лордів.
