import {
  applyFormationHealth,
  campHealth,
  createUnitInstance,
  generateEnemyArmy,
  getBattleLordStats,
  getBattleRewards,
  getRunLord,
  getTacticsFormation,
  getUnit,
  simulateBattle
} from '@empire/game-core';
import { localizeEnemyArmy, localizeLord, localizeUnit } from '../i18n.js';
import { campaignTactics } from './tactics.js';

export function formationSeed(run, path) {
  return (
    run.seed + run.difficulty * 100 + path.id.split('').reduce((total, char) => total + char.charCodeAt(0), 0)
  );
}

// The campaign and title demonstration use the same simulator and placement
// rules. Only the campaign caller has access to the store that commits rewards.
export function resolveEncounter(battleRun, capturePresentation = true) {
  const battleLordProfile = localizeLord(getRunLord(battleRun));
  const allyFormation = getTacticsFormation(battleLordProfile.tactics);
  const fieldedMembers = battleRun.army.filter(member => member.hp !== 0 && member.position);
  const fieldedLeadership = fieldedMembers.reduce(
    (total, member) => total + getUnit(member.unitId).combat.leadershipCost,
    0
  );
  const fieldedLeadershipLimit = battleRun.economicLimit + (battleLordProfile.attributes?.leadership ?? 0);
  if (!battleRun.selectedPath || fieldedMembers.length === 0 || fieldedLeadership > fieldedLeadershipLimit) return;
  const battleLord = getBattleLordStats(battleLordProfile);
  const alliesInBattle = applyFormationHealth(fieldedMembers.map(member => {
    const definition = localizeUnit(getUnit(member.unitId));
    const unit = {
      ...createUnitInstance(definition, battleLord),
      id: member.instanceId,
      unitId: member.unitId,
      lord: battleLord,
      position: member.position,
      tactics: campaignTactics(member, definition),
      battleCooldowns: { ...(member.battleCooldowns ?? {}) }
    };
    unit.hp = Math.min(unit.maxHp, member.hp ?? unit.maxHp);
    return unit;
  }));
  const enemyArmy = localizeEnemyArmy(
    generateEnemyArmy({
      pathId: battleRun.selectedPath.id,
      difficulty: battleRun.difficulty,
      seed: formationSeed(battleRun, battleRun.selectedPath)
    }),
    battleRun.selectedPath.id
  );
  const enemyLord = getBattleLordStats(enemyArmy.lord);
  const enemiesInBattle = applyFormationHealth(enemyArmy.units.map(member => ({
    ...createUnitInstance(localizeUnit(getUnit(member.unitId)), enemyLord),
    id: member.id,
    unitId: member.unitId,
    position: member.position,
    lord: enemyLord
  })));
  const battle = simulateBattle({
    allies: alliesInBattle,
    enemies: enemiesInBattle,
    lord: battleLordProfile,
    allyFormationColumns: allyFormation.columns,
    allyFormationRows: allyFormation.rows,
    enemyFormationRows: enemyArmy.formation.rows,
    enemyFormationColumns: enemyArmy.formation.columns,
    enemyCrystal: enemyArmy.crystal,
    necromancyIngredients: battleRun.necromancyIngredients,
    seed: battleRun.seed + battleRun.difficulty,
    capturePresentation
  });
  const outcome = battle.winner === 'ally' ? 'victory' : battle.winner === 'enemy' ? 'defeat' : 'draw';
  const victory = outcome === 'victory';
  const defeatedEnemies = battle.enemies.filter(unit => unit.hp === 0 && !unit.despawned);
  const battleExperienceReward = defeatedEnemies.reduce((total, unit) => total + (unit.experienceRewardOnKill ?? 0), 0);
  const rewards = getBattleRewards(battleRun, { outcome, battleExperienceReward, defeatedEnemyCount: defeatedEnemies.length });
  const battleUnitByInstance = new Map(battle.allies.map(unit => [unit.id, unit]));
  // Summons can survive the fight but do not share the permanent army's XP.
  const survivingUnitCount = fieldedMembers.filter(member => battleUnitByInstance.get(member.instanceId)?.hp > 0).length;
  const unitExperienceReward = survivingUnitCount > 0 ? battleExperienceReward / survivingUnitCount : 0;
  const report = {
    victory,
    outcome,
    rounds: battle.round,
    events: battle.events,
    path: battleRun.selectedPath,
    survivors: battle.allies.map(unit => ({
      id: unit.id,
      hp: Math.round(unit.hp),
      maxHp: Math.round(unit.maxHp)
    })),
    allies: battle.allies,
    enemies: battle.enemies,
    faith: Math.round(battle.battleSpirit),
    crystal: battle.allyCrystal,
    enemyArmy,
    battleExperienceReward,
    unitExperienceReward,
    survivingUnitCount,
    unitExperienceBefore: Object.fromEntries(fieldedMembers.map(member => [member.instanceId, member.exp ?? 0])),
    lordLevelBefore: battleLordProfile.level ?? 1,
    lordExperienceBefore: battleLordProfile.experience ?? 0,
    lordExperienceReward: rewards.lordExperienceReward,
    tileRewards: rewards.tileRewards,
    domainIncome: rewards.domainIncome
  };
  const updatedArmy = battleRun.army.map(member => {
    const battleUnit = battleUnitByInstance.get(member.instanceId);
    if (!battleUnit) return member;
    return {
      ...member,
      hp: campHealth(battleUnit).hp,
      position: battleUnit.hp > 0 ? member.position : null,
      battleCooldowns: { ...(battleUnit.battleCooldowns ?? {}) }
    };
  });
  const replay = {
    battle,
    report,
    initialAllies: alliesInBattle,
    initialEnemies: enemiesInBattle,
    allyFormation,
    enemyFormation: enemyArmy.formation
  };
  const result = {
    outcome,
    army: updatedArmy,
    battleExperienceReward,
    participatedInstanceIds: alliesInBattle.map(unit => unit.id),
    necromancyIngredients: battle.allyCrystal.necromancyIngredients ?? battleRun.necromancyIngredients,
    defeatedEnemyCount: defeatedEnemies.length,
    maxHpByInstance: Object.fromEntries(battle.allies.map(unit => [unit.id, campHealth(unit).maxHp]))
  };
  return { replay, result, lord: battleLordProfile };
}
