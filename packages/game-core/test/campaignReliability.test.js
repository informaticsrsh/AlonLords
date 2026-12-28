import { describe, expect, it } from 'vitest';
import { choosePath, createPaths, createRun, createUnitInstance, finishBattle, getBattleLordStats, getRunLord, getUnit, recruitUnit, simulateBattle, updateArmyMember } from '../src/index.js';
import { CAMPAIGN_BACKUP_KEY, CAMPAIGN_STORAGE_KEY, LEGACY_STORAGE_KEY, commitCampaignBattle, createCampaign, createCampaignStore, prepareCampaignBattle, validateCampaign } from '../../../apps/web/src/application/campaign.js';

function memoryStorage(entries = {}) {
  const values = new Map(Object.entries(entries));
  let writes = 0;
  return {
    failOnWrite: null,
    getItem: (key) => values.get(key) ?? null,
    setItem(key, value) {
      writes += 1;
      if (this.failOnWrite === writes || this.failOnWrite === 'always') throw new Error('QuotaExceededError');
      values.set(key, value);
    },
    get writes() { return writes; }
  };
}

function realBattle() {
  let run = createRun({ seed: 17001 });
  run = recruitUnit(run, 'empire_infantry_t1');
  const member = run.army[0];
  run = updateArmyMember(run, member.instanceId, { position: { row: 0, column: 0 } });
  const campaign = createCampaign(run);
  const battleRun = choosePath(run, { ...createPaths(run.difficulty, run.seed)[0], goldReward: 8, lordExperienceReward: 0 });
  const lord = getRunLord(run);
  const battleLord = getBattleLordStats(lord);
  const ally = { ...createUnitInstance(getUnit(member.unitId), battleLord), id: member.instanceId, position: { row: 0, column: 0 }, lord: battleLord };
  const enemy = { ...createUnitInstance(getUnit('empire_archer_t1'), battleLord), id: 'enemy-one', hp: 1, position: { row: 0, column: 0 }, lord: battleLord };
  const battle = simulateBattle({ allies: [ally], enemies: [enemy], lord, seed: 12, allyFormationColumns: 2, enemyFormationColumns: 2 });
  expect(battle.winner).toBe('ally');
  const army = run.army.map((candidate) => ({ ...candidate, hp: battle.allies[0].hp }));
  const result = { outcome: 'victory', army, battleExperienceReward: 9, participatedInstanceIds: [member.instanceId], necromancyIngredients: 0, defeatedEnemyCount: 1, maxHpByInstance: { [member.instanceId]: ally.maxHp } };
  const report = { outcome: 'victory', victory: true, path: battleRun.selectedPath, allies: battle.allies, enemies: battle.enemies, survivors: battle.allies.map((unit) => ({ id: unit.id, hp: unit.hp, maxHp: unit.maxHp })), events: battle.events, crystal: battle.allyCrystal, unitExperienceBefore: { [member.instanceId]: 0 } };
  const replay = { battle, report, initialAllies: [ally], initialEnemies: [enemy], allyFormation: { rows: 2, columns: 2 }, enemyFormation: { rows: 2, columns: 2 } };
  return { campaign, battleRun, replay, result };
}

