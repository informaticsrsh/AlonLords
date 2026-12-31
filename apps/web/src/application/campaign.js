import {
  BASE_TILES, COMMON_TILES, DOMAIN_RADIUS, RARE_TILES, campHealth, choosePath, createDefaultTactics, createDomain, createRun,
  createUnitInstance, finishBattle, getBattleLordStats, getBattleRewards, getLord, getRunLord, getTacticsFormation,
  getUnit, PATH_TILE_COUNTS, validateDomain
} from '@empire/game-core';

export const CAMPAIGN_STORAGE_KEY = 'empire-lords.campaign.v2';
export const LEGACY_STORAGE_KEY = 'empire-lords.run.v1';
export const CAMPAIGN_BACKUP_KEY = 'empire-lords.campaign.v2.backup';
const DOMAIN_VERSION = 2;
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const nonnegative = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const integer = (value) => nonnegative(value) && Number.isInteger(value);
function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}

/** Reject invalid domain data before it can reach the UI or a reward command. */
export function validateRun(run) {
  requireValue(isObject(run) && getLord(run.lordId), 'Невідомий лорд у збереженні.');
  requireValue(integer(run.domain?.radius), 'Немає коректного радіуса володінь.');
  validateDomain(run.domain, run.lordId);
  for (const key of ['seed', 'gold', 'difficulty', 'economicLimit', 'mines', 'necromancyIngredients']) {
    requireValue(nonnegative(run[key]), `Некоректне поле походу: ${key}.`);
  }
  requireValue(integer(run.lives) && run.lives <= 3 && integer(run.nextUnitNumber) && run.nextUnitNumber > 0, 'Некоректні життя або лічильник бійців.');
  requireValue(['hub', 'battle', 'game_over'].includes(run.phase), 'Невідома фаза походу.');
  requireValue((run.phase === 'game_over') === (run.lives === 0), 'Фаза походу не відповідає життям.');
  requireValue(Array.isArray(run.army), 'Немає списку армії.');
  const ids = new Set();
  for (const member of run.army) {
    requireValue(isObject(member) && typeof member.instanceId === 'string' && member.instanceId.length > 0 && !ids.has(member.instanceId), 'Повторний або відсутній ID бійця.');
    ids.add(member.instanceId);
    const unit = getUnit(member.unitId);
    requireValue(unit?.combat && (member.hp === null || nonnegative(member.hp)) && nonnegative(member.exp), 'Невідомий боєць або некоректні HP/EXP.');
    requireValue(member.position === null || (isObject(member.position) && integer(member.position.row) && integer(member.position.column) && member.position.row < 3 && member.position.column < 5), 'Некоректна позиція бійця.');
    requireValue(member.tactics === undefined || isObject(member.tactics), 'Некоректна тактика.');
    if (member.tactics?.actionPriority !== undefined) requireValue(Array.isArray(member.tactics.actionPriority) && member.tactics.actionPriority.every((id) => typeof id === 'string'), 'Некоректні пріоритети дій.');
    if (member.tactics?.targetPriority !== undefined) {
      requireValue(isObject(member.tactics.targetPriority), 'Некоректні пріоритети цілей.');
      for (const priorities of Object.values(member.tactics.targetPriority)) requireValue(Array.isArray(priorities) && priorities.every((id) => typeof id === 'string'), 'Некоректний список цілей.');
    }
    if (member.tactics?.actionRules !== undefined) requireValue(isObject(member.tactics.actionRules) && Object.values(member.tactics.actionRules).every(isObject), 'Некоректні правила дій.');
    if (member.battleCooldowns !== undefined) requireValue(isObject(member.battleCooldowns) && Object.values(member.battleCooldowns).every(nonnegative), 'Некоректні cooldown.');
  }
  requireValue(Array.isArray(run.unlockedUnitIds) && run.unlockedUnitIds.every((id) => getUnit(id)?.combat), 'Невідомі відкриті бійці.');
  requireValue(integer(run.hardBattleVictories), 'Некоректний прогрес відкриття.');
  requireValue(isObject(run.lordProgress) && integer(run.lordProgress.level) && run.lordProgress.level > 0 && nonnegative(run.lordProgress.experience) && integer(run.lordProgress.skillPoints) && isObject(run.lordProgress.attributes) && Object.values(run.lordProgress.attributes).every(integer), 'Некоректний розвиток лорда.');
  const formation = getTacticsFormation(getRunLord(run).tactics);
  const occupied = new Set();
  for (const member of run.army.filter((candidate) => candidate.hp !== 0 && candidate.position)) {
    const footprint = getUnit(member.unitId).gridFootprint ?? { rows: 1, columns: 1 };
    requireValue(member.position.row + footprint.rows <= formation.rows && member.position.column + footprint.columns <= formation.columns, 'Розстановка виходить за доступну формацію.');
    for (let row = member.position.row; row < member.position.row + footprint.rows; row += 1) {
      for (let column = member.position.column; column < member.position.column + footprint.columns; column += 1) {
        const cell = `${row}:${column}`;
        requireValue(!occupied.has(cell), 'Бійці перекривають клітинки формації.');
        occupied.add(cell);
      }
    }
  }
  if (run.phase === 'battle') validatePath(run.selectedPath);
  return run;
}

