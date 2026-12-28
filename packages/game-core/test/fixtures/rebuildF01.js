// A real Battle Lab scenario. No presentation events or combat overrides.
export function createRebuildF01({ adjacentGuardian = true, mana = 100 } = {}) {
  const lord = { id: 'rebuild-f01', vitality: 0, battlePower: 0, crystalVolume: 100, crystalRegenSpeed: 0 };
  return {
    seed: 42,
    maxRounds: 8,
    allies: {
      lord,
      formation: { rows: 2, columns: 2 },
      crystal: { mana, manaMax: 100, manaRegen: 0 },
      units: [
        { id: 'f01-guard', unitId: 'empire_infantry_t2_vanguard', position: { row: adjacentGuardian ? 0 : 1, column: 0 } },
        { id: 'f01-archer-a', unitId: 'empire_archer_t1', hp: 8, position: { row: 0, column: 1 } },
        { id: 'f01-healer', unitId: 'empire_priest_t1', position: { row: 1, column: adjacentGuardian ? 0 : 1 }, tactics: { actionPriority: ['heal', 'staff_hit'] } }
      ]
    },
    enemies: {
      lord,
      formation: { rows: 2, columns: 2 },
      units: [
        { id: 'f01-infantry', unitId: 'empire_infantry_t1', position: { row: 0, column: 1 }, tactics: { targetPriority: 'lowest_hp' } },
        { id: 'f01-archer-b', unitId: 'empire_archer_t1', position: { row: 1, column: 1 }, tactics: { targetPriority: 'lowest_hp' } }
      ]
    }
  };
}