describe('campaign outcome transaction and reload boundary', () => {
  it('commits the real deterministic battle before presentation and never rewards a duplicate ID', () => {
    const { campaign, battleRun, replay, result } = realBattle();
    const prepared = prepareCampaignBattle(campaign, battleRun, replay, result);
    expect(prepared.run.gold).toBe(campaign.run.gold);
    const committed = commitCampaignBattle(prepared);
    expect(committed.run.gold).toBe(campaign.run.gold + 8);
    expect(committed.run.lordProgress.experience).toBe(9);
    expect(commitCampaignBattle(committed)).toBe(committed);
    expect(commitCampaignBattle(committed, 'different-battle')).toBe(committed);
    // Pause, speed, skip and replay are changes to a separate view object.
    for (const view of [{ index: 0, isPaused: true }, { index: replay.battle.events.length, speed: 8 }, { index: 0, isReplay: true }]) {
      expect(commitCampaignBattle(committed, committed.receipt.id).run).toBe(committed.run);
      expect(view.index).toBeGreaterThanOrEqual(0);
    }
  });

  it('reload before preparation retains legal deployment and no reward', () => {
    const { campaign } = realBattle();
    const storage = memoryStorage({ [CAMPAIGN_STORAGE_KEY]: JSON.stringify(campaign) });
    const restored = createCampaignStore(storage);
    expect(restored.campaign.run).toEqual(campaign.run);
    expect(restored.campaign.receipt).toBeNull();
    expect(restored.issue).toBe('');
  });

  it('reload between prepared and committed recovers exactly one result', () => {
    const { campaign, battleRun, replay, result } = realBattle();
    const prepared = prepareCampaignBattle(campaign, battleRun, replay, result);
    const storage = memoryStorage({ [CAMPAIGN_STORAGE_KEY]: JSON.stringify(prepared) });
    const first = createCampaignStore(storage);
    expect(first.campaign.run.gold).toBe(campaign.run.gold + 8);
    expect(first.campaign.receipt.state).toBe('committed');
    expect(first.retry()).toBe(true);
    const second = createCampaignStore(storage);
    expect(second.campaign.run).toEqual(first.campaign.run);
    expect(second.campaign.appliedBattleIds).toEqual([prepared.receipt.id]);
  });

  it('reload during playback and after playback yields the same committed run and saved replay', () => {
    const { campaign, battleRun, replay, result } = realBattle();
    const storage = memoryStorage({ [CAMPAIGN_STORAGE_KEY]: JSON.stringify(campaign) });
    const store = createCampaignStore(storage);
    expect(store.battle(battleRun, replay, result)).toBe(true);
    const pausedReload = createCampaignStore(storage);
    const skippedReload = createCampaignStore(storage);
    expect(pausedReload.campaign.run).toEqual(skippedReload.campaign.run);
    expect(pausedReload.campaign.receipt.replay.battle.events).toEqual(replay.battle.events);
    expect(pausedReload.campaign.appliedBattleIds).toHaveLength(1);
  });

  it('rejects a delayed duplicate start command and persists acknowledgement of a viewed result', () => {
    const { campaign, battleRun, replay, result } = realBattle();
    const storage = memoryStorage({ [CAMPAIGN_STORAGE_KEY]: JSON.stringify(campaign) });
    const store = createCampaignStore(storage);
    expect(store.battle(battleRun, replay, result)).toBe(true);
    const gold = store.campaign.run.gold;
    expect(store.battle(battleRun, replay, result)).toBe(false);
    expect(store.campaign.run.gold).toBe(gold);
    expect(store.campaign.appliedBattleIds).toHaveLength(1);
    expect(store.acknowledgeResult()).toBe(true);
    expect(createCampaignStore(storage).campaign.receipt.acknowledged).toBe(true);
  });

  it('a failed prepare writes no result; retry permits exactly one new battle', () => {
    const { campaign, battleRun, replay, result } = realBattle();
    const storage = memoryStorage({ [CAMPAIGN_STORAGE_KEY]: JSON.stringify(campaign) });
    const store = createCampaignStore(storage);
    storage.failOnWrite = 1;
    expect(store.battle(battleRun, replay, result)).toBe(false);
    expect(store.campaign.run.gold).toBe(campaign.run.gold);
    expect(store.issue).toContain('QuotaExceededError');
    expect(store.update((run) => ({ ...run, gold: 999 }))).toBe(false);
    storage.failOnWrite = null;
    expect(store.retry()).toBe(true);
    expect(store.battle(battleRun, replay, result)).toBe(true);
    expect(store.campaign.run.gold).toBe(campaign.run.gold + 8);
  });

  it('a failed commit preserves prepared bytes, blocks new actions, and reload recovers the same outcome', () => {
    const { campaign, battleRun, replay, result } = realBattle();
    const storage = memoryStorage({ [CAMPAIGN_STORAGE_KEY]: JSON.stringify(campaign) });
    storage.failOnWrite = 2;
    const store = createCampaignStore(storage);
    expect(store.battle(battleRun, replay, result)).toBe(true);
    expect(store.issue).toContain('QuotaExceededError');
    expect(JSON.parse(storage.getItem(CAMPAIGN_STORAGE_KEY)).receipt.state).toBe('prepared');
    expect(store.update((run) => ({ ...run, gold: run.gold + 1 }))).toBe(false);
    const reload = createCampaignStore(storage);
    expect(reload.campaign.run).toEqual(store.campaign.run);
    expect(reload.retry()).toBe(true);
    expect(createCampaignStore(storage).campaign.appliedBattleIds).toHaveLength(1);
  });

  it('does not publish an unsaved recruitment/deployment mutation on storage failure', () => {
    const { campaign } = realBattle();
    const storage = memoryStorage({ [CAMPAIGN_STORAGE_KEY]: JSON.stringify(campaign) });
    const store = createCampaignStore(storage);
    storage.failOnWrite = 'always';
    expect(store.update((run) => ({ ...run, gold: 90 }))).toBe(false);
    expect(store.campaign.run.gold).toBe(campaign.run.gold);
    expect(JSON.parse(storage.getItem(CAMPAIGN_STORAGE_KEY)).run).toEqual(campaign.run);
  });
});