function validatePath(path) {
  requireValue(isObject(path) && ['safe', 'rich', 'risky'].includes(path.id), 'Невідомий маршрут.');
  const tiles = path.reward?.type === 'tiles';
  if (tiles) requireValue(path.reward.amount === PATH_TILE_COUNTS[path.id], 'Некоректна кількість тайлів.');
  for (const key of ['goldReward', 'lordExperienceReward', 'skillPointReward', 'economicLimitReward', 'mineReward']) {
    requireValue(path[key] === undefined || (!tiles && nonnegative(path[key])), 'Некоректна нагорода.');
  }
}

export function createCampaign(run = createRun()) {
  return { version: 2, domainVersion: DOMAIN_VERSION, runId: `${run.seed}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`, battleNumber: 0, appliedBattleIds: [], run: validateRun(run), receipt: null };
}

function validateEffects(effects) {
  requireValue(effects === undefined || (Array.isArray(effects) && effects.every((effect) => isObject(effect) && typeof effect.id === 'string' && typeof effect.kind === 'string' && (effect.duration === undefined || effect.duration === null || nonnegative(effect.duration)))), 'Пошкоджені ефекти запису бою.');
}

function validateSnapshot(unit) {
  if (unit?.campMaxHp !== undefined) requireValue(nonnegative(unit.campMaxHp) && unit.campMaxHp > 0 && unit.campMaxHp <= unit.maxHp, 'Пошкоджене базове здоров’я бійця.');
  requireValue(isObject(unit) && typeof unit.id === 'string' && typeof unit.unitId === 'string' && (getUnit(unit.unitId)?.combat || unit.unitId.startsWith('summon:')) && nonnegative(unit.hp) && nonnegative(unit.maxHp) && unit.maxHp > 0 && unit.hp <= unit.maxHp && (unit.name === undefined || typeof unit.name === 'string'), 'Пошкоджені учасники запису бою.');
  validateEffects(unit.effects);
  if (unit.cooldowns !== undefined) requireValue(isObject(unit.cooldowns) && Object.values(unit.cooldowns).every(nonnegative), 'Пошкоджені cooldown запису бою.');
}

function validateEvent(event) {
  requireValue(isObject(event) && typeof event.type === 'string', 'Пошкоджена подія бою.');
  validateEffects(event.effectsAfter);
  validateEffects(event.attackerEffectsAfter);
  if (event.summon !== undefined) validateSnapshot(event.summon);
  if (event.corpseMarker !== undefined && event.corpseMarker !== null) {
    requireValue(isObject(event.corpseMarker) && isObject(event.corpseMarker.position) && integer(event.corpseMarker.position.row) && integer(event.corpseMarker.position.column), 'Пошкоджена мітка тіла.');
  }
}

const incomeKeys = ['gold', 'wood', 'xp', 'ingredients'];

