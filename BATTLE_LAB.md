# Battle Lab

`@empire/game-core` now has an isolated code-first harness for balance and regression checks. It uses the same combat resolver as the game, so a result here verifies the actual formulas, resistances, cooldowns, resources, lord effects, passives, and target selection.

```js
import { formatBattleReport, simulateBattleLab, simulateBattleLabSeries } from '@empire/game-core';

const scenario = {
  seed: 42, // repeat an exact battle
  maxRounds: 40,
  allies: {
    lord: { id: 'empire_lord_arthur', level: 5, battlePower: 7, vitality: 4 },
    units: [
      { id: 'knight', unitId: 'empire_infantry_t1', position: { row: 0, column: 2 } },
      { id: 'archer', unitId: 'empire_archer_t1', position: { row: 1, column: 2 } }
    ]
  },
  enemies: {
    lord: { id: 'necro_lord_korvin', level: 5, battlePower: 5, vitality: 5 },
    crystal: { manaMax: 50, manaRegen: 8 },
    units: [
      { id: 'zombie', unitId: 'necro_zombie_t1_leper', position: { row: 0, column: 2 } },
      { id: 'skeleton', unitId: 'necro_skeleton_t1', position: { row: 1, column: 2 } }
    ]
  }
};

const { battle, analysis } = simulateBattleLab(scenario);
console.log(formatBattleReport(analysis));
console.table(analysis.damageByAction); // action effectiveness
console.table(analysis.topDamage);      // unit effectiveness
console.log(battle.events);             // exact ordered replay log

const batch = simulateBattleLabSeries(scenario, { battles: 1_000, seed: 100 });
console.log(batch.winRate, batch.averageRounds, batch.averageCriticals);
```

Each side has its own lord, crystal, formation, and unit instances. `unitId` refers to the combat catalog; `id` is a required-in-practice unique instance name for the report. Use `hp`, `maxHp`, `tactics`, or `overrides` on a unit entry to model a targeted test condition.

`simulateBattleLab` rejects unknown units, invalid lords, duplicate ids, collisions, and out-of-formation placements before a battle begins. Its result contains:

- `battle` — exact final state and ordered combat events for debugging a proc;
- `analysis` — winner, rounds, survivors, deaths, crit/evasion/effect/counter/summon statistics, damage/healing leaders, and action usage;
- `simulateBattleLabSeries` — deterministic seeded batch statistics for balance work.