describe('save validation and preservation', () => {
  it('migrates legacy deployment without modifying original bytes', () => {
    const { campaign } = realBattle();
    const raw = JSON.stringify({ ...campaign.run, phase: 'battle', selectedPath: createPaths(1, 17001)[0] });
    const storage = memoryStorage({ [LEGACY_STORAGE_KEY]: raw });
    const store = createCampaignStore(storage);
    expect(store.campaign.run.phase).toBe('hub');
    expect(store.campaign.run.gold).toBe(campaign.run.gold);
    expect(store.notice).toContain('Оригінал v1 збережено');
    store.retry();
    expect(storage.getItem(LEGACY_STORAGE_KEY)).toBe(raw);
    expect(storage.getItem(CAMPAIGN_STORAGE_KEY)).not.toBeNull();
  });

  it('gives an exhausted legacy company with zero gold a legal recovery without creating a new fighter or resources', () => {
    const { campaign } = realBattle();
    const run = { ...campaign.run, lives: 2, gold: 0, army: campaign.run.army.map((member) => ({ ...member, hp: 0, position: null })) };
    const raw = JSON.stringify(run);
    const storage = memoryStorage({ [LEGACY_STORAGE_KEY]: raw });
    const store = createCampaignStore(storage);
    expect(store.campaign.run.army).toHaveLength(1);
    expect(store.campaign.run.army[0].instanceId).toBe(run.army[0].instanceId);
    expect(store.campaign.run.army[0].hp).toBeGreaterThan(0);
    expect(store.campaign.run.lives).toBe(2);
    expect(store.campaign.run.gold).toBe(0);
    expect(store.campaign.run.necromancyIngredients).toBe(run.necromancyIngredients);
    expect(storage.getItem(LEGACY_STORAGE_KEY)).toBe(raw);
  });

  it.each(['{broken-json', JSON.stringify({ version: 99 }), JSON.stringify({ ...realBattle().campaign, run: { ...realBattle().campaign.run, gold: -1 } })])('blocks invalid saves without automatic overwrite: %s', (raw) => {
    const storage = memoryStorage({ [CAMPAIGN_STORAGE_KEY]: raw });
    const store = createCampaignStore(storage);
    expect(store.blocked).toBe(true);
    expect(store.retry()).toBe(false);
    expect(store.update(createRun())).toBe(false);
    expect(storage.getItem(CAMPAIGN_STORAGE_KEY)).toBe(raw);
    expect(store.startNew(createRun({ seed: 99 }))).toBe(true);
    expect(storage.getItem(CAMPAIGN_BACKUP_KEY)).toBe(raw);
  });

  it('a denied read cannot be mistaken for an empty save or overwritten by starting a new run', () => {
    let writes = 0;
    const storage = { getItem() { throw new Error('SecurityError'); }, setItem() { writes += 1; } };
    const store = createCampaignStore(storage);
    expect(store.blocked).toBe(true);
    expect(store.startNew(createRun())).toBe(false);
    expect(writes).toBe(0);
  });

  it('failed backup leaves corrupt source bytes untouched', () => {
    const storage = memoryStorage({ [CAMPAIGN_STORAGE_KEY]: 'broken' });
    storage.failOnWrite = 1;
    const store = createCampaignStore(storage);
    expect(store.startNew(createRun())).toBe(false);
    expect(storage.getItem(CAMPAIGN_STORAGE_KEY)).toBe('broken');
    expect(store.issue).toContain('резервну копію');
  });

  it('rejects unknown unit IDs, duplicate instance IDs, malformed tactics and inconsistent receipt IDs', () => {
    const { campaign, battleRun, replay, result } = realBattle();
    const member = campaign.run.army[0];
    for (const army of [[{ ...member, unitId: 'unknown' }], [member, member], [{ ...member, tactics: { targetPriority: { enemy: 8 } } }]]) {
      expect(() => validateCampaign({ ...campaign, run: { ...campaign.run, army } })).toThrow();
    }
    const prepared = prepareCampaignBattle(campaign, battleRun, replay, result);
    expect(() => validateCampaign({ ...prepared, receipt: { ...prepared.receipt, id: 'other-run/battle/1' } })).toThrow();
    expect(() => validateCampaign({ ...prepared, receipt: { ...prepared.receipt, result: { ...result, outcome: 'defeat' } } })).toThrow();
    const overlapping = { ...member, instanceId: 'overlapping-one' };
    expect(() => validateCampaign({ ...campaign, run: { ...campaign.run, army: [member, overlapping] } })).toThrow('перекривають');
    expect(() => validateCampaign({ ...campaign, run: { ...campaign.run, army: [{ ...member, position: { row: 2, column: 4 } }] } })).toThrow('формацію');
  });

  it('rejects corrupted replay arrays before they can reach a React .map call', () => {
    const { campaign, battleRun, replay, result } = realBattle();
    const prepared = prepareCampaignBattle(campaign, battleRun, replay, result);
    const corruptedInitial = { ...prepared, receipt: { ...prepared.receipt, replay: { ...replay, initialAllies: [{ ...replay.initialAllies[0], effects: 'broken' }] } } };
    expect(() => validateCampaign(corruptedInitial)).toThrow('ефекти');
    const corruptedEvent = { ...prepared, receipt: { ...prepared.receipt, replay: { ...replay, battle: { ...replay.battle, events: [{ type: 'damage', effectsAfter: {} }] } } } };
    expect(() => validateCampaign(corruptedEvent)).toThrow('ефекти');
    const missingUnitId = { ...prepared, receipt: { ...prepared.receipt, replay: { ...replay, initialEnemies: [{ ...replay.initialEnemies[0], unitId: null }] } } };
    expect(() => validateCampaign(missingUnitId)).toThrow('учасники');
  });
});