function validateRewards({ report, battle }, result, run, rewardVersion) {
  const pending = run.phase === 'battle';
  const tiles = report.path.reward?.type === 'tiles';
  requireValue([0, 1, DOMAIN_VERSION].includes(rewardVersion) && tiles === (rewardVersion !== 0), 'Невідома версія нагород.');
  if (pending) {
    requireValue(report.path.id === run.selectedPath.id && tiles === (run.selectedPath.reward?.type === 'tiles'), 'Маршрут не відповідає бою.');
  }
  if (!tiles) {
    requireValue(report.tileRewards === undefined && report.domainIncome === undefined, 'Некоректна нагорода старого бою.');
    return;
  }
  const { tileRewards, domainIncome } = report;
  const allowed = rewardVersion === 1 ? COMMON_TILES : BASE_TILES;
  requireValue(Array.isArray(tileRewards) && tileRewards.length === (report.victory ? report.path.reward.amount : 0) && tileRewards.every(tile => allowed.includes(tile)), 'Пошкоджені нагородні тайли.');
  requireValue(isObject(domainIncome) && incomeKeys.every(key => integer(domainIncome[key]) && (report.victory || domainIncome[key] === 0)), 'Пошкоджений дохід володінь.');
  requireValue(report.lordExperienceReward === result.battleExperienceReward + domainIncome.xp, 'Некоректний досвід лорда.');
  // The latest victory still identifies its roll after rebuilding. Only the
  // pre-battle map can verify the income. Preserve older committed reports.
  if (!pending && report.victory && rewardVersion === DOMAIN_VERSION) {
    const victories = run.domain.victories - 1;
    const before = { ...run, selectedPath: report.path, domain: { ...run.domain, victories } };
    const expected = getBattleRewards(before, result, rewardVersion);
    requireValue(victories >= 0 && tileRewards.every((tile, i) => tile === expected.tileRewards[i]), 'Здобич не відповідає перемозі.');
  }
  if (pending) {
    const kills = battle.enemies.filter(unit => unit.hp === 0 && !unit.despawned);
    const experience = kills.reduce((sum, unit) => sum + (unit.experienceRewardOnKill ?? 0), 0);
    const remaining = battle.allyCrystal?.necromancyIngredients ?? run.necromancyIngredients;
    requireValue(result.defeatedEnemyCount === kills.length && result.battleExperienceReward === experience &&
      report.battleExperienceReward === experience, 'Нагорода за переможених ворогів не відповідає бою.');
    requireValue(result.necromancyIngredients === remaining &&
      (report.crystal.necromancyIngredients ?? run.necromancyIngredients) === remaining, 'Залишок інгредієнтів не відповідає бою.');
    const expected = getBattleRewards(run, result, rewardVersion);
    requireValue(tileRewards.every((tile, i) => tile === expected.tileRewards[i]) && incomeKeys.every(key => domainIncome[key] === expected.domainIncome[key]), 'Нагороди не відповідають бою.');
  }
}

