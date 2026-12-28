import { choosePath, createPaths, createRun, recruitUnit, updateArmyMember } from '@empire/game-core';
import { resolveEncounter } from '../application/encounter.js';

// Each entry is a legal opening move. No combatants, rewards or battle events
// are invented here. The seed fixes the enemy scouts and combat RNG.
const scenarios = [
  {
    pathId: 'rich',
    lordId: 'empire_lord_henrik',
    seed: 38,
    roster: [
      ['empire_archer_t1', 1, 0],
      ['empire_infantry_t1', 0, 0],
      ['empire_truth_t1', 1, 1]
    ]
  },
  {
    pathId: 'risky',
    lordId: 'necro_lord_korvin',
    seed: 18,
    roster: [
      ['necro_cultist_t1', 1, 0],
      ['necro_gravedigger_t1', 1, 1],
      ['necro_skeleton_t1', 0, 1]
    ]
  },
  {
    pathId: 'safe',
    lordId: 'empire_lord_arthur',
    seed: 15,
    roster: [['empire_knight_t1', 0, 0]]
  }
];

export function nextShowcase(number, direction) {
  return ((number - 1 + direction + scenarios.length) % scenarios.length) + 1;
}

// Recruiting and paying happen in memory. There is no campaign store here.
export function showcaseBattle(number = 1) {
  const scenario = Number.isInteger(number) && scenarios[number - 1];
  if (!scenario) return null;
  const { lordId, seed, pathId, roster } = scenario;
  let run = createRun({ lordId, seed });
  for (const [unitId, row, column] of roster) {
    const next = recruitUnit(run, unitId);
    if (next === run) return null;
    run = updateArmyMember(next, next.army.at(-1).instanceId, { position: { row, column } });
  }
  const path = createPaths(run.difficulty, run.seed).find(p => p.id === pathId);
  if (!path) return null;
  const encounter = resolveEncounter(choosePath(run, path));
  if (!encounter) return null;
  return { number, lord: encounter.lord, playback: { ...encounter.replay, showcase: true } };
}