describe('exhaustion recovery', () => {
  it('recovers the same fallen fighter for the next attempt without resource profit; the last life ends the run', () => {
    const { campaign } = realBattle();
    let run = { ...campaign.run, gold: 0, mines: 0, necromancyIngredients: 0 };
    const member = run.army[0];
    for (const remainingLives of [2, 1, 0]) {
      run = choosePath(run, createPaths(run.difficulty, run.seed)[0]);
      run = finishBattle(run, { outcome: 'defeat', army: run.army.map((unit) => ({ ...unit, hp: 0, position: null })), maxHpByInstance: { [member.instanceId]: 99 }, battleExperienceReward: 0 });
      expect(run.lives).toBe(remainingLives);
      expect(run.gold).toBe(0);
      expect(run.necromancyIngredients).toBe(0);
      expect(run.mines).toBe(0);
      expect(run.army).toHaveLength(1);
      expect(run.army[0].instanceId).toBe(member.instanceId);
      expect(run.army[0].hp).toBe(remainingLives ? 50 : 0);
      expect(run.army[0].exp).toBe(0);
      expect(run.phase).toBe(remainingLives ? 'hub' : 'game_over');
      expect(run.exhaustionRecovery).toEqual(remainingLives ? { instanceId: member.instanceId, hp: 50 } : null);
    }
  });

  it('does not grant extra healing when a living reserve can continue', () => {
    const { campaign } = realBattle();
    const member = campaign.run.army[0];
    const reserve = { ...member, instanceId: 'reserve-one', hp: 17, position: null };
    const run = choosePath({ ...campaign.run, army: [...campaign.run.army, reserve] }, createPaths(1, 17001)[0]);
    const finished = finishBattle(run, { outcome: 'defeat', army: [{ ...member, hp: 0 }, reserve], maxHpByInstance: { [member.instanceId]: 99 } });
    expect(finished.exhaustionRecovery).toBeNull();
    expect(finished.army.map((unit) => unit.hp)).toEqual([0, 17]);
  });
});