function validateReceipt(receipt, run) {
  requireValue(isObject(receipt) && typeof receipt.id === 'string' && ['prepared', 'committed'].includes(receipt.state), 'Некоректний запис бою.');
  requireValue(isObject(receipt.result) && ['victory', 'defeat', 'draw'].includes(receipt.result.outcome), 'Немає результату бою.');
  for (const key of ['battleExperienceReward', 'necromancyIngredients', 'defeatedEnemyCount']) requireValue(nonnegative(receipt.result[key]), 'Некоректні наслідки бою.');
  requireValue(Array.isArray(receipt.result.participatedInstanceIds) && isObject(receipt.result.maxHpByInstance) && Object.values(receipt.result.maxHpByInstance).every(nonnegative), 'Некоректні учасники бою.');
  const replay = receipt.replay;
  requireValue(isObject(replay) && isObject(replay.battle) && Array.isArray(replay.battle.events), 'Пошкоджений запис перегляду.');
  replay.battle.events.forEach(validateEvent);
  for (const key of ['initialAllies', 'initialEnemies']) {
    requireValue(Array.isArray(replay[key]), 'Пошкоджені початкові бійці.');
    replay[key].forEach(validateSnapshot);
  }
  for (const key of ['allyFormation', 'enemyFormation']) requireValue(isObject(replay[key]) && integer(replay[key].rows) && integer(replay[key].columns) && replay[key].rows > 0 && replay[key].rows <= 3 && replay[key].columns > 0 && replay[key].columns <= 5, 'Пошкоджена формація.');
  const report = replay.report;
  requireValue(isObject(report) && ['victory', 'defeat', 'draw'].includes(report.outcome) && Array.isArray(report.survivors) && Array.isArray(report.events) && isObject(report.crystal) && isObject(report.unitExperienceBefore), 'Пошкоджений звіт.');
  for (const collection of [report.allies, report.enemies, replay.battle.allies, replay.battle.enemies]) {
    requireValue(Array.isArray(collection), 'Пошкоджені учасники результату.');
    collection.forEach(validateSnapshot);
  }
  requireValue(report.survivors.every((unit) => isObject(unit) && typeof unit.id === 'string' && nonnegative(unit.hp) && nonnegative(unit.maxHp)), 'Пошкоджений список тих, хто вижив.');
  validatePath(report.path);
  const expectedOutcome = replay.battle.winner === 'ally' ? 'victory' : replay.battle.winner === 'enemy' ? 'defeat' : replay.battle.winner === 'draw' ? 'draw' : null;
  requireValue(expectedOutcome === receipt.result.outcome && expectedOutcome === report.outcome && report.victory === (expectedOutcome === 'victory'), 'Звіт не відповідає авторитетному результату.');
  validateRewards(replay, receipt.result, run, receipt.rewardVersion);
  requireValue(JSON.stringify(report.events) === JSON.stringify(replay.battle.events) && JSON.stringify(report.allies) === JSON.stringify(replay.battle.allies) && JSON.stringify(report.enemies) === JSON.stringify(replay.battle.enemies), 'Звіт та запис бою розходяться.');
  requireValue(new Set(receipt.result.participatedInstanceIds).size === receipt.result.participatedInstanceIds.length && JSON.stringify(receipt.result.participatedInstanceIds) === JSON.stringify(replay.initialAllies.map((unit) => unit.id)), 'Учасники не відповідають сценарію.');
  for (const member of receipt.result.army ?? []) {
    if (!receipt.result.participatedInstanceIds.includes(member.instanceId)) continue;
    const final = replay.battle.allies.find((unit) => unit.id === member.instanceId);
    const health = final && campHealth(final);
    requireValue(health && health.hp === member.hp && health.maxHp === receipt.result.maxHpByInstance[member.instanceId], 'HP бійця не відповідають результату.');
  }
}

function upgradeSixTileDomain(domain) {
  requireValue(isObject(domain) && !Object.hasOwn(domain, 'radius'), 'Пошкоджені старі володіння.');
  requireValue(isObject(domain.stock) && Object.keys(domain.stock).length === COMMON_TILES.length &&
    COMMON_TILES.every(type => Object.hasOwn(domain.stock, type)), 'Пошкоджений старий запас земель.');
  const emptyRares = Object.fromEntries(RARE_TILES.map(type => [type, 0]));
  return { ...domain, radius: DOMAIN_RADIUS, stock: { ...domain.stock, ...emptyRares } };
}

function upgradeCampaignDomain(campaign) {
  if (campaign.domainVersion === DOMAIN_VERSION) return campaign;
  const { run, receipt } = campaign;
  const preDomain = !Object.hasOwn(campaign, 'domainVersion') && isObject(run) && !Object.hasOwn(run, 'domain');
  requireValue(preDomain || campaign.domainVersion === 1, 'Непідтримувана версія володінь.');
  const domain = preDomain ? createDomain() : upgradeSixTileDomain(run?.domain);
  // A domain v1 campaign could itself carry a committed pre-domain replay.
  // Keep the original rules on this receipt only, even across repeated loads.
  const oldReplay = receipt?.state === 'committed' && receipt.replay?.report?.path?.reward?.type !== 'tiles';
  const rewardVersion = preDomain || oldReplay ? 0 : 1;
  return {
    ...campaign, domainVersion: DOMAIN_VERSION, run: { ...run, domain },
    receipt: receipt === null ? null : { ...receipt, rewardVersion }
  };
}

export function validateCampaign(campaign) {
  requireValue(isObject(campaign) && campaign.version === 2 && typeof campaign.runId === 'string' && integer(campaign.battleNumber), 'Непідтримувана версія збереження.');
  campaign = upgradeCampaignDomain(campaign);
  validateRun(campaign.run);
  requireValue(Array.isArray(campaign.appliedBattleIds) && campaign.appliedBattleIds.every((id) => typeof id === 'string') && new Set(campaign.appliedBattleIds).size === campaign.appliedBattleIds.length, 'Пошкоджений список зарахованих боїв.');
  if (campaign.receipt !== null) {
    validateReceipt(campaign.receipt, campaign.run);
    validateRun({ ...campaign.run, army: campaign.receipt.result.army });
    requireValue(campaign.receipt.id === `${campaign.runId}/battle/${campaign.battleNumber}`, 'ID бою не відповідає походу.');
    const committed = campaign.appliedBattleIds.includes(campaign.receipt.id);
    requireValue((campaign.receipt.state === 'committed') === committed, 'Неузгоджене зарахування результату.');
    requireValue((campaign.run.phase === 'battle') === !committed, 'Фаза походу не відповідає зарахуванню бою.');
  } else requireValue(campaign.run.phase !== 'battle', 'Немає запису незавершеного бою.');
  return campaign;
}

export function prepareCampaignBattle(campaign, battleRun, replay, result) {
  requireValue(!campaign.receipt || campaign.receipt.state === 'committed', 'Попередній результат ще не зараховано.');
  const battleNumber = campaign.battleNumber + 1;
  const id = `${campaign.runId}/battle/${battleNumber}`;
  return validateCampaign({ ...campaign, battleNumber, run: battleRun, receipt: { id, state: 'prepared', replay, result, rewardVersion: DOMAIN_VERSION } });
}

/** Exactly one authority commits outcome. Playback never calls finishBattle. */
export function commitCampaignBattle(campaign, id = campaign.receipt?.id) {
  if (!campaign.receipt || campaign.receipt.id !== id || campaign.appliedBattleIds.includes(id)) return campaign;
  if (campaign.domainVersion !== DOMAIN_VERSION) campaign = validateCampaign(campaign);
  const run = finishBattle(campaign.run, campaign.receipt.result, campaign.receipt.rewardVersion);
  return validateCampaign({ ...campaign, run, appliedBattleIds: [...campaign.appliedBattleIds, id], receipt: { ...campaign.receipt, state: 'committed' } });
}

function migrateLegacy(raw) {
  const saved = JSON.parse(raw);
  requireValue(isObject(saved) && Array.isArray(saved.army), 'Пошкоджений старий сейв.');
  // Match v2 migration. Only a newly started campaign gets a seeded pair.
  const defaults = createRun({ lordId: saved.lordId, seed: saved.seed });
  let domain = Object.hasOwn(saved, 'domain') ? saved.domain : createDomain();
  if (isObject(domain) && !Object.hasOwn(domain, 'radius')) domain = upgradeSixTileDomain(domain);
  const army = saved.army.map((entry, index) => {
    const member = typeof entry === 'string' ? { instanceId: `${entry}-${index + 1}`, unitId: entry, hp: null, exp: 0, position: null } : entry;
    const unit = getUnit(member?.unitId);
    requireValue(unit?.combat, 'Старий сейв містить невідомого бійця.');
    const tactics = { ...createDefaultTactics(unit), ...(member.tactics ?? {}) };
    if (typeof tactics.actionPriority === 'string') tactics.actionPriority = createDefaultTactics(unit).actionPriority;
    if (typeof tactics.targetPriority === 'string') tactics.targetPriority = createDefaultTactics(unit).targetPriority;
    return { hp: null, exp: 0, position: null, ...member, tactics };
  });
  // Old playback never saved its outcome. Return to preparation; no reward or
  // life can truthfully be inferred. Keep the original v1 bytes untouched.
  let run = validateRun({ ...defaults, ...saved, domain, army, nextUnitNumber: Math.max(saved.nextUnitNumber ?? 1, army.length + 1), ...(saved.phase === 'battle' ? { phase: 'hub', selectedPath: null } : {}) });
  if (run.phase === 'hub' && army.length > 0 && army.every((member) => member.hp === 0)) {
    const member = [...army].sort((left, right) => getUnit(left.unitId).combat.leadershipCost - getUnit(right.unitId).combat.leadershipCost || left.instanceId.localeCompare(right.instanceId))[0];
    const hp = Math.ceil(createUnitInstance(getUnit(member.unitId), getBattleLordStats(getRunLord(run))).maxHp / 2);
    run = { ...run, army: army.map((candidate) => candidate.instanceId === member.instanceId ? { ...candidate, hp, position: null } : candidate), exhaustionRecovery: { instanceId: member.instanceId, hp } };
  }
  return createCampaign(run);
}

/** Synchronous transaction boundary: actions persist before React publishes. */
export function createCampaignStore(storage) {
  let campaign;
  let issue = '';
  let blocked = false;
  let needsSave = false;
  let outdated = false;
  let notice = '';
  let originalRaw = null;
  try {
    originalRaw = storage.getItem(CAMPAIGN_STORAGE_KEY);
    if (originalRaw !== null) campaign = validateCampaign(JSON.parse(originalRaw));
    else {
      const legacy = storage.getItem(LEGACY_STORAGE_KEY);
      campaign = legacy === null ? createCampaign() : migrateLegacy(legacy);
      if (legacy !== null) notice = 'Старий сейв відновлено в новому форматі. Оригінал v1 збережено. Незавершений старий бій повернуто до підготовки без нагороди та втрати життя.' + (campaign.run.exhaustionRecovery ? ' Лазарет повернув одного наявного бійця з 50% HP. Розмістіть його на полі.' : '');
    }
    if (campaign.receipt?.state === 'prepared') {
      campaign = commitCampaignBattle(campaign);
      needsSave = true;
      notice = 'Перерваний результат бою відновлено та зараховано один раз.';
    }
  } catch (error) {
    campaign = createCampaign();
    blocked = true;
    issue = `Збереження не завантажено: ${error.message} Дані не змінено. Новий похід можна почати лише зі збереженням резервної копії.`;
  }
  // Never roll back progress saved in a different tab. Keep the baseline
  // through failed writes, and advance it after BOTH phases of a battle.
  function currentSave() {
    if (!outdated && storage.getItem(CAMPAIGN_STORAGE_KEY) === originalRaw) return true;
    outdated = true;
    blocked = true;
    issue = 'Похід змінено в іншій вкладці. Оновіть сторінку, щоб продовжити з останнього збереження.';
    return false;
  }
  function persist(next) {
    try {
      const bytes = JSON.stringify(validateCampaign(next));
      if (!currentSave()) return false;
      storage.setItem(CAMPAIGN_STORAGE_KEY, bytes);
      originalRaw = bytes;
      campaign = next;
      issue = '';
      needsSave = false;
      return true;
    } catch (error) {
      issue = `Не вдалося зберегти похід: ${error.message} Нові дії заблоковано до повторного збереження.`;
      return false;
    }
  }
  return {
    get campaign() { return campaign; },
    get issue() { return issue; },
    get notice() { return notice; },
    get blocked() { return blocked; },
    get outdated() { return outdated; },
    update(updater) {
      if (blocked || needsSave || issue) return false;
      const run = typeof updater === 'function' ? updater(campaign.run) : updater;
      if (run === campaign.run) return true;
      return persist({ ...campaign, run, started: true });
    },
    battle(battleRun, replay, result) {
      if (blocked || needsSave || issue) return false;
      const expected = choosePath(campaign.run, battleRun.selectedPath);
      // A delayed double-click carries the old prebattle run. Never accept it
      // as a second command against a campaign that has already advanced.
      if (expected === campaign.run || JSON.stringify(expected) !== JSON.stringify(battleRun)) return false;
      const prepared = prepareCampaignBattle(campaign, battleRun, replay, result);
      if (!persist(prepared)) return false;
      campaign = commitCampaignBattle(prepared);
      needsSave = true;
      persist(campaign);
      return true;
    },
    acknowledgeResult() {
      if (blocked || needsSave || issue || !campaign.receipt) return false;
      return persist({ ...campaign, receipt: { ...campaign.receipt, acknowledged: true } });
    },
    retry() {
      if (blocked) return false;
      return persist(campaign);
    },
    startNew(run, started = true) {
      try {
        // Refresh the bytes before backing up; a read error cannot be treated
        // as permission to overwrite a save that we could not inspect.
        if (!currentSave()) return false;
        if (originalRaw !== null) storage.setItem(CAMPAIGN_BACKUP_KEY, originalRaw);
        if (!persist({ ...createCampaign(run), started })) return false;
        blocked = false;
        notice = 'Новий похід збережено. Попередній сейв v2, якщо був, лишився в резервній копії.';
        return true;
      } catch (error) {
        issue = `Не вдалося зберегти резервну копію: ${error.message} Попередній сейв не змінено.`;
        return false;
      }
    }
  };
}
