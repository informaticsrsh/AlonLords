/* eslint-disable react/prop-types */
import { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BATTLE_TIME_LIMIT_SECONDS, choosePath, createDefaultTactics, createGrid, createPaths as createCorePaths, createRun, createUnitInstance, discardDeadUnit, evolveUnit, generateEnemyArmy as generateCoreEnemyArmy, getActionUsesPerBattle, getBattleLordStats, getEvolutionRequirements, getLord as getCoreLord, getLordSkillEffects, getRecruitmentCost, getRecruitableUnits as getCoreRecruitableUnits, getRouteScouts, getRunLord as getCoreRunLord, getTacticsFormation, getUnit as getCoreUnit, getUnitExperienceCap, getUnitUnlockProgress, healUnit, isRareTile, lords as allLords, moveUnit, recruitUnit, reviveUnit, spendLordAttributePoint, units as allUnits, updateArmyMember } from '@empire/game-core';
import { getStoredLocale, localeStorageKey, localizeEnemyArmy, localizeLord, localizePath, localizeUnit, observeLocalizedContent, setActiveLocale, supportedLocales, translate, translateActive } from './i18n';
import './styles.css';
import { createCampaignStore } from './application/campaign.js';
import { companyExperience } from './application/results.js';
import './application/campaign.css';
import { Realm } from './realm/Realm';
import { Codex } from './realm/Codex';
import { formationSeed, resolveEncounter } from './application/encounter.js';
import { targetPriorityOptions, movePriorityItem, actionPriorityOrder, actionConditionKind, actionRuleFor, targetPriorityOrder, canConfigureTargetsFor } from './application/tactics.js';
import { Profile } from './realm/Profile';
import { Orders } from './realm/Orders';
import { scoutLabel, tileName } from './realm/domain/content';
import { soldierDefinition, soldierName as deploymentMemberName } from './realm/deployment.js';

const query = new window.URLSearchParams(window.location.search);
const classic = query.get('classic') === '1';
// Development playthroughs are tab-local and never load or spend the player's save.
const rehearsal = import.meta.env.DEV && query.has('rehearsal');
const storage = () => rehearsal ? window.sessionStorage : window.localStorage;

const getEmpireUnit = (unitId) => localizeUnit(getCoreUnit(unitId));
const getEmpireLord = (lordId) => localizeLord(getCoreLord(lordId));
const getRunLord = (run) => localizeLord(getCoreRunLord(run));
const getRecruitableUnits = (run) => getCoreRecruitableUnits(run).map(localizeUnit);
const createPaths = (difficulty, seed) => createCorePaths(difficulty, seed).map(localizePath);
const generateEnemyArmy = (options) => localizeEnemyArmy(generateCoreEnemyArmy(options), options.pathId);
const artUrl = (file) => `${import.meta.env.BASE_URL}art/${file}`;
const lordPortraits = {
  empire_lord_henrik: artUrl('lord-henrik.png'),
  empire_lord_arthur: artUrl('lord-arthur.png'),
  necro_lord_korvin: artUrl('necropolis-lord-portraits.png'),
  necro_lord_avern: artUrl('necropolis-lord-portraits.png'),
  hybrid_lord_vaylar: artUrl('necropolis-lord-portraits.png')
};
const lordPortraitPositions = {
  necro_lord_korvin: '0% 50%',
  necro_lord_avern: '50% 50%',
  hybrid_lord_vaylar: '100% 50%'
};
const unitPortraitPositions = {
  empire_archer_t1: '0% 0%', empire_infantry_t1: '33.333% 0%', empire_priest_t1: '66.667% 0%', empire_silent_t1: '100% 0%',
  empire_truth_t1: '0% 100%', empire_inquisition_t1: '33.333% 100%', empire_knight_t1: '66.667% 100%'
};
const unitLinePortraitPositions = {
  archer: '0% 0%', infantry: '33.333% 0%', priest: '66.667% 0%', silent: '100% 0%',
  truth: '0% 100%', inquisition: '33.333% 100%', knight: '66.667% 100%'
};
const necropolisUnitPortraitPositions = {
  zombie: '0% 0%', skeleton: '33.333% 0%', vampire: '66.667% 0%', cultist: '100% 0%',
  plaguedoc: '0% 100%', garrison: '33.333% 100%', cursed: '66.667% 100%', gravedigger: '100% 100%'
};
const summonPortrait = {
  sheet: 'necropolis-unit-portraits.png',
  position: necropolisUnitPortraitPositions.skeleton
};

function LordPortrait({ lordId, alt = '' }) {
  const position = lordPortraitPositions[lordId];
  if (!position) return <img src={lordPortraits[lordId]} alt={alt} />;
  return <span className="lord-portrait-sprite" role="img" aria-label={alt} style={{ backgroundImage: `url(${lordPortraits[lordId]})`, backgroundPosition: position }} />;
}

function getUnitPortraitPosition(unitId) {
  if (unitPortraitPositions[unitId]) return unitPortraitPositions[unitId];
  const necropolisLine = unitId.match(/^necro_([^_]+)_t\d+(?:_|$)/)?.[1];
  if (necropolisLine) return necropolisUnitPortraitPositions[necropolisLine] ?? '100% 100%';
  const line = unitId.match(/^empire_(.+?)_t\d+(?:_|$)/)?.[1];
  return unitLinePortraitPositions[line] ?? '100% 100%';
}

function getUnitTier(unitId) {
  return Number(unitId.match(/_t(\d+)(?:_|$)/)?.[1] ?? 1);
}

function UnitPortrait({ unitId, className = '' }) {
  const isSummon = unitId.startsWith('summon:');
  const tier = getUnitTier(unitId);
  const portraitSheet = isSummon ? summonPortrait.sheet : unitId.startsWith('necro_') ? 'necropolis-unit-portraits.png' : 'imperial-unit-portraits.png';
  const portraitPosition = isSummon ? summonPortrait.position : getUnitPortraitPosition(unitId);
  return <span className={`unit-portrait tier-${tier} ${isSummon ? 'summon-portrait' : ''} ${className}`} aria-hidden="true" data-tier={tier > 1 ? `T${tier}` : undefined} data-summon={isSummon || undefined} style={{ backgroundImage: `url(${artUrl(portraitSheet)})`, backgroundPosition: portraitPosition }} />;
}

function battleEventInfo(event) {
  if (!event) return { kind: 'ready', icon: '✦', label: 'Армії займають позиції', amount: null };
  if (event.type === 'heal') return { kind: 'heal', icon: '✦', label: 'Зцілення', amount: event.amount };
  if (event.type === 'buff') return { kind: 'buff', icon: '↑', label: 'Посилення', amount: null };
  if (event.type === 'debuff') return { kind: 'debuff', icon: '↓', label: 'Послаблення', amount: null };
  if (event.type === 'control' || event.type === 'control_skip') return { kind: 'control', icon: '⚡', label: 'Контроль', amount: null };
  if (event.type === 'death') return { kind: 'death', icon: '☠', label: 'Юніт вибув', amount: null };
  if (event.type === 'faith') return { kind: 'faith', icon: '✦', label: 'Віра змінюється', amount: event.value };
  const damageType = event.damageType ?? 'physical';
  const damageLabels = { physical: 'Фізична шкода', fire: 'Вогняна шкода', holy: 'Свята шкода', arcane: 'Магічна шкода', ice: 'Крижана шкода', poison: 'Отрута', lightning: 'Блискавка' };
  if (event.type === 'reflect') return { kind: 'damage', damageType, icon: '↶', label: 'Відбиття', amount: event.amount };
  if (event.type === 'counter') return { kind: 'damage', damageType, icon: '↯', label: 'Контратака', amount: event.amount };
  return { kind: 'damage', damageType, icon: event.isCritical ? '✹' : '⚔', label: event.isCritical ? `Критичний удар · ${damageLabels[damageType] ?? 'Шкода'}` : damageLabels[damageType] ?? 'Шкода', amount: event.amount ?? event.damage };
}

function effectIcon(effect) {
  if (effect.kind === 'buff') return effect.id.includes('shield') ? '🛡' : '↑';
  if (effect.kind === 'control') return '⚡';
  if (effect.id.includes('burn')) return '🔥';
  if (effect.id.includes('poison')) return '☠';
  if (effect.id.includes('armor') || effect.id.includes('resist')) return '🛡';
  return '↓';
}

function actionEvents(events) {
  const turnEvents = events.filter((event) => ['attack', 'damage', 'heal', 'buff', 'debuff', 'control', 'reposition', 'control_skip'].includes(event.type));
  return turnEvents.filter((event, index) => {
    const previous = turnEvents[index - 1];
    return !previous || event.type === 'control_skip' || previous.type === 'control_skip'
      || previous.attackerId !== event.attackerId || previous.actionId !== event.actionId || previous.round !== event.round;
  });
}

function nextActionTiming(playback, unitId) {
  const timeline = actionEvents(playback.battle.events);
  const elapsed = actionEvents(playback.battle.events.slice(0, playback.index)).length;
  const next = timeline.slice(elapsed).findIndex((event) => (event.attackerId ?? event.unitId) === unitId);
  if (next < 0) return { remaining: null, progress: 0, label: 'дій не залишилось' };
  const remaining = next;
  const progress = Math.max(0, Math.min(100, 100 - remaining * 20));
  return { remaining, progress, label: remaining === 0 ? 'дія зараз' : `до дії: ${remaining}` };
}
const factions = [{ id: 'empire', emblem: '✥' }, { id: 'necropolis', emblem: '☠' }];

function LocaleFlag({ locale }) {
  if (locale === 'uk') return <svg className="locale-flag" viewBox="0 0 60 30" aria-hidden="true"><path fill="#005bbb" d="M0 0h60v15H0z" /><path fill="#ffd500" d="M0 15h60v15H0z" /></svg>;
  return <svg className="locale-flag" viewBox="0 0 60 30" aria-hidden="true">
    <rect width="60" height="30" fill="#012169" />
    <path d="M0 0 60 30M60 0 0 30" stroke="#fff" strokeWidth="7" />
    <path d="M0 0 60 30M60 0 0 30" stroke="#c8102e" strokeWidth="3" />
    <path d="M30 0v30M0 15h60" stroke="#fff" strokeWidth="10" />
    <path d="M30 0v30M0 15h60" stroke="#c8102e" strokeWidth="5" />
  </svg>;
}

function LanguageSwitcher({ locale, onChange }) {
  return <div className="language-switcher" role="group" aria-label={translate(locale, 'language.label')}>
    {supportedLocales.map((option) => <button
      type="button"
      className={option === locale ? 'active' : ''}
      key={option}
      aria-pressed={option === locale}
      title={translate(locale, `language.${option}`)}
      onClick={() => onChange(option)}
    ><LocaleFlag locale={option} /><span className="sr-only">{translate(locale, `language.${option}`)}</span></button>)}
  </div>;
}

function formatStat(value) {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) return String(value);
  return Number.isInteger(numericValue) ? numericValue : Number(numericValue.toFixed(1));
}

function formatPathReward(reward, locale, known) {
  if (!reward) return locale === 'uk' ? 'немає' : 'none';
  if (reward.type === 'tiles' && known) {
    const rare = isRareTile(known) ? (locale === 'uk' ? 'Рідкісна земля · ' : 'Rare land · ') : '';
    return rare + scoutLabel(known, reward.amount, locale === 'uk');
  }
  if (reward.type === 'tiles') return `+${reward.amount} ${locale === 'uk' ? 'випадкові тайли' : 'random tiles'}`;
  const labels = {
    gold: 'золота',
    lord_experience: 'досвіду лорду',
    skill_points: 'поінт навички',
    mines: 'шахта'
  };
  return `+${reward.amount} ${labels[reward.type] ?? reward.type}`;
}

function getActionValue(action, lord) {
  if (!action.formula) return null;
  const { base = 0, lordStat, multiplier = 0, resultMultiplier = 1 } = action.formula;
  return (base + (lord?.[lordStat] ?? 0) * multiplier) * resultMultiplier;
}

const lordStatNames = {
  vitality: 'Витривалість',
  battlePower: 'Бойова сила',
  crystalRegenSpeed: 'Регенерація кристалу',
  crystalVolume: 'Сила кристалу',
  leadership: 'Лідерство',
  tactics: 'Тактика'
};
const roleNames = { melee: 'Ближній бій', ranged: 'Дальній бій', caster: 'Заклинач' };
const effectNames = { damage: 'Шкода', heal: 'Зцілення', buff: 'Посилення', debuff: 'Послаблення', control: 'Контроль' };
const usesNecromancyIngredients = (unit) => unit?.faction === 'necropolis' && ['zombie', 'skeleton'].includes(unit.line);
const positionConditionNames = {
  is_own_vanguard_unshielded: 'Передній ряд без прикриття',
  is_own_backline: 'Тиловий ряд',
  is_own_vanguard: 'Передній ряд',
  no_adjacent_allies: 'Без сусідніх союзників',
  adjacent_ally_melee: 'Поруч союзник ближнього бою'
};

function positionConditionDescription(condition) {
  if (positionConditionNames[condition]) return positionConditionNames[condition];
  const adjacent = condition?.match(/^adjacent_ally_count>=(\d+)$/);
  return adjacent ? `Поруч союзників: ${adjacent[1]}+` : 'Позиційна умова';
}

function getFormulaBreakdown(formula, lord) {
  if (!formula) return null;
  const { base = 0, lordStat, multiplier = 0, resultMultiplier = 1 } = formula;
  const statValue = lord?.[lordStat] ?? 0;
  const subtotal = base + statValue * multiplier;
  const result = subtotal * resultMultiplier;
  const statName = lordStatNames[lordStat] ?? lordStat;
  const expression = `${formatStat(base)} + ${formatStat(multiplier)} × ${statName} (${formatStat(statValue)})`;
  return {
    result,
    statName,
    statValue,
    calculation: resultMultiplier === 1
      ? `${expression} = ${formatStat(result)}`
      : `(${expression}) × ${formatStat(resultMultiplier)} = ${formatStat(result)}`
  };
}

function actionTargetDescription(action) {
  const side = action.targetRule?.side === 'ally' ? 'союзника' : 'ворога';
  const selection = { nearest: 'найближчого', lowest_hp: 'з найменшим здоров’ям', highest_threat: 'з найбільшою загрозою', random: 'випадкового', self: 'себе' }[action.targetRule?.selection] ?? 'ціль';
  const count = action.targetRule?.count ?? 1;
  return action.targetRule?.selection === 'self' ? 'Ціль: себе' : `Ціль: ${count > 1 ? `${count} ${side === 'ворога' ? 'ворогів' : 'союзників'}` : `${selection} ${side}`}`;
}

function actionTacticSummary(action) {
  const target = action.targetRule?.selection === 'self' ? 'на себе'
    : action.targetRule?.selection === 'corpse_of_dead_ally' ? 'на полеглого союзника'
      : action.targetRule?.side === 'ally' ? 'на союзника' : 'на ворога';
  return `${effectNames[action.effectKind] ?? action.effectKind} ${target}${action.manaCost ? ` · ${action.manaCost} кристала` : ''}${action.cooldown ? ` · відновлення ${action.cooldown}` : ''}`;
}

function LordProfileButton({ lord, onClick, label }) {
  const profileLabel = label ?? translateActive('lord.profile');
  return <button className="lord-profile-button" onClick={onClick} aria-label={translateActive('lord.openProfile', { name: lord.name })}>
    <span className="lord-profile-icon"><LordPortrait lordId={lord.id} /></span>
    <span><small>{translateActive('lord.label')}</small><b>{profileLabel}</b></span>
  </button>;
}

function getLordUnitAvailability(lord) {
  const starterUnitIds = new Set(lord.starterUnitIds ?? []);
  const sharedFactionUnitIds = allLords.filter((candidate) => candidate.primaryFaction === lord.primaryFaction)
    .map((candidate) => candidate.starterUnitIds ?? [])
    .reduce((shared, unitIds) => shared.filter((unitId) => unitIds.includes(unitId)));
  const unitNames = (unitIds) => unitIds.map((unitId) => getEmpireUnit(unitId)?.name).filter(Boolean).join(', ');
  return {
    factionUnits: unitNames(sharedFactionUnitIds),
    specialUnits: unitNames([...starterUnitIds].filter((unitId) => !sharedFactionUnitIds.includes(unitId))),
    unlockableUnits: allUnits
      .filter((unit) => unit.tier === 1 && unit.faction === lord.primaryFaction && !starterUnitIds.has(unit.id))
      .map((unit) => localizeUnit(unit).name)
      .join(', ')
  };
}

function LordUnitAvailability({ lord, compact = false }) {
  const availability = getLordUnitAvailability(lord);
  return <section className={`lord-unit-availability ${compact ? 'compact' : ''}`}>
    <b>{translateActive('lord.unitRoster')}</b>
    <div><small>{translateActive('lord.factionUnits')}</small><span>{availability.factionUnits}</span></div>
    <div><small>{translateActive('lord.specialStarter')}</small><span>{availability.specialUnits}</span></div>
    <div><small>{translateActive('lord.hardUnlocks')}</small><span>{availability.unlockableUnits}</span></div>
  </section>;
}

function LordSkillContent({ lord, skill }) {
  if (lord.id === 'empire_lord_arthur') return <>
    <p>Здоровий союзник завдає додаткової шкоди пораненому ворогу. Якщо після цього удару ціль майже переможена — вона буде страчена.</p>
    <div className="skill-calculations">
      <div><b>Умова</b><span>HP союзника &gt; {formatStat(skill.healthyAllyThreshold * 100)}% і HP ворога &lt; {formatStat(skill.woundedTargetThreshold * 100)}%</span><small>90% − 2% × рівень; 18% + 1,6% × рівень</small></div>
      <div><b>Додаткова шкода</b><span>Шкода удару × {formatStat(skill.mercyDamageMultiplier * 100)}%</span><small>15% + 2% × рівень</small></div>
      <div><b>Страта</b><span>Після удару HP ворога &lt; {formatStat(skill.executeThreshold * 100)}%</span><small>6% + 0,7% × рівень</small></div>
    </div>
  </>;
  if (lord.id === 'necro_lord_korvin') return <>
    <p>Підсилює тільки Гнилий полк — усіх юнітів із ID <code>necro_zombie</code>. Інші лінії Некрополя цього бонусу не отримують.</p>
    <div className="skill-calculations">
      <div><b>Здоров’я полку</b><span>HP +{formatStat((skill.hpFormulaMultiplier - 1) * 100)}%</span><small>1% на 1 рівні → 10% на 20 рівні</small></div>
      <div><b>Шкода дій</b><span>Шкода +{formatStat((skill.actionDamageMultiplier - 1) * 100)}%</span><small>Працює для атак і здібностей Гнилого полку</small></div>
      <div><b>Фізичний опір</b><span>+{formatStat(skill.physicalResistanceBonus)}</span><small>+10 на 1 рівні → +30 на 20 рівні</small></div>
    </div>
  </>;
  if (lord.id === 'necro_lord_avern') return <>
    <p>Збільшує результат кожної завершеної дії юніта Некрополя, якщо вона витратила інгредієнт некромантії. Витрата ресурсу не зменшується.</p>
    <div className="skill-calculations">
      <div><b>Ефективність інгредієнтів</b><span>Результат дії × {formatStat(skill.ingredientEffectMultiplier)}</span><small>+10% на 1 рівні → +50% на 20 рівні</small></div>
      <div><b>На що діє</b><span>Лікування, шкода й відновлення кристала</span><small>Лише дії Некрополя з ingredientCost &gt; 0</small></div>
      <div><b>Виключення</b><span>Альтернативний призов не масштабується</span><small>Він створює призов за 1 інгредієнт, а не посилює числовий ефект</small></div>
    </div>
  </>;
  if (lord.id === 'hybrid_lord_vaylar') return <>
    <p>Постійна гібридна навичка: найм і базові фракційні правила відкриті для Імперії та Некрополя в одній армії.</p>
    <div className="skill-calculations">
      <div><b>Найм</b><span>Імперія + Некрополь</span><small>Первинна фракція: Імперія; вторинна: Некрополь</small></div>
      <div><b>Базові бонуси</b><span>Обидві фракції активні одночасно</span><small>Віра діє на юнітів Імперії, а нежить Некрополя повертається з 50% HP</small></div>
      <div><b>Масштабування</b><span>Не залежить від рівня лорда</span><small>Пакт працює від початку походу</small></div>
    </div>
  </>;
  return <>
    <p>Змінює Віру під час бою: за знищеного ворога вона зростає швидше, а за смерть союзника — втрачається менше.</p>
    <div className="skill-calculations">
      <div><b>Віра за перемогу</b><span>10 × {formatStat(skill.faithGainMultiplier)} = {formatStat(10 * skill.faithGainMultiplier)}</span><small>Множник: 1,3 + 0,03 × рівень, максимум 2</small></div>
      <div><b>Втрата Віри</b><span>10 × {formatStat(skill.faithLossMultiplier)} = {formatStat(10 * skill.faithLossMultiplier)}</span><small>Множник: 1 − 0,02 × рівень, мінімум 0,5</small></div>
      <div><b>Присутність у бою</b><span>{formatStat(Math.min(0.7 + 0.015 * ((lord.level ?? 1) - 1), 0.9) * 100)}% базових бойових параметрів</span><small>70% + 1,5% × (рівень − 1), максимум 90%</small></div>
      <div><b>Віра понад 80</b><span>Швидкість ×{formatStat(skill.highFaithSpeedMultiplier)} · опір +{formatStat(skill.highFaithResistanceBonus * 100)}% · крит +{formatStat(skill.highFaithCritBonus * 100)}%</span><small>Бонуси зростають разом із рівнем лорда</small></div>
      <div><b>Віра нижче 20</b><span>Швидкість ×{formatStat(skill.lowFaithSpeedMultiplier)}</span><small>0,8 + 0,01 × рівень, максимум ×1</small></div>
    </div>
  </>;
}

function LordDetails({ lord, onClose, onChoose, onSpendAttributePoint, canSpendAttributePoint = false }) {
  const battleLord = getBattleLordStats(lord);
  const skill = getLordSkillEffects(lord);
  const experience = lord.experience ?? 0;
  const experienceToNextLevel = lord.experienceToNextLevel ?? 100;
  const progress = experienceToNextLevel ? Math.min(100, experience / experienceToNextLevel * 100) : 100;
  const statItems = [
    { id: 'leadership', name: 'Лідерство', value: lord.leadership, increase: '+1' },
    { id: 'tactics', name: 'Тактика', value: lord.tactics, increase: '+1' },
    { id: 'battlePower', name: 'Бойова сила', value: lord.battlePower, battleValue: battleLord.battlePower, increase: '+1' },
    { id: 'vitality', name: 'Витривалість', value: lord.vitality, battleValue: battleLord.vitality, increase: '+1' },
    { id: 'crystalVolume', name: 'Сила кристалу', value: lord.crystalVolume, increase: '+5' },
    { id: 'crystalRegenSpeed', name: 'Регенерація кристалу', value: lord.crystalRegenSpeed / 5, battleValue: battleLord.crystalRegenSpeed / 5, suffix: '/с', increase: '+0,2/с' }
  ];
  useEffect(() => {
    const closeOnEscape = (event) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <article className="lord-details modal-dialog" role="dialog" aria-modal="true" aria-label={translateActive('lord.profile')}>
      <header className="lord-details-heading">
        <div className="lord-details-title"><span className="lord-details-crest">✦</span><div><p className="eyebrow">{translateActive('lord.profile')}</p><h2>{lord.name}</h2><span>{lord.description}</span></div></div>
        <button className="details-close" onClick={onClose} aria-label={translateActive('lord.closeProfile')}>×</button>
      </header>
      <div className="lord-dossier-layout">
        <aside className="lord-dossier-identity">
          <div className="lord-dossier-portrait"><LordPortrait lordId={lord.id} alt={lord.name} /></div>
          <section className="lord-level-card">
            <div><span>{translateActive('lord.level')}</span><b>{lord.level ?? 1}</b></div>
            <div className="lord-experience"><span>{translateActive('lord.experienceToLevel', { level: Number(lord.level ?? 1) + 1 })}</span><b>{formatStat(experience)} / {formatStat(experienceToNextLevel)}</b><i><em style={{ width: `${progress}%` }} /></i></div>
            <div><span>{translateActive('lord.skillPoints')}</span><b>{lord.skillPoints ?? 0}</b><small>{translateActive('lord.perLevel')}</small></div>
          </section>
          <div className="lord-dossier-tags"><span>{lord.primaryFaction === 'empire' ? 'Імперія' : lord.primaryFaction === 'necropolis' ? 'Некрополь' : 'Гібрид'}</span><span>{translateActive('lord.label')}</span></div>
        </aside>
        <div className="lord-dossier-content">
          <section className="lord-details-section lord-attributes-section">
            <h3>{translateActive('lord.attributes')}</h3>
            <div className="lord-profile-stats">
              {statItems.map((stat) => <div key={stat.id}><span>{stat.name}</span><b>{formatStat(stat.value)}{stat.suffix ?? ''}</b>{stat.battleValue !== undefined && stat.battleValue !== stat.value && <small>У бою: {formatStat(stat.battleValue)}{stat.suffix ?? ''}</small>}{onSpendAttributePoint && <button className="attribute-upgrade" disabled={!canSpendAttributePoint || (lord.skillPoints ?? 0) < 1} onClick={() => onSpendAttributePoint(stat.id)}>Покращити {stat.increase} · 1 SP</button>}</div>)}
            </div>
          </section>
          <section className="lord-details-section lord-skill-details">
            <div className="lord-skill-heading"><div><p className="eyebrow">Унікальна навичка · {lord.signatureSkill?.scalesWithLevel === false ? 'постійна' : `залежить від рівня ${skill.level}`}</p><h3>{lord.signatureSkill?.name ?? 'Унікальна навичка'}</h3></div><span>{lord.signatureSkill?.scalesWithLevel === false ? 'Постійно' : `Рівень ${skill.level}`}</span></div>
            <LordSkillContent lord={lord} skill={skill} />
            {onSpendAttributePoint && <small className="skill-spend-note">Скілпойнти покращують базові характеристики. Унікальна навичка зростає тільки з рівнем лорда.</small>}
          </section>
          <section className="lord-details-section lord-roster-section">
            <h3>{translateActive('lord.availableUnits')}</h3>
            <LordUnitAvailability lord={lord} />
          </section>
        </div>
      </div>
      {onChoose && <footer className="lord-dossier-footer">
        <button className="lord-dossier-back" onClick={onClose}>{translateActive('lord.closeProfile')}</button>
        <button className="menu-primary lord-dossier-choose" onClick={onChoose}>{translateActive('faction.chooseLord')}</button>
      </footer>}
    </article>
  </div>;
}

function UnitEvolutionTree({ rootUnit, lord, onClose, onBack, onOpenDetails }) {
  const battleLord = getBattleLordStats(lord);

  const renderNode = (node, requirement, path = []) => {
    const instance = createUnitInstance(node, battleLord);
    const mainAction = node.combat.actions.find((action) => action.effectKind === 'damage') ?? node.combat.actions[0];
    const mainActionValue = getActionValue(mainAction, battleLord);
    const nextRequirement = getEvolutionRequirements(node);
    const children = (node.combat.evolutions ?? [])
      .map((targetId) => getEmpireUnit(targetId))
      .filter((target) => target && !path.includes(target.id));

    return <li className="evolution-tree-node" key={node.id}>
      <article className="evolution-node-card">
        <header>
          <UnitPortrait unitId={node.id} className="evolution-node-portrait" />
          <div><small>{requirement ? `Розвиток за ${requirement.experience} EXP · ${requirement.gold} золота` : 'Поточна форма'}</small><b>{node.name}</b><span>{roleNames[node.role] ?? node.role} · T{node.tier}</span></div>
        </header>
        <div className="evolution-node-overview">
          <span>HP <b>{formatStat(instance.maxHp)}</b></span>
          <span>Швидкість <b>{node.combat.attackSpeed}</b></span>
          <span>Лідерство <b>{node.combat.leadershipCost}</b></span>
        </div>
        <p><b>{mainAction.name}</b>{mainActionValue !== null ? ` · ${effectNames[mainAction.effectKind] ?? 'Ефект'} ${formatStat(mainActionValue)}` : ''}</p>
        <details className="evolution-node-details">
          <summary>Переглянути деталі</summary>
          <div>
            <span><b>Уміння</b>{node.combat.actions.map((action) => `${action.name}${getActionValue(action, battleLord) !== null ? ` (${formatStat(getActionValue(action, battleLord))})` : ''}`).join(' · ')}</span>
            <span><b>Пасивні здібності</b>{node.combat.passives?.length ? node.combat.passives.map((passive) => passive.id).join(' · ') : 'Немає'}</span>
            <span><b>Розмір</b>{node.gridFootprint.rows}×{node.gridFootprint.columns}</span>
          </div>
        </details>
        <button className="evolution-open-details" onClick={() => onOpenDetails(node.id)}>Деталі</button>
      </article>
      {children.length > 0
        ? <ol className="evolution-tree-branch">{children.map((child) => renderNode(child, nextRequirement, [...path, node.id]))}</ol>
        : <p className="evolution-terminal">Максимальний рівень розвитку</p>}
    </li>;
  };

  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <article className="unit-evolution-modal modal-dialog" role="dialog" aria-modal="true" aria-label={`Дерево розвитку юніта ${rootUnit.name}`}>
    <header className="modal-heading evolution-modal-header">
      <div className="unit-details-title"><UnitPortrait unitId={rootUnit.id} className="unit-details-portrait" /><div><p className="eyebrow">Дерево розвитку</p><h3>{rootUnit.name}</h3><span>Оберіть форму, щоб переглянути її повну картку.</span></div></div>
      <div className="evolution-modal-actions"><button className="evolution-back" onClick={onBack}>← Деталі юніта</button><button className="details-close" onClick={onClose} aria-label="Закрити дерево розвитку">×</button></div>
    </header>
    <section className="unit-details-section unit-evolution-tree">
    <h4>Дерево розвитку</h4>
    <p className="evolution-tree-intro">Перегляньте усі доступні гілки. У картці показані характеристики для поточних параметрів лорда «{lord.name}».</p>
    <ol className="evolution-tree-root">{renderNode(rootUnit, null)}</ol>
    </section>
    </article>
  </div>;
}

function UnitDetails({ unit: initialUnit, lord, member: sourceMember, onClose }) {
  const [modalView, setModalView] = useState('details');
  const [viewedUnitId, setViewedUnitId] = useState(initialUnit.id);
  const unit = getEmpireUnit(viewedUnitId) ?? initialUnit;
  const member = sourceMember?.unitId === unit.id ? sourceMember : null;
  const battleLord = getBattleLordStats(lord);
  const instance = createUnitInstance(unit, battleLord);
  const hpBreakdown = getFormulaBreakdown(unit.combat.hpFormula, battleLord);
  const affectedStats = [...new Set([unit.combat.hpFormula?.lordStat, ...unit.combat.actions.map((action) => action.formula?.lordStat)].filter(Boolean))];
  const experienceCap = getUnitExperienceCap(unit);
  const recruitmentCost = getRecruitmentCost(unit);
  const recruitmentResource = usesNecromancyIngredients(unit) ? 'інгредієнтів' : 'золота';
  const currentHp = member ? member.hp ?? instance.maxHp : null;
  useEffect(() => {
    const closeOnEscape = (event) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);
  if (modalView === 'tree') return <UnitEvolutionTree rootUnit={unit} lord={lord} onClose={onClose} onBack={() => setModalView('details')} onOpenDetails={(unitId) => { setViewedUnitId(unitId); setModalView('details'); }} />;
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <article className="unit-details modal-dialog" role="dialog" aria-modal="true" aria-label={`Деталі юніта ${unit.name}`}>
    <div className="unit-details-heading">
      <div className="unit-details-title"><UnitPortrait unitId={unit.id} className="unit-details-portrait" /><div><p className="eyebrow">{'\u0414\u0435\u0442\u0430\u043b\u0456 \u044e\u043d\u0456\u0442\u0430'}</p><h3>{unit.name}</h3><span>{roleNames[unit.role] ?? unit.role} · рівень {unit.tier}</span></div></div>
      <button className="details-close" onClick={onClose} aria-label={'\u0417\u0430\u043a\u0440\u0438\u0442\u0438 \u0434\u0435\u0442\u0430\u043b\u0456 \u044e\u043d\u0456\u0442\u0430'}>×</button>
    </div>
    <dl className="unit-stats">
      <div><dt>{'\u0417\u0434\u043e\u0440\u043e\u0432\u2019\u044f'}</dt><dd>{formatStat(instance.maxHp)}</dd></div>
      <div><dt>{'\u0428\u0432\u0438\u0434\u043a\u0456\u0441\u0442\u044c \u0430\u0442\u0430\u043a\u0438'}</dt><dd>{unit.combat.attackSpeed}</dd></div>
      <div><dt>{'\u041b\u0456\u0434\u0435\u0440\u0441\u0442\u0432\u043e'}</dt><dd>{unit.combat.leadershipCost}</dd></div>
      {unit.tier === 1 && <div><dt>Найм</dt><dd>{recruitmentCost} {recruitmentResource}</dd></div>}
      <div><dt>{'\u0420\u043e\u043b\u044c'}</dt><dd>{roleNames[unit.role] ?? unit.role}</dd></div>
      <div><dt>{'\u0420\u043e\u0437\u043c\u0456\u0440'}</dt><dd>{unit.gridFootprint.rows}×{unit.gridFootprint.columns}</dd></div>
    </dl>
    {member && <section className="unit-details-section unit-instance-status" aria-label="Поточний стан юніта">
      <h4>Поточний стан</h4>
      <div>
        <span><small>Здоров’я</small><b>{formatStat(currentHp)} / {formatStat(instance.maxHp)}</b></span>
        <span><small>Досвід</small><b>{experienceCap ? `${formatStat(member.exp ?? 0)} / ${formatStat(experienceCap)}` : 'Максимальний тір'}</b></span>
        <span><small>Статус</small><b>{member.position ? 'На полі' : 'У резерві'}</b></span>
      </div>
    </section>}
    <section className="unit-details-section formula-section">
      <h4>Звідки беруться характеристики</h4>
      <p className="formula-intro">Значення нижче розраховано для лорда «{lord.name}». У бою використовуються його поточні бойові параметри.</p>
      <div className="formula-list">
        <div><b>Здоров’я: {formatStat(instance.maxHp)}</b><span>{hpBreakdown.calculation}</span><small>На цей показник впливає {hpBreakdown.statName} лорда.</small></div>
        <div><b>Швидкість атаки: {unit.combat.attackSpeed}</b><span>Базове значення юніта</span><small>Не залежить від параметрів лорда.</small></div>
        <div><b>Вартість лідерства: {unit.combat.leadershipCost}</b><span>Базове значення юніта</span><small>Не залежить від параметрів лорда.</small></div>
        {affectedStats.map((stat) => <div className="lord-contribution" key={stat}><b>{lordStatNames[stat] ?? stat}: {formatStat(battleLord[stat] ?? 0)}</b><span>Поточне значення лорда в бою</span></div>)}
      </div>
    </section>
    <section className="unit-details-section">
      <h4>{'\u0423\u043c\u0456\u043d\u043d\u044f'}</h4>
      <div className="unit-abilities">
        {unit.combat.actions.map((action) => {
          const breakdown = getFormulaBreakdown(action.formula, battleLord);
          const usesPerBattle = getActionUsesPerBattle(action, unit);
          return <div key={action.id}>
            <b>{action.name}</b>
            <span>{effectNames[action.effectKind] ?? action.effectKind} · {action.rangeType === 'melee' ? 'ближня' : 'дальня'} дія · {actionTargetDescription(action)}</span>
            {breakdown && <strong>{effectNames[action.effectKind] ?? 'Ефект'}: {formatStat(breakdown.result)}</strong>}
            {breakdown && <small className="formula">Розрахунок: {breakdown.calculation}</small>}
            <small>{action.manaCost ? `Вартість: ${action.manaCost} сили кристала` : 'Без витрат сили кристала'}{action.ingredientCost ? ` · ${action.ingredientCost} інгредієнт${action.ingredientCost > 1 ? 'и' : ''}` : ''}{action.ingredientAltCast ? ` · без тіла чи могили: ${action.ingredientAltCast.cost} інгредієнт` : ''}{action.maxActiveSummons ? ` · ліміт призовів: ${action.maxActiveSummons}` : ''}{usesPerBattle ? ` · застосувань за бій: ${usesPerBattle}` : ''}{action.cooldown ? ` · Відновлення: ${action.cooldown} ходи` : ''}</small>
          </div>;
        })}
      </div>
    </section>
    {(unit.combat.passives ?? []).length > 0 && <section className="unit-details-section">
      <h4>{'\u041f\u0430\u0441\u0438\u0432\u043d\u0456 \u0437\u0434\u0456\u0431\u043d\u043e\u0441\u0442\u0456'}</h4>
      <ul>{unit.combat.passives.map((passive) => <li key={passive.id}><b>{passive.id}</b>{passive.effect ? ` — ${passive.effect}` : ''}{passive.trigger ? ` (${passive.trigger})` : ''}</li>)}</ul>
    </section>}
    <button className="open-evolution-tree" onClick={() => setModalView('tree')}>Дерево розвитку</button>
    </article>
  </div>;
}

function TacticsModal({ member, unit, onClose, onChange }) {
  const skillPriorities = actionPriorityOrder(member, unit);
  const enemyTargetPriorities = targetPriorityOrder(member, 'enemy');
  const allyTargetPriorities = targetPriorityOrder(member, 'ally');
  const updateTactics = (patch) => onChange({ ...member.tactics, ...patch });
  const updateActionRule = (action, patch) => updateTactics({ actionRules: { ...(member.tactics?.actionRules ?? {}), [action.id]: { ...actionRuleFor(member, action), ...patch } } });
  const updateTargetPriorities = (side, priorities) => updateTactics({ targetPriority: { ...(member.tactics?.targetPriority ?? {}), [side]: priorities } });
  useEffect(() => {
    const closeOnEscape = (event) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <article className="tactics-modal modal-dialog" role="dialog" aria-modal="true" aria-label={`Тактика юніта ${unit.name}`}>
      <header className="modal-heading"><div className="unit-details-title"><UnitPortrait unitId={unit.id} className="unit-details-portrait" /><div><p className="eyebrow">Тактика юніта</p><h3>{unit.name}</h3><span>Умови перевіряються на початку кожного ходу.</span></div></div><button className="details-close" onClick={onClose} aria-label="Закрити налаштування тактики">×</button></header>
      <p className="tactics-modal-intro">Юніт виконує першу доступну навичку зі списку, для якої виконані її умови. Порядок навичок не залежить від порядку цілей.</p>
      <section className="tactics-group">
        <h4>1. Порядок навичок та умови</h4>
        <ol className="tactics-priority-list tactical-actions">
          {skillPriorities.map((actionId, index) => {
            const action = unit.combat.actions.find((candidate) => candidate.id === actionId);
            const rule = actionRuleFor(member, action);
            const conditionKind = actionConditionKind(action);
            return <li key={actionId}>
              <span className="priority-number">{index + 1}</span>
              <div className="tactical-action-copy"><b>{action.name}</b><small>{actionTacticSummary(action)}</small>
                <div className="tactical-rule-fields">
                  {conditionKind === 'allyHealth' && <><label>Стан союзників<select value={rule.allyHealth} onChange={(event) => updateActionRule(action, { allyHealth: event.target.value })}><option value="any">Не враховувати</option><option value="any_below">Є союзник з HP не вище</option><option value="all_above">Усі союзники мають HP не нижче</option></select></label>{rule.allyHealth !== 'any' && <label>Поріг HP<input type="number" min="1" max="100" value={rule.healthThreshold} onChange={(event) => updateActionRule(action, { healthThreshold: Math.max(1, Math.min(100, Number(event.target.value) || 1)) })} /><span>%</span></label>}</>}
                  {conditionKind === 'enemyHealth' && <><label>Стан ворогів<select value={rule.enemyHealth} onChange={(event) => updateActionRule(action, { enemyHealth: event.target.value })}><option value="any">Не враховувати</option><option value="any_below">Є ворог з HP не вище</option><option value="all_above">Усі доступні вороги мають HP не нижче</option></select></label>{rule.enemyHealth !== 'any' && <label>Поріг HP<input type="number" min="1" max="100" value={rule.enemyHealthThreshold} onChange={(event) => updateActionRule(action, { enemyHealthThreshold: Math.max(1, Math.min(100, Number(event.target.value) || 1)) })} /><span>%</span></label>}</>}
                  {conditionKind === 'effect' && <label>Ефект навички на цілі<select value={rule.effectState} onChange={(event) => updateActionRule(action, { effectState: event.target.value })}><option value="missing">Накладати, якщо ефекту ще немає</option><option value="any">Не враховувати</option></select></label>}
                  <label>Заряд кристалу<select value={rule.crystal} onChange={(event) => updateActionRule(action, { crystal: event.target.value })}><option value="enough">Достатньо для навички</option><option value="at_least">Не нижче</option><option value="at_most">Не вище</option></select></label>
                  {rule.crystal !== 'enough' && <label>Поріг заряду<input type="number" min="0" value={rule.crystalValue} onChange={(event) => updateActionRule(action, { crystalValue: Math.max(0, Number(event.target.value) || 0) })} /></label>}
                  {(action.ingredientCost || action.ingredientAltCast) && <><label>{action.ingredientAltCast ? 'Інгредієнти без могили' : 'Інгредієнти'}<select value={rule.ingredient} onChange={(event) => updateActionRule(action, { ingredient: event.target.value })}><option value="auto">Автоматично</option><option value="disabled">Не витрачати</option></select></label><label>Резерв<input type="number" min="0" value={rule.ingredientReserve} onChange={(event) => updateActionRule(action, { ingredientReserve: Math.max(0, Number(event.target.value) || 0) })} /></label>{action.effectKind === 'heal' && rule.ingredient === 'auto' && <label>HP для авто<input type="number" min="1" max="100" value={rule.ingredientHealthThreshold} onChange={(event) => updateActionRule(action, { ingredientHealthThreshold: Math.max(1, Math.min(100, Number(event.target.value) || 1)) })} /><span>%</span></label>}</>}
                </div>
              </div>
              <div className="priority-move"><button aria-label={`Підняти ${action.name}`} disabled={index === 0} onClick={() => updateTactics({ actionPriority: movePriorityItem(skillPriorities, actionId, -1) })}>↑</button><button aria-label={`Опустити ${action.name}`} disabled={index === skillPriorities.length - 1} onClick={() => updateTactics({ actionPriority: movePriorityItem(skillPriorities, actionId, 1) })}>↓</button></div>
            </li>;
          })}
        </ol>
      </section>
      {canConfigureTargetsFor(unit, 'enemy') && <section className="tactics-group"><h4>2. Пріоритет цілей: вороги</h4><p>Без змін діє власне правило навички; переміщення створює спільний пріоритет для її ворожих цілей.</p><ol className="tactics-priority-list compact">{enemyTargetPriorities.map((priority, index) => <li key={priority}><span className="priority-number">{index + 1}</span><b>{targetPriorityOptions[priority]}</b><div className="priority-move"><button aria-label={`Підняти ${targetPriorityOptions[priority]}`} disabled={index === 0} onClick={() => updateTargetPriorities('enemy', movePriorityItem(enemyTargetPriorities, priority, -1))}>↑</button><button aria-label={`Опустити ${targetPriorityOptions[priority]}`} disabled={index === enemyTargetPriorities.length - 1} onClick={() => updateTargetPriorities('enemy', movePriorityItem(enemyTargetPriorities, priority, 1))}>↓</button></div></li>)}</ol></section>}
      {canConfigureTargetsFor(unit, 'ally') && <section className="tactics-group"><h4>3. Пріоритет цілей: союзники</h4><p>Без змін діє власне правило навички; переміщення створює спільний пріоритет для її союзних цілей.</p><ol className="tactics-priority-list compact">{allyTargetPriorities.map((priority, index) => <li key={priority}><span className="priority-number">{index + 1}</span><b>{targetPriorityOptions[priority]}</b><div className="priority-move"><button aria-label={`Підняти ${targetPriorityOptions[priority]}`} disabled={index === 0} onClick={() => updateTargetPriorities('ally', movePriorityItem(allyTargetPriorities, priority, -1))}>↑</button><button aria-label={`Опустити ${targetPriorityOptions[priority]}`} disabled={index === allyTargetPriorities.length - 1} onClick={() => updateTargetPriorities('ally', movePriorityItem(allyTargetPriorities, priority, 1))}>↓</button></div></li>)}</ol></section>}
      <footer className="tactics-modal-footer"><button className="tactics-reset" onClick={() => onChange(createDefaultTactics(unit))}>Відновити ефективні налаштування</button><button className="recruit-buy-button" onClick={onClose}>Готово</button></footer>
    </article>
  </div>;
}

function describeBattleEvent(event) {
  if (event.type === 'death') return `${event.unitId} вибуває з бою`;
  if (event.type === 'control_skip') return `${event.unitId} пропускає хід через контроль`;
  if (event.type === 'summon') return `${event.attackerId} викликає ${event.summon?.name ?? 'істоту'}${event.usedIngredientAltCast ? ' за інгредієнт' : ''} (${event.actionId})`;
  if (event.type === 'faith') return `Віра змінюється до ${Math.round(event.value)}`;
  if (event.type === 'lordResourceRestore') return `${event.attackerId} відновлює ${Math.round(event.amount)} кристала (${event.actionId})`;
  if (event.type === 'reflect') return `${event.attackerId} відбиває ${Math.round(event.amount)} шкоди в ${event.targetId}`;
  if (event.type === 'counter') return `${event.attackerId} контратакує ${event.targetId} на ${Math.round(event.amount)} шкоди`;
  if (event.type === 'heal') return `${event.attackerId} → ${event.targetId}: +${Math.round(event.amount ?? 0)} HP (${event.actionId})`;
  const prefix = event.type === 'attack' ? 'базова атака' : event.actionId;
  return `${event.attackerId} → ${event.targetId}: ${Math.round(event.amount ?? event.damage ?? 0)} шкоди${event.isCritical ? ' · критичний удар' : ''} (${prefix})`;
}

function BattleUnitCard({ unit, activeId, targetId }) {
  const hpPercent = unit.maxHp ? Math.max(0, Math.min(100, unit.hp / unit.maxHp * 100)) : 0;
  const manaPercent = unit.manaMax ? Math.max(0, Math.min(100, unit.mana / unit.manaMax * 100)) : 0;
  const cooldowns = Object.entries(unit.cooldowns ?? {}).filter(([, turns]) => turns > 0);
  return <article className={`battle-unit ${unit.hp <= 0 ? 'fallen' : ''} ${unit.id === activeId ? 'acting' : ''} ${unit.id === targetId ? 'targeted' : ''}`}>
    <strong>{unit.name ?? unit.id}</strong>
    <div className="stat-line"><span>HP {Math.round(unit.hp)}/{Math.round(unit.maxHp)}</span><i className="hp-bar"><b style={{ width: `${hpPercent}%` }} /></i></div>
    <div className="stat-line"><span>Mana {Math.round(unit.mana ?? 0)}/{Math.round(unit.manaMax ?? 0)}</span><i className="mana-bar"><b style={{ width: `${manaPercent}%` }} /></i></div>
    <div className="battle-tags">
      {unit.sourceInstanceId && <span>призвав: {unit.sourceInstanceId}</span>}
      {cooldowns.map(([id, turns]) => <span key={id}>CD {id}: {turns}</span>)}
      {(unit.effects ?? []).map((effect, index) => <span className={effect.kind} key={`${effect.id}-${index}`}>{effect.id}{effect.duration !== null ? ` (${effect.duration})` : ''}</span>)}
      {!cooldowns.length && !(unit.effects ?? []).length && <span>без ефектів</span>}
    </div>
  </article>;
}

function BattleFormation({ title, side, formation, units, corpseMarkers = [], activeId, targetId, event, playback }) {
  const rows = formation?.rows ?? 3;
  const columns = formation?.columns ?? 5;
  const unitAt = (row, column) => units.find((unit) => unit.position?.row === row && unit.position?.column === column);
  return <section className={`formation ${side}`}><header className="formation-heading"><h4>{title}</h4><span>{units.filter((unit) => unit.hp > 0).length}/{units.length}</span></header><div className="formation-lanes"><b>{side === 'enemy' ? 'ФРОНТ ↓' : 'ФРОНТ ↑'}</b><span>{side === 'enemy' ? 'Тил ↑' : 'Тил ↓'}</span></div><div className="formation-grid" style={{ '--formation-rows': rows, '--formation-columns': columns }}>
    {Array.from({ length: rows }, (_, row) => Array.from({ length: columns }, (_, column) => {
      const logicalRow = side === 'enemy' ? rows - 1 - row : row;
      const unit = unitAt(logicalRow, column);
      const corpseMarker = corpseMarkers.find((marker) => marker.position.row === logicalRow && marker.position.column === column);
      const hpPercent = unit?.maxHp ? Math.max(0, Math.min(100, unit.hp / unit.maxHp * 100)) : 0;
      const isActor = unit?.id === activeId;
      const isTarget = unit?.id === targetId;
      const info = battleEventInfo(event);
      const timing = unit ? nextActionTiming(playback, unit.id) : null;
      return <div className={`formation-cell ${logicalRow === 0 ? 'frontline-cell' : ''} ${unit ? 'occupied' : ''} ${isActor ? 'acting' : ''} ${isTarget ? 'targeted' : ''}`} key={`${row}-${column}`} style={{ '--battle-row': column + 1, '--battle-column': row + 1 }}>
        {unit && <><UnitPortrait unitId={unit.unitId} className="battle-portrait" />
          <div className="unit-effect-icons" aria-label="Активні ефекти">{(unit.effects ?? []).map((effect, index) => <span className={effect.kind} key={`${effect.id}-${index}`} title={`${effect.id}${effect.duration !== null ? ` · ${effect.duration} ход.` : ''}`}>{effectIcon(effect)}<small>{effect.duration !== null ? effect.duration : ''}</small></span>)}</div>
          {isActor && <span className={`battle-cell-badge ${info.kind} ${info.damageType ? `damage-${info.damageType}` : ''}`}>{info.icon} {info.label}</span>}
          {isTarget && info.amount !== null && <span className={`battle-float-number ${info.kind} ${info.damageType ? `damage-${info.damageType}` : ''}`}>{info.kind === 'heal' ? '+' : '−'}{Math.round(info.amount)}</span>}
          <b>{unit.name}</b><i><span style={{ width: `${hpPercent}%` }} /></i><small>{Math.round(unit.hp)}/{Math.round(unit.maxHp)}</small>
          <div className={`initiative-meter ${timing.remaining === 0 ? 'ready' : ''}`} title={`Наступна дія: ${timing.label}`}><span style={{ width: `${timing.progress}%` }} /><small>{timing.label}</small></div>
        </>}
        {!unit && corpseMarker && <span className="corpse-marker" title="Мітка трупа">☠</span>}
      </div>;
    }))}
  </div></section>;
}

function BattleActionBanner({ event, units }) {
  const info = battleEventInfo(event);
  const actor = units.get(event?.attackerId);
  const target = units.get(event?.targetId ?? event?.unitId);
  return <div className={`battle-action-banner ${info.kind} ${info.damageType ? `damage-${info.damageType}` : ''}`}>
    <div className="battle-action-unit">{actor ? <UnitPortrait unitId={actor.unitId} /> : <span className="battle-action-icon">{info.icon}</span>}<b>{actor?.name ?? 'Поле бою'}</b></div>
    <div className="battle-action-center"><span>{info.icon}</span><b>{info.label}</b>{info.amount !== null && <strong>{info.kind === 'heal' ? '+' : '−'}{Math.round(info.amount)}</strong>}</div>
    <div className="battle-action-unit target">{target ? <UnitPortrait unitId={target.unitId} /> : <span className="battle-action-icon">✦</span>}<b>{target?.name ?? (event?.type === 'faith' ? 'Імперська Віра' : '—')}</b></div>
  </div>;
}

function getPlaybackState(playback) {
  const units = [
    ...playback.initialAllies.map((unit) => ({ ...unit, battleSide: 'ally', effects: (unit.effects ?? []).map((effect) => ({ ...effect })) })),
    ...playback.initialEnemies.map((unit) => ({ ...unit, battleSide: 'enemy', effects: (unit.effects ?? []).map((effect) => ({ ...effect })) }))
  ];
  const byId = new Map(units.map((unit) => [unit.id, unit]));
  let faith = 50;
  const corpseMarkers = [];
  for (const event of playback.battle.events.slice(0, playback.index)) {
    if (event.type === 'summon' && event.summon) byId.set(event.summonId, { ...event.summon, battleSide: event.side, effects: [] });
    if (event.targetId && typeof event.hpAfter === 'number') {
      const target = byId.get(event.targetId);
      if (target) target.hp = event.hpAfter;
    }
    if (event.targetId && event.effectsAfter) {
      const target = byId.get(event.targetId);
      if (target) target.effects = event.effectsAfter.map((effect) => ({ ...effect }));
    }
    if (event.attackerId && event.attackerEffectsAfter) {
      const attacker = byId.get(event.attackerId);
      if (attacker) attacker.effects = event.attackerEffectsAfter.map((effect) => ({ ...effect }));
    }
    if (event.type === 'control_skip' && event.effectsAfter) {
      const unit = byId.get(event.unitId);
      if (unit) unit.effects = event.effectsAfter.map((effect) => ({ ...effect }));
    }
    if (event.targetId && event.positionAfter) {
      const target = byId.get(event.targetId);
      if (target) target.position = { ...event.positionAfter };
    }
    if (event.type === 'death') {
      const target = byId.get(event.unitId);
      if (target) target.hp = 0;
    }
    if (event.corpseMarker) corpseMarkers.push(event.corpseMarker);
    if (event.type === 'faith') faith = event.value;
  }
  return { units: byId, faith, corpseMarkers };
}

function gridFromRun(run) {
  const formation = getTacticsFormation(getCoreRunLord(run).tactics);
  // Rebuild placements through moveUnit so saved formations that no longer
  // fit the current tactics limit cannot be used outside the visible board.
  return run.army.reduce((grid, member) => {
    const unit = getEmpireUnit(member.unitId);
    if (member.hp === 0 || !member.position || !unit) return grid;
    return moveUnit(grid, { ...unit, id: member.instanceId, unitId: member.unitId }, member.position);
  }, createGrid(formation));
}

function deploymentPositionLabel(position) {
  if (!position) return 'Резерв';
  return `${position.row === 0 ? 'Фронт' : 'Тил'} ${position.column + 1}`;
}

function App() {
  const [campaignStore] = useState(() => createCampaignStore({
    getItem: (key) => storage().getItem(key),
    setItem: (key, value) => storage().setItem(key, value)
  }));
  const [run, publishRun] = useState(() => campaignStore.campaign.run);
  const [saveIssue, setSaveIssue] = useState(() => campaignStore.issue);
  const [saveNotice, setSaveNotice] = useState(() => campaignStore.notice);
  const publishCampaign = useCallback(() => {
    publishRun(campaignStore.campaign.run);
    setSaveIssue(campaignStore.issue);
    if (classic) setSaveNotice(campaignStore.notice);
  }, [campaignStore]);
  const setRun = useCallback((updater) => {
    const success = campaignStore.update(updater);
    publishCampaign();
    return success;
  }, [campaignStore, publishCampaign]);
  const [locale, setLocale] = useState(() => rehearsal ? storage().getItem(localeStorageKey) || 'uk' : getStoredLocale());
  setActiveLocale(locale);
  const [grid, setGrid] = useState(() => gridFromRun(run));
  const [selectedMemberId, setSelectedMemberId] = useState(null);
  const [lastBattle, setLastBattle] = useState(() => campaignStore.campaign.receipt?.replay.report ?? null);
  const [screen, setScreen] = useState('menu');
  const [showSettings, setShowSettings] = useState(false);
  const [selectedLordId, setSelectedLordId] = useState('empire_lord_henrik');
  const [selectedFactionId, setSelectedFactionId] = useState('empire');
  const [factionPage, setFactionPage] = useState(0);
  const [lordPage, setLordPage] = useState(0);
  const [hubView, setHubView] = useState(() => campaignStore.campaign.receipt && !campaignStore.campaign.receipt.acknowledged ? 'results' : 'hub');
  const [selectedRecruitUnitId, setSelectedRecruitUnitId] = useState('');
  const [selectedRecruitCatalogId, setSelectedRecruitCatalogId] = useState('');
  const [recruitmentPage, setRecruitmentPage] = useState(0);
  const [selectedUnitDetailsMemberId, setSelectedUnitDetailsMemberId] = useState(null);
  const [selectedTacticsMemberId, setSelectedTacticsMemberId] = useState(null);
  const [battlePlayback, setBattlePlayback] = useState(null);
  const [lastReplay, setLastReplay] = useState(() => campaignStore.campaign.receipt?.replay ?? null);
  const [showLordDetails, setShowLordDetails] = useState(false);
  const [deploymentNotice, setDeploymentNotice] = useState('');
  const paths = createPaths(run.difficulty, run.seed);
  const routeScouts = classic && hubView === 'paths' ? getRouteScouts(run) : null;
  const lord = getRunLord(run);
  const selectedUnitDetailsMember = run.army.find((member) => member.instanceId === selectedUnitDetailsMemberId) ?? null;
  const recruitableUnits = getRecruitableUnits(run);
  const unitUnlockProgress = getUnitUnlockProgress(run);
  const battleReadyMembers = run.army.filter((member) => member.hp !== 0);
  const deployedMembers = battleReadyMembers.filter((member) => member.position);
  const reserveMembers = battleReadyMembers.filter((member) => !member.position);
  const hasBattleReadyUnit = battleReadyMembers.length > 0;
  const leadershipLimit = run.economicLimit + (lord.attributes?.leadership ?? 0);
  const deployedLeadershipUsed = deployedMembers.reduce((total, member) => total + getEmpireUnit(member.unitId).combat.leadershipCost, 0);
  const ownedLeadershipUsed = run.army.reduce((total, member) => total + getEmpireUnit(member.unitId).combat.leadershipCost, 0);
  const hasDeployedArmy = deployedMembers.length > 0 && deployedLeadershipUsed <= leadershipLimit;
  const playbackEvent = battlePlayback?.battle.events[Math.max(0, battlePlayback.index - 1)] ?? null;
  const playbackState = classic && battlePlayback ? getPlaybackState(battlePlayback) : null;
  const selectedTacticsMember = run.army.find((member) => member.instanceId === selectedTacticsMemberId) ?? null;
  const selectedDeploymentMember = battleReadyMembers.find((member) => member.instanceId === selectedMemberId) ?? null;
  const selectedDeploymentUnit = selectedDeploymentMember ? getEmpireUnit(selectedDeploymentMember.unitId) : null;
  const selectedDeploymentInstance = selectedDeploymentUnit ? createUnitInstance(selectedDeploymentUnit, getBattleLordStats(lord)) : null;
  const t = (key, values) => translate(locale, key, values);
  const recruitmentCopy = locale === 'uk'
    ? {
      eyebrow: 'Військова канцелярія', title: 'Збір війська', available: 'Доступно до найму',
      availableHint: 'Оберіть бійця, перегляньте його роль і затвердьте контракт.',
      doctrine: 'Доктрина лорда', army: 'Ваш загін', reserve: 'У резерві',
      deployed: 'На полі', leadership: 'Лідерство', unlock: 'Наступне відкриття',
      unlockComplete: 'Усі базові бійці відкриті', progress: 'перем. до нового бійця',
      roster: 'Керування загоном', rosterHint: 'Переглядайте стан, лікуйте, розвивайте та налаштовуйте бійців перед виходом.',
      garrison: 'Гарнізон', recruitmentPool: 'Пул рекрутів', selectedRecruit: 'Обраний боєць', details: 'Деталі', recruit: 'Найняти',
      emptySlot: 'Вільне місце', rosterLimit: 'Місця загону', previous: 'Попередні бійці', next: 'Наступні бійці'
    }
    : {
      eyebrow: 'War office', title: 'Recruitment hall', available: 'Available recruits',
      availableHint: 'Choose a soldier, review their role, and approve the contract.',
      doctrine: 'Lord doctrine', army: 'Your company', reserve: 'In reserve',
      deployed: 'Deployed', leadership: 'Leadership', unlock: 'Next unlock',
      unlockComplete: 'All base soldiers unlocked', progress: 'wins until a new soldier',
      roster: 'Company management', rosterHint: 'Review condition, heal, evolve, and configure every soldier before marching.',
      garrison: 'Garrison', recruitmentPool: 'Recruitment pool', selectedRecruit: 'Selected recruit', details: 'Details', recruit: 'Recruit',
      emptySlot: 'Open slot', rosterLimit: 'Company slots', previous: 'Previous recruits', next: 'Next recruits'
    };
  const opponentCopy = locale === 'uk'
    ? {
      label: 'Вибір противника', eyebrow: 'Бойова розвідка', title: '3. Оберіть противника', hint: 'Розстановка вже збережена. Оберіть маршрут, щоб переглянути сили ворога та почати бій.',
      back: '← До розстановки', company: 'Ваш загін', fighter: 'боєць', fighters: 'бійці', leadership: 'Лідерство', deployedHint: 'лише воїни «На полі» підуть у бій', difficulty: 'Складність', rewardHint: 'нагороду показано до початку бою',
      threat: 'Загроза', commander: 'Командир', level: 'рівень', power: 'Сила', health: 'здоров’я', start: 'Розпочати бій →', reward: 'Нагорода:'
    }
    : {
      label: 'Opponent selection', eyebrow: 'Battle intelligence', title: '3. Choose an opponent', hint: 'Your formation is saved. Choose a route to inspect the enemy force and begin the battle.',
      back: '← Back to deployment', company: 'Your company', fighter: 'fighter', fighters: 'fighters', leadership: 'Leadership', deployedHint: 'only deployed soldiers will enter the battle', difficulty: 'Difficulty', rewardHint: 'the reward is shown before the battle starts',
      threat: 'Threat', commander: 'Commander', level: 'level', power: 'Power', health: 'health', start: 'Begin battle →', reward: 'Reward:'
    };
  const recruitmentPageSize = 5;
  const recruitmentPageCount = Math.max(1, Math.ceil(recruitableUnits.length / recruitmentPageSize));
  const activeRecruitmentPage = Math.min(recruitmentPage, recruitmentPageCount - 1);
  const visibleRecruitableUnits = recruitableUnits.slice(activeRecruitmentPage * recruitmentPageSize, (activeRecruitmentPage + 1) * recruitmentPageSize);
  const selectedRecruitUnit = recruitableUnits.find((unit) => unit.id === selectedRecruitCatalogId) ?? recruitableUnits[0] ?? null;
  const selectedRecruitInstance = selectedRecruitUnit ? createUnitInstance(selectedRecruitUnit, getBattleLordStats(lord)) : null;
  const selectedRecruitMainAction = selectedRecruitUnit?.combat.actions.find((action) => action.effectKind === 'damage') ?? selectedRecruitUnit?.combat.actions[0] ?? null;
  const selectedRecruitActionValue = selectedRecruitMainAction ? getActionValue(selectedRecruitMainAction, getBattleLordStats(lord)) : null;
  const selectedRecruitUsesIngredients = usesNecromancyIngredients(selectedRecruitUnit);
  const selectedRecruitCost = selectedRecruitUnit ? getRecruitmentCost(selectedRecruitUnit) : 0;
  const canRecruitSelectedUnit = selectedRecruitUnit && (selectedRecruitUsesIngredients ? run.necromancyIngredients >= selectedRecruitCost : run.gold >= selectedRecruitCost);

  useEffect(() => {
    campaignStore.retry();
    setSaveIssue(campaignStore.issue);
  }, [campaignStore]);

  useEffect(() => {
    try { storage().setItem(localeStorageKey, locale); } catch { /* Locale still works for this session. */ }
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => !classic || hubView === 'domain' ? undefined : observeLocalizedContent(document.getElementById('root'), locale), [locale, screen, hubView]);

  useEffect(() => {
    const nextGrid = gridFromRun(run);
    const placedIds = new Set(nextGrid.placements.map((placement) => placement.unit.id));
    const hasInvalidDeployment = run.army.some((member) => member.hp !== 0 && member.position && !placedIds.has(member.instanceId));
    if (hasInvalidDeployment) {
      setRun((current) => ({
        ...current,
        army: current.army.map((member) => member.hp !== 0 && member.position && !placedIds.has(member.instanceId)
          ? { ...member, position: null }
          : member)
      }));
      return;
    }
    setGrid(nextGrid);
    setSelectedMemberId((current) => run.army.some((member) => member.hp !== 0 && member.instanceId === current) ? current : null);
  }, [run, setRun]);

  const placedAt = (row, column) => grid.placements.find((placement) => (
    row >= placement.position.row
    && row < placement.position.row + placement.unit.gridFootprint.rows
    && column >= placement.position.column
    && column < placement.position.column + placement.unit.gridFootprint.columns
  ));

  const selectCell = (row, column, instanceId = selectedMemberId) => {
    const member = battleReadyMembers.find((item) => item.instanceId === instanceId);
    if (!member) return;
    const unit = { ...getEmpireUnit(member.unitId), id: member.instanceId, unitId: member.unitId };
    const leadershipRequired = member.position ? deployedLeadershipUsed : deployedLeadershipUsed + unit.combat.leadershipCost;
    if (leadershipRequired > leadershipLimit) {
      setDeploymentNotice(locale === 'uk' ? `Бракує лідерства (${leadershipRequired - leadershipLimit}). Переведіть когось у резерв або підвищте лідерство.`
        : `${unit.name} needs ${leadershipRequired - leadershipLimit} more leadership. Withdraw a soldier or raise leadership.`);
      return;
    }
    const nextGrid = moveUnit(grid, unit, { row, column });
    const placement = nextGrid.placements.find((item) => item.unit.id === unit.id);
    if (!placement || placement.position.row !== row || placement.position.column !== column) {
      setDeploymentNotice(locale === 'uk' ? 'Ця позиція зайнята або не підходить для розміру юніта.' : 'This position is occupied or too small for this unit.');
      return;
    }
    setDeploymentNotice('');
    setGrid(nextGrid);
    setRun((current) => updateArmyMember(current, member.instanceId, { position: { row, column } }));
  };

  const removeFromBattlefield = (instanceId) => {
    setDeploymentNotice('');
    setRun((current) => updateArmyMember(current, instanceId, { position: null }));
    if (selectedMemberId === instanceId) setSelectedMemberId(null);
  };

  const resolveRunBattle = (battleRun = run) => {
    const encounter = resolveEncounter(battleRun, !classic);
    if (!encounter) return;
    const { replay, result } = encounter;
    const { report } = replay;
    if (!campaignStore.battle(battleRun, replay, result)) {
      publishCampaign();
      return;
    }
    publishCampaign();
    setLastBattle(report);
    setLastReplay(replay);
    setBattlePlayback({ ...replay, index: 0, speed: 1, isPaused: false, isReplay: false });
  };

  const startBattle = (path) => {
    const battleRun = choosePath(run, path);
    if (battleRun === run) return;
    if (battlePlayback || saveIssue || campaignStore.blocked) return;
    resolveRunBattle(battleRun);
  };

  useEffect(() => {
    if (!battlePlayback || !classic) return undefined;
    if (battlePlayback.index >= battlePlayback.battle.events.length) {
      if (!battlePlayback.isReplay) setHubView('results');
      setBattlePlayback(null);
      return undefined;
    }
    if (battlePlayback.isPaused) return undefined;
    const timer = window.setTimeout(() => setBattlePlayback((current) => current && !current.isPaused ? { ...current, index: current.index + 1 } : current), Math.round(520 / battlePlayback.speed));
    return () => window.clearTimeout(timer);
  }, [battlePlayback]);

  const replayLastBattle = (eventIndex) => {
    if (!lastReplay) return;
    setBattlePlayback({ ...lastReplay, index: 0, speed: 1, isPaused: false, isReplay: true,
      startAtEvent: Number.isInteger(eventIndex) ? eventIndex : undefined });
  };

  const startNewRun = () => {
    const newRun = createRun({ lordId: selectedLordId });
    if (!campaignStore.startNew(newRun)) {
      publishCampaign();
      return;
    }
    publishCampaign();
    setBattlePlayback(null);
    setGrid(gridFromRun(newRun));
    setLastBattle(null);
    setLastReplay(null);
    setSelectedMemberId(null);
    setSelectedTacticsMemberId(null);
    setSelectedUnitDetailsMemberId(null);
    setSelectedRecruitUnitId('');
    setDeploymentNotice('');
    setSelectedRecruitCatalogId('');
    setRecruitmentPage(0);
    setShowLordDetails(false);
    setHubView('hub');
    setScreen('game');
  };

  const storageStatus = <>
    {saveIssue && <aside className="campaign-save-status campaign-save-error" role="alert">
      <b>{locale === 'uk' ? 'Збереження потребує уваги' : 'Saving needs attention'}</b>
      {campaignStore.outdated ? <>
        <p>{locale === 'uk' ? saveIssue : 'This campaign has changed in another tab. Reload to continue from the latest save.'}</p>
        <button onClick={() => window.location.reload()}>{locale === 'uk' ? 'Оновити сторінку' : 'Reload page'}</button>
      </> : <>
        <p>{locale === 'uk' ? saveIssue : `Your campaign has not been saved. Existing save data is preserved. Resolve the storage error and retry, or start a new campaign with a backup. ${saveIssue.match(/QuotaExceededError|SecurityError/)?.[0] ?? ''}`}</p>
        {!campaignStore.blocked && <button onClick={() => { campaignStore.retry(); publishCampaign(); }}>{locale === 'uk' ? 'Повторити збереження' : 'Retry saving'}</button>}
        <button onClick={() => setScreen('faction')}>{locale === 'uk' ? 'Новий похід із резервною копією' : 'New campaign with backup'}</button>
      </>}
    </aside>}
    {!saveIssue && saveNotice && <aside className="campaign-save-status" role="status">{locale === 'uk' ? saveNotice : 'Campaign save restored. Previous save data is preserved; each battle result is applied once.'}</aside>}
  </>;


  if (!classic || (screen === 'game' && hubView === 'domain')) {
    const hasRun = Boolean(campaignStore.campaign.started || campaignStore.campaign.battleNumber || run.army.length || run.lordId !== 'empire_lord_henrik' || run.nextUnitNumber > 1);
    const inspect = (member, unit) => member ? setSelectedUnitDetailsMemberId(member.instanceId) : setSelectedRecruitUnitId(unit.id);
    const dialog = showLordDetails
      ? screen === 'faction'
        ? <Profile uk={locale === 'uk'} lord={getEmpireLord(selectedLordId)} onClose={() => setShowLordDetails(false)} onChoose={startNewRun} />
        : <Profile uk={locale === 'uk'} lord={lord} run={run} onClose={() => setShowLordDetails(false)} spend={run.phase === 'hub' && !battlePlayback ? attribute => setRun(current => spendLordAttributePoint(current, attribute)) : undefined} />
      : selectedUnitDetailsMember
        ? <Codex initialUnit={soldierDefinition(selectedUnitDetailsMember, run.army)} uk={locale === 'uk'} lord={lord} member={selectedUnitDetailsMember} onClose={() => setSelectedUnitDetailsMemberId(null)} />
        : selectedRecruitUnitId
          ? <Codex initialUnit={getEmpireUnit(selectedRecruitUnitId)} uk={locale === 'uk'} lord={lord} onClose={() => setSelectedRecruitUnitId('')} />
          : selectedTacticsMember && <Orders uk={locale === 'uk'} member={selectedTacticsMember} unit={soldierDefinition(selectedTacticsMember, run.army)} onClose={() => setSelectedTacticsMemberId(null)} onChange={(tactics) => setRun(current => updateArmyMember(current, selectedTacticsMember.instanceId, { tactics }))} />;
    return <Realm
      screen={screen} navigate={setScreen} view={hubView} setView={setHubView} run={run} setRun={setRun} hasRun={hasRun}
      locale={locale} language={<LanguageSwitcher locale={locale} onChange={setLocale}/>} lord={lord}
      selectedLordId={selectedLordId} setSelectedLordId={setSelectedLordId} startNewRun={startNewRun}
      dialog={dialog} details={() => setShowLordDetails(true)} inspect={inspect} tactics={setSelectedTacticsMemberId}
      status={storageStatus} issue={saveIssue} saveNotice={saveNotice} dismissNotice={() => setSaveNotice('')}
      catalog={recruitableUnits} unlocks={unitUnlockProgress} nameOf={deploymentMemberName}
      leadership={deployedLeadershipUsed} limit={leadershipLimit} ready={battleReadyMembers} deployed={deployedMembers}
      grid={grid} placedAt={placedAt} place={selectCell} withdraw={removeFromBattlefield}
      selected={selectedDeploymentMember} select={id => { setDeploymentNotice(''); setSelectedMemberId(id); }} notice={deploymentNotice}
      paths={paths} enemyFor={path => generateEnemyArmy({pathId:path.id,difficulty:run.difficulty,seed:formationSeed(run,path)})}
      canBattle={hasDeployedArmy && !saveIssue} startBattle={startBattle}
      playback={battlePlayback} lastBattle={lastBattle} replay={replayLastBattle}
      endPlayback={() => { setHubView('results'); setBattlePlayback(null); }}
      proceed={target => {
        if (campaignStore.acknowledgeResult()) { setLastBattle(null); setHubView(target === 'domain' ? 'domain' : 'hub'); }
        publishCampaign();
      }}
      reset={() => {
        if (campaignStore.startNew(createRun(), false)) { setLastBattle(null); setLastReplay(null); setHubView('hub'); setSelectedMemberId(null); setDeploymentNotice(''); }
        publishCampaign();
      }}
    />;
  }

  if (screen === 'menu') return <main className="start-menu">
    <LanguageSwitcher locale={locale} onChange={setLocale} />
    {storageStatus}
    <p className="eyebrow">{t('menu.eyebrow')}</p>
    <h1>{t('menu.title')}</h1>
    <p className="lead">{t('menu.lead')}</p>
    <section className="menu-panel">
      <button className="menu-primary" onClick={() => setScreen('faction')}>{t('menu.newGame')}</button>
      <button className="menu-button" onClick={() => setScreen('game')}>{t('menu.continueRun')}</button>
      <button className="menu-button" onClick={() => setShowSettings((value) => !value)}>{t('menu.settings')}</button>
      {showSettings && <div className="settings-panel">
        <p>{t('menu.currentSeed', { seed: run.seed })}</p>
      </div>}
    </section>
  </main>;

  if (screen === 'faction') {
    const faction = factions.find((item) => item.id === selectedFactionId) ?? factions[0];
    const selectorCopy = locale === 'uk'
      ? { factions: 'Фракції', lords: 'Лорди фракції', roster: 'Початковий загін', ability: 'Визначальна навичка', locked: 'Ще не відкрито', page: 'Сторінка' }
      : { factions: 'Factions', lords: 'Faction lords', roster: 'Starting roster', ability: 'Signature ability', locked: 'Not unlocked yet', page: 'Page' };
    const factionCopy = {
      feature: t(`faction.${faction.id}.feature`),
      description: t(`faction.${faction.id}.description`),
      mechanic: t(`faction.${faction.id}.mechanic`)
    };
    const availableLords = allLords.filter((candidate) => candidate.primaryFaction === faction.id).map(localizeLord);
    const selectedLord = getEmpireLord(selectedLordId);
    const factionPageSize = 6;
    const lordPageSize = 6;
    const factionPageCount = Math.max(1, Math.ceil(factions.length / factionPageSize));
    const lordPageCount = Math.max(1, Math.ceil(availableLords.length / lordPageSize));
    const visibleFactions = factions.slice(factionPage * factionPageSize, (factionPage + 1) * factionPageSize);
    const visibleLords = availableLords.slice(lordPage * lordPageSize, (lordPage + 1) * lordPageSize);
    const selectFaction = (factionId) => {
      setSelectedFactionId(factionId);
      setSelectedLordId(allLords.find((candidate) => candidate.primaryFaction === factionId)?.id ?? 'empire_lord_henrik');
      setLordPage(0);
    };
    return <main className="faction-select faction-command-screen">
      {storageStatus}
      <header className="faction-command-header">
        <button className="back-menu" onClick={() => setScreen('menu')}>{t('faction.backToMenu')}</button>
        <div><p className="eyebrow">{t('faction.eyebrow')}</p><h1>{t('faction.title')}</h1></div>
        <LanguageSwitcher locale={locale} onChange={setLocale} />
      </header>
      <nav className="faction-carousel" aria-label={t('faction.listLabel')}>
        <button className="selector-arrow" disabled={factionPage === 0} onClick={() => setFactionPage((page) => Math.max(0, page - 1))} aria-label="Попередні фракції">←</button>
        <div className="faction-banners">
          {visibleFactions.map((item) => <button className={`faction-banner ${item.id === faction.id ? 'selected' : ''}`} key={item.id} onClick={() => selectFaction(item.id)}>
            <i>{item.emblem}</i><span><b>{t(`faction.${item.id}.name`)}</b><small>{t(`faction.${item.id}.feature`)}</small></span>
          </button>)}
        </div>
        <button className="selector-arrow" disabled={factionPage >= factionPageCount - 1} onClick={() => setFactionPage((page) => Math.min(factionPageCount - 1, page + 1))} aria-label="Наступні фракції">→</button>
        {factionPageCount > 1 && <div className="selector-pages" aria-label={selectorCopy.page}>{Array.from({ length: factionPageCount }, (_, page) => <button key={page} className={page === factionPage ? 'active' : ''} onClick={() => setFactionPage(page)} aria-label={`${selectorCopy.page} ${page + 1}`} />)}</div>}
      </nav>
      <section className="lord-command-stage" aria-label={t('faction.lordOfFaction')}>
        <aside className="faction-mechanic-card">
          <span className="faction-emblem-large">{faction.emblem}</span>
          <p className="eyebrow">{selectorCopy.factions}</p>
          <h2>{t(`faction.${faction.id}.name`)}</h2>
          <strong>{factionCopy.feature}</strong>
          <p>{factionCopy.description}</p>
          <p className="faction-mechanic-note">{factionCopy.mechanic}</p>
        </aside>
        <article className="lord-command-profile">
          <div className="lord-command-art" aria-label={t('faction.portrait', { name: selectedLord.name })}><LordPortrait lordId={selectedLord.id} /></div>
          <div className="lord-command-copy">
            <p className="eyebrow">{t('faction.lordOfFaction')}</p>
            <h2>{selectedLord.name}</h2>
            <p>{selectedLord.description}</p>
            <section className="lord-signature-card"><small>{selectorCopy.ability}</small><b>{selectedLord.signatureSkill?.name}</b><span>{selectedLord.signatureSkill?.summary}</span></section>
            <section className="lord-roster-preview"><small>{selectorCopy.roster}</small><div>{(selectedLord.starterUnitIds ?? []).map((unitId) => <UnitPortrait key={unitId} unitId={unitId} />)}</div></section>
            <div className="lord-command-actions"><button className="lord-dossier-button" onClick={() => setShowLordDetails(true)}>{t('faction.lordDetails')}</button><button className="menu-primary" onClick={startNewRun}>{t('faction.chooseLord')}</button></div>
          </div>
        </article>
      </section>
      <section className="lord-deck-section">
        <header><div><p className="eyebrow">{selectorCopy.lords}</p><h2>{t(`faction.${faction.id}.name`)}</h2></div>{lordPageCount > 1 && <div className="deck-pagination"><button disabled={lordPage === 0} onClick={() => setLordPage((page) => Math.max(0, page - 1))}>←</button><span>{lordPage + 1} / {lordPageCount}</span><button disabled={lordPage >= lordPageCount - 1} onClick={() => setLordPage((page) => Math.min(lordPageCount - 1, page + 1))}>→</button></div>}</header>
        <div className="lord-deck">
          {visibleLords.map((candidate) => <button className={`lord-deck-card ${candidate.id === selectedLordId ? 'selected' : ''}`} key={candidate.id} onClick={() => setSelectedLordId(candidate.id)}>
            <span className="lord-deck-portrait"><LordPortrait lordId={candidate.id} /></span><span className="lord-deck-copy"><b>{candidate.name}</b><small>{candidate.signatureSkill?.name}</small><em>{candidate.description}</em></span>
          </button>)}
        </div>
      </section>
      {showLordDetails && <LordDetails lord={selectedLord} onClose={() => setShowLordDetails(false)} onChoose={startNewRun} />}
    </main>;
  }

  return (
    <main className="campaign-page">
      {storageStatus}
      <header className="campaign-header">
        <div className="campaign-title"><p className="eyebrow">{t('campaign.eyebrow')}</p><h1>{t('campaign.title')}</h1><span>{t('campaign.subtitle', { seed: run.seed })}</span></div>
        <nav className="campaign-steps" aria-label={t('campaign.progressLabel')}>
          <button type="button" className={run.phase === 'hub' && hubView === 'hub' ? 'active' : ''} onClick={() => run.phase === 'hub' && setHubView('hub')}><b>1</b> {t('campaign.army')}</button>
          <button type="button" className={hubView === 'opponents' ? 'active' : ''} onClick={() => run.phase === 'hub' && setHubView('opponents')}><b>2</b> {t('campaign.deployment')}</button>
          {run.phase === 'hub' ? <button type="button" disabled={!hasDeployedArmy} className={hubView === 'paths' ? 'active' : ''} onClick={() => setHubView('paths')}><b>3</b> {t('campaign.battle')}</button> : <span className="active"><b>3</b> {t('campaign.battle')}</span>}
        </nav>
        <div className="campaign-header-actions"><LordProfileButton lord={lord} onClick={() => setShowLordDetails(true)} /><button className="back-menu" onClick={() => setScreen('menu')}>{t('campaign.backToMenu')}</button></div>
      </header>
      <section className={`deployment hub ${hubView === 'hub' ? 'recruitment-command' : ''}`}>
        <h2>{run.phase === 'hub' ? t('campaign.preparation') : run.phase === 'battle' ? t('campaign.selectedPath') : t('campaign.completed')}</h2>
        <div className="resource-strip" aria-label={t('campaign.resourcesLabel')}>
          <span><small>{t('campaign.lives')}</small><b>{run.lives}</b><i title={locale === 'uk' ? 'Поразка забирає 1 життя. При виснаженні лазарет повертає одного бійця з 50% HP; без нових ресурсів.' : 'A defeat costs one life. If the whole company falls, the infirmary restores one existing soldier to 50% HP, with no extra resources.'}>ⓘ</i></span>
          <span><small>{t('campaign.gold')}</small><b>{run.gold}</b></span>
          {(lord.primaryFaction === 'necropolis' || lord.secondaryFactions?.includes('necropolis')) && <span><small>{t('campaign.ingredients')}</small><b>{run.necromancyIngredients}</b></span>}
          {run.mines > 0 && <span><small>{t('campaign.mines')}</small><b>{run.mines} <i>+{run.mines}/{t('campaign.perVictory')}</i></b></span>}
          {run.phase === 'hub' && hubView === 'hub' && <button className="reset-button" onClick={() => setHubView('domain')}>{locale === 'uk' ? 'Володіння' : 'Domain'} · {run.domain.wood} {locale === 'uk' ? 'деревини' : 'wood'}</button>}
          <span><small>{t('campaign.leadership')}</small><b>{deployedLeadershipUsed}/{leadershipLimit}</b></span>
          <span><small>{t('campaign.difficulty')}</small><b>{run.difficulty}</b></span>
        </div>
        {run.phase === 'hub' && !battlePlayback && <>
          {hubView === 'hub' && <>
          {selectedUnitDetailsMember && <UnitDetails unit={getEmpireUnit(selectedUnitDetailsMember.unitId)} lord={lord} member={selectedUnitDetailsMember} onClose={() => setSelectedUnitDetailsMemberId(null)} />}
          <section className="garrison-panel" aria-label={recruitmentCopy.garrison}>
            <header className="garrison-heading"><div><p className="eyebrow">{recruitmentCopy.eyebrow}</p><h3>{recruitmentCopy.garrison}</h3></div><span>{run.army.length} · {ownedLeadershipUsed}/{leadershipLimit}</span></header>
            <section className="recruitment-lord-doctrine" aria-label={recruitmentCopy.doctrine}><span className="recruitment-lord-portrait"><LordPortrait lordId={lord.id} /></span><div><small>{recruitmentCopy.doctrine}</small><b>{lord.signatureSkill?.name}</b><span>{lord.signatureSkill?.summary}</span></div></section>
            <div className="garrison-roster" aria-label={recruitmentCopy.rosterLimit}>
              {run.army.length === 0 && <div className="garrison-empty"><div>{Array.from({ length: 6 }, (_, index) => <span key={index}>+</span>)}</div><b>{recruitmentCopy.emptySlot}</b><small>{recruitmentCopy.availableHint}</small></div>}
              {run.army.map((member) => {
                const unit = getEmpireUnit(member.unitId);
                const maxHp = createUnitInstance(unit, getBattleLordStats(lord)).maxHp;
                const evolutionRequirements = getEvolutionRequirements(unit);
                const experienceCap = getUnitExperienceCap(unit);
                const ingredientEvolution = usesNecromancyIngredients(unit);
                const canHarvestBody = lord.primaryFaction === 'necropolis' || lord.secondaryFactions?.includes('necropolis');
                const bodyIngredientReward = 3 ** unit.tier;
                const canEvolve = member.hp !== 0 && evolutionRequirements && member.exp >= evolutionRequirements.experience && (ingredientEvolution ? run.necromancyIngredients >= evolutionRequirements.gold : run.gold >= evolutionRequirements.gold);
                return <article className={`garrison-member ${member.hp === 0 ? 'fallen' : ''}`} key={member.instanceId}><UnitPortrait unitId={unit.id} /><div className="garrison-member-copy"><b>{unit.name}</b><span>HP {formatStat(member.hp ?? maxHp)}/{formatStat(maxHp)} · {experienceCap ? `EXP ${member.exp}/${experienceCap}` : 'Макс. тір'}</span></div><div className="garrison-member-controls"><button onClick={() => setSelectedUnitDetailsMemberId(member.instanceId)}>{recruitmentCopy.details}</button><button onClick={() => setSelectedTacticsMemberId(member.instanceId)}>Тактика</button>{member.hp === 0 && <button onClick={() => setRun((current) => reviveUnit(current, member.instanceId, maxHp))}>Воскресити</button>}{member.hp === 0 && <button onClick={() => setRun((current) => discardDeadUnit(current, member.instanceId))}>{canHarvestBody ? `Поховати +${bodyIngredientReward}` : 'Видалити'}</button>}{member.hp && member.hp < maxHp && <button onClick={() => setRun((current) => healUnit(current, member.instanceId, maxHp))}>Лікувати</button>}{unit.combat.evolutions.map((targetId) => <button disabled={!canEvolve} key={targetId} onClick={() => setRun((current) => evolveUnit(current, member.instanceId, targetId))}>→ {getEmpireUnit(targetId).name} ({evolutionRequirements.experience} EXP · {evolutionRequirements.gold} {ingredientEvolution ? 'інг.' : 'золота'})</button>)}</div></article>;
              })}
            </div>
            <div className="garrison-readout"><div><small>{recruitmentCopy.reserve}</small><b>{reserveMembers.length}</b></div><div><small>{recruitmentCopy.leadership}</small><b>{deployedLeadershipUsed}/{leadershipLimit}</b></div></div>
            <div className="recruitment-unlock-status"><small>{recruitmentCopy.unlock}</small><b>{unitUnlockProgress.remainingUnitIds.length > 0 ? `${unitUnlockProgress.victoriesUntilNextUnlock} ${recruitmentCopy.progress}` : recruitmentCopy.unlockComplete}</b><i>{unitUnlockProgress.remainingUnitIds.length > 0 ? `${unitUnlockProgress.remainingUnitIds.length} ${locale === 'uk' ? 'ще доступно' : 'still available'}` : '✓'}</i></div>
          </section>
          <section className="recruit-focus" aria-label={recruitmentCopy.selectedRecruit}>
            {selectedRecruitUnit && <>
              <header className="recruit-focus-heading"><div><p className="eyebrow">{recruitmentCopy.selectedRecruit}</p><h3>{selectedRecruitUnit.name}</h3><span>{roleNames[selectedRecruitUnit.role] ?? selectedRecruitUnit.role}</span></div><b>Тір {selectedRecruitUnit.tier}</b></header>
              <div className="recruit-focus-body">
                <UnitPortrait unitId={selectedRecruitUnit.id} className="recruit-focus-portrait" />
                <div className="recruit-focus-data">
                  <div className="recruit-focus-stats"><span><small>HP</small><b>{formatStat(selectedRecruitInstance.maxHp)}</b></span><span><small>{effectNames[selectedRecruitMainAction?.effectKind] ?? 'Ефект'}</small><b>{formatStat(selectedRecruitActionValue)}</b></span><span><small>Швидкість</small><b>{selectedRecruitUnit.combat.attackSpeed}</b></span><span><small>Лідерство</small><b>{selectedRecruitUnit.combat.leadershipCost}</b></span></div>
                  <section className="recruit-focus-abilities"><h4>Здібності</h4>{selectedRecruitUnit.combat.actions.map((action) => { const value = getActionValue(action, getBattleLordStats(lord)); return <article key={action.id}><div><b>{action.name}</b><span>{effectNames[action.effectKind] ?? action.effectKind} · {actionTargetDescription(action)}</span></div>{value !== null && <strong>{formatStat(value)}</strong>}</article>; })}</section>
                  <section className="recruit-focus-evolutions"><h4>Розвиток</h4><div>{selectedRecruitUnit.combat.evolutions.length > 0 ? selectedRecruitUnit.combat.evolutions.map((targetId) => <span key={targetId}>{getEmpireUnit(targetId).name}</span>) : <span>Максимальний тір</span>}</div></section>
                  <section className="recruit-focus-doctrine"><h4>Польова тактика</h4>{selectedRecruitUnit.positionModifiers?.length ? selectedRecruitUnit.positionModifiers.map((modifier, index) => <article key={`${modifier.condition}-${index}`}><b>{positionConditionDescription(modifier.condition)}</b><span>{modifier.effect}</span></article>) : <article><b>Базова побудова</b><span>Немає ситуативних бонусів позиції.</span></article>}</section>
                  <section className="recruit-focus-resistances"><h4>Стійкість</h4><div>{Object.entries(selectedRecruitUnit.combat.resistances).map(([type, value]) => <span key={type}><small>{type}</small><b>{value}%</b></span>)}</div></section>
                  <div className="recruit-focus-cost"><small>{selectedRecruitUsesIngredients ? 'Інгредієнти' : 'Золото'}</small><b>{selectedRecruitCost}</b><span>· {selectedRecruitUnit.combat.leadershipCost} лідерства</span></div>
                </div>
              </div>
              <footer className="recruit-focus-actions"><button className="recruit-details-button" onClick={() => setSelectedRecruitUnitId(selectedRecruitUnit.id)}>{recruitmentCopy.details}</button><button className="recruit-buy-button" disabled={!canRecruitSelectedUnit} onClick={() => setRun((current) => recruitUnit(current, selectedRecruitUnit.id))}>{recruitmentCopy.recruit}</button></footer>
            </>}
          </section>
          <section className="recruitment-pool" aria-label={recruitmentCopy.recruitmentPool}>
            <header className="recruitment-pool-heading"><div><p className="eyebrow">{recruitmentCopy.available}</p><h3>{recruitmentCopy.recruitmentPool}</h3></div>{recruitmentPageCount > 1 && <div className="recruitment-pagination"><button disabled={activeRecruitmentPage === 0} onClick={() => setRecruitmentPage((page) => Math.max(0, page - 1))} aria-label={recruitmentCopy.previous}>←</button><span>{activeRecruitmentPage + 1}/{recruitmentPageCount}</span><button disabled={activeRecruitmentPage >= recruitmentPageCount - 1} onClick={() => setRecruitmentPage((page) => Math.min(recruitmentPageCount - 1, page + 1))} aria-label={recruitmentCopy.next}>→</button></div>}</header>
            <div className="recruitment-pool-list">{visibleRecruitableUnits.map((unit) => { const cost = getRecruitmentCost(unit); const ingredient = usesNecromancyIngredients(unit); const affordable = ingredient ? run.necromancyIngredients >= cost : run.gold >= cost; const selected = selectedRecruitUnit?.id === unit.id; const preview = createUnitInstance(unit, getBattleLordStats(lord)); const action = unit.combat.actions.find((candidate) => candidate.effectKind === 'damage') ?? unit.combat.actions[0]; const actionValue = getActionValue(action, getBattleLordStats(lord)); return <button className={`recruitment-pool-unit ${selected ? 'selected' : ''}`} key={unit.id} onClick={() => setSelectedRecruitCatalogId(unit.id)}><UnitPortrait unitId={unit.id} /><span><b>{unit.name}</b><small>{roleNames[unit.role] ?? unit.role}</small><span className="recruitment-pool-stats">HP {formatStat(preview.maxHp)} · {effectNames[action.effectKind] ?? 'Ефект'} {formatStat(actionValue)} · SPD {unit.combat.attackSpeed}</span></span><em>{cost} {ingredient ? '✦' : '●'}</em>{!affordable && <i>×</i>}</button>; })}</div>
          </section>
          {selectedRecruitUnitId && <UnitDetails unit={getEmpireUnit(selectedRecruitUnitId)} lord={lord} onClose={() => setSelectedRecruitUnitId('')} />}
          {selectedTacticsMember && <TacticsModal member={selectedTacticsMember} unit={getEmpireUnit(selectedTacticsMember.unitId)} onClose={() => setSelectedTacticsMemberId(null)} onChange={(tactics) => setRun((current) => updateArmyMember(current, selectedTacticsMember.instanceId, { tactics }))} />}
          <button className="battle-button" disabled={!hasBattleReadyUnit} onClick={() => setHubView('opponents')}>Готово — обрати противника</button>
          </>}
          {hubView === 'opponents' && <>
          {selectedUnitDetailsMember && <UnitDetails unit={getEmpireUnit(selectedUnitDetailsMember.unitId)} lord={lord} member={selectedUnitDetailsMember} onClose={() => setSelectedUnitDetailsMemberId(null)} />}
          <section className="deployment compact-deployment deployment-command">
            <header className="deployment-command-heading">
              <div><p className="eyebrow">Передова рада</p><h3>2. Розставте армію</h3><p>Оберіть воїна з резерву й призначте йому клітинку. Перший ряд приймає удар; позиція зберігається перед боєм.</p></div>
              <div className="deployment-readiness" aria-live="polite"><small>Бойова готовність</small><b>{deployedMembers.length}/{battleReadyMembers.length}</b><span>{deployedLeadershipUsed}/{leadershipLimit} лідерства</span></div>
            </header>
            <div className="deployment-command-layout">
              <section className="deployment-roster-panel" aria-label="Склад для розстановки">
                <header><div><p className="eyebrow">Ваш загін</p><h4>Резерв і поле</h4></div><span>{reserveMembers.length} у резерві</span></header>
                <div className="deployment-roster">
                  {battleReadyMembers.map((member) => {
                    const unit = getEmpireUnit(member.unitId);
                    const isDeployed = Boolean(member.position);
                    const memberName = deploymentMemberName(member, run.army);
                    return <article className={`deployment-member ${isDeployed ? 'deployed' : 'reserve'} ${selectedMemberId === member.instanceId ? 'selected' : ''}`} key={member.instanceId}>
                      <button className="deployment-member-select" onClick={() => { setSelectedMemberId(member.instanceId); setDeploymentNotice(''); }} aria-pressed={selectedMemberId === member.instanceId}><UnitPortrait unitId={unit.id} /><span><b>{memberName}</b><small>{deploymentPositionLabel(member.position)} · {unit.combat.leadershipCost} лідерства</small></span><i>{isDeployed ? '●' : '○'}</i></button>
                      <div className="deployment-member-actions"><button className="deployment-details" onClick={() => setSelectedUnitDetailsMemberId(member.instanceId)}>Деталі</button>{isDeployed && <button className="deployment-remove" onClick={() => removeFromBattlefield(member.instanceId)}>В резерв</button>}</div>
                    </article>;
                  })}
                </div>
              </section>
              <section className="deployment-field" aria-label="Тактичне поле">
                <header><div><p className="eyebrow">Тактичне поле</p><h4>{lord.tactics} · сітка {grid.rows}×{grid.columns}</h4></div><span>Фронт: {grid.columns} позицій</span></header>
                <div className="deployment-lanes" aria-hidden="true"><b>ФРОНТ — ПЕРШИЙ РЯД</b><span>ТИЛ</span></div>
                <div className="grid" style={{ '--deployment-columns': grid.columns }} role="grid" aria-label="Сітка розміщення армії">
                  {Array.from({ length: grid.rows }, (_, row) => Array.from({ length: grid.columns }, (_, column) => {
                    const placement = placedAt(row, column);
                    const isSelected = placement?.unit.id === selectedMemberId;
                    const placementMember = placement ? battleReadyMembers.find((member) => member.instanceId === placement.unit.id) : null;
                    const placementName = placementMember ? deploymentMemberName(placementMember, run.army) : placement?.unit.name;
                    return <button className={`cell ${row === 0 ? 'frontline-cell' : ''} ${placement ? 'occupied' : ''} ${isSelected ? 'selected' : ''}`} key={`${row}-${column}`} aria-label={`${row === 0 ? 'Фронтлайн. ' : ''}${placementName ?? 'Порожня клітинка'}`} onClick={() => selectCell(row, column)}>
                      {placement ? <><UnitPortrait unitId={placement.unit.unitId ?? placement.unit.id} /><span className="deployment-cell-copy"><b>{placementName}</b><small>{deploymentPositionLabel(placement.position)}</small></span></> : <span>{row === 0 ? 'ФРОНТ' : '+'}</span>}
                    </button>;
                  }))}
                </div>
                {deploymentNotice && <p className="deployment-notice" role="status">{deploymentNotice}</p>}
              </section>
              <aside className="deployment-inspector" aria-label="Обраний боєць">
                {selectedDeploymentUnit && selectedDeploymentInstance ? <>
                  <header><p className="eyebrow">Обраний боєць</p><h4>{deploymentMemberName(selectedDeploymentMember, run.army)}</h4><span>{deploymentPositionLabel(selectedDeploymentMember.position)}</span></header>
                  <UnitPortrait unitId={selectedDeploymentUnit.id} className="deployment-inspector-portrait" />
                  <div className="deployment-inspector-stats"><span><small>HP</small><b>{formatStat(selectedDeploymentMember.hp ?? selectedDeploymentInstance.maxHp)}/{formatStat(selectedDeploymentInstance.maxHp)}</b></span><span><small>Лідерство</small><b>{selectedDeploymentUnit.combat.leadershipCost}</b></span><span><small>Роль</small><b>{roleNames[selectedDeploymentUnit.role] ?? selectedDeploymentUnit.role}</b></span><span><small>Місце</small><b>{selectedDeploymentMember.position ? `${selectedDeploymentMember.position.row + 1}:${selectedDeploymentMember.position.column + 1}` : '—'}</b></span></div>
                  <p>{selectedDeploymentMember.position ? 'Оберіть іншу клітинку, щоб перемістити воїна, або поверніть його до резерву.' : 'Оберіть вільну клітинку на полі, щоб додати воїна до загону.'}</p>
                  <footer><button className="deployment-details" onClick={() => setSelectedUnitDetailsMemberId(selectedDeploymentMember.instanceId)}>Деталі бійця</button>{selectedDeploymentMember.position && <button className="deployment-remove" onClick={() => removeFromBattlefield(selectedDeploymentMember.instanceId)}>В резерв</button>}</footer>
                </> : <div className="deployment-empty-selection"><span>✦</span><b>Оберіть бійця</b><p>Склад загону зліва. Після вибору призначте йому позицію на полі.</p></div>}
              </aside>
            </div>
          </section>
          <footer className="deployment-command-actions">
            <button className="battle-button" disabled={!hasDeployedArmy} onClick={() => setHubView('paths')}>Готово — обрати противника</button>
            <button className="reset-button" onClick={() => setHubView('hub')}>← До гарнізону</button>
          </footer>
          </>}
          {hubView === 'paths' && <section className="opponent-command" aria-label={opponentCopy.label}>
            <header className="opponent-command-heading">
              <div><p className="eyebrow">{opponentCopy.eyebrow}</p><h3>{opponentCopy.title}</h3><p>{opponentCopy.hint}</p></div>
              <button className="reset-button" onClick={() => setHubView('opponents')}>{opponentCopy.back}</button>
            </header>
            <section className="opponent-army-summary" aria-label={opponentCopy.company}>
              <div><small>{opponentCopy.company}</small><b>{deployedMembers.length} {deployedMembers.length === 1 ? opponentCopy.fighter : opponentCopy.fighters}</b><span>{deployedMembers.map((member) => deploymentMemberName(member, run.army)).join(' · ')}</span></div>
              <div><small>{opponentCopy.leadership}</small><b>{deployedLeadershipUsed}/{leadershipLimit}</b><span>{opponentCopy.deployedHint}</span></div>
              <div><small>{opponentCopy.difficulty}</small><b>{run.difficulty}</b><span>{opponentCopy.rewardHint}</span></div>
            </section>
            <div className="opponent-choice-grid">
            {paths.map((path) => {
              const enemyArmy = generateEnemyArmy({ pathId: path.id, difficulty: run.difficulty, seed: formationSeed(run, path) });
              return <button className="enemy-choice opponent-choice-card" key={path.id} disabled={!hasDeployedArmy} title={!hasDeployedArmy ? 'Виставте хоча б одного живого юніта в межах лідерства' : undefined} onClick={() => startBattle(path)}><span className="opponent-choice-threat">{opponentCopy.threat} {path.threat}</span><b>{path.name}</b><strong>{enemyArmy.label}</strong><small>{opponentCopy.commander}: {enemyArmy.lord.name} · {opponentCopy.level} {enemyArmy.lord.level}</small><small>{opponentCopy.power} {enemyArmy.lord.battlePower} · {opponentCopy.health} {enemyArmy.lord.vitality} · {opponentCopy.leadership.toLowerCase()} {enemyArmy.leadershipUsed}/{enemyArmy.leadershipBudget}</small><small className="opponent-choice-units">{enemyArmy.units.map((unit) => unit.name).join(', ')}</small><em><span>{opponentCopy.reward} {formatPathReward(path.reward, locale, routeScouts?.[path.id])}</span><b>{opponentCopy.start}</b></em></button>;
            })}
          </div>
          </section>}
        </>}
        {battlePlayback && <section className="battle-playback" aria-live="polite">
          <div className="battle-arena-hud">
            <div className="arena-team ally"><span>✦</span><b>Імперія</b><small>Віра</small><i><em style={{ width: `${Math.max(0, Math.min(100, playbackState.faith))}%` }} /></i><strong>{Math.round(playbackState.faith)}</strong></div>
            <div className="arena-round"><span>АВТОБІЙ</span><b>VS</b><small>Раунд {playbackEvent?.round ?? 1}</small></div>
            <div className="arena-team enemy"><span>⚔</span><b>Рейдери</b><small>Ворожий кристал</small><i><em style={{ width: `${Math.max(0, Math.min(100, (battlePlayback.battle.enemyCrystal.mana / battlePlayback.battle.enemyCrystal.manaMax) * 100))}%` }} /></i><strong>{Math.round(battlePlayback.battle.enemyCrystal.mana)}</strong></div>
          </div>
          <div className="playback-heading"><div><b>{battlePlayback.isReplay ? 'Повтор бою' : 'Автобій триває'}</b><span>Подія {Math.min(battlePlayback.index, battlePlayback.battle.events.length)}/{battlePlayback.battle.events.length}</span></div><strong>{playbackEvent ? describeBattleEvent(playbackEvent) : 'Армії займають позиції…'}</strong><em>Віра: {Math.round(playbackState.faith)}/100 · Кристал: {Math.round(battlePlayback.battle.allyCrystal.mana)}/{battlePlayback.battle.allyCrystal.manaMax}</em></div>
          <div className="playback-controls" aria-label="Керування повтором бою">
            <button onClick={() => setBattlePlayback((current) => current && { ...current, index: Math.max(0, current.index - 1), isPaused: true })} disabled={battlePlayback.index === 0}>← Крок</button>
            <button className="playback-primary" onClick={() => setBattlePlayback((current) => current && { ...current, isPaused: !current.isPaused })}>{battlePlayback.isPaused ? '▶ Продовжити' : 'Ⅱ Пауза'}</button>
            <button onClick={() => setBattlePlayback((current) => current && { ...current, index: Math.min(current.battle.events.length, current.index + 1), isPaused: true })} disabled={battlePlayback.index >= battlePlayback.battle.events.length}>Крок →</button>
            <label>Швидкість<select value={battlePlayback.speed} onChange={(event) => setBattlePlayback((current) => current && { ...current, speed: Number(event.target.value) })}><option value="0.5">0.5×</option><option value="1">1×</option><option value="2">2×</option><option value="4">4×</option></select></label>
          </div>
          <BattleActionBanner event={playbackEvent} units={playbackState.units} />
          <div className="battlefield" aria-label="Поле бою з розміщенням армій">
            <BattleFormation title="Ворожа армія" side="enemy" formation={battlePlayback.enemyFormation} units={[...playbackState.units.values()].filter((unit) => unit.battleSide === 'enemy')} corpseMarkers={playbackState.corpseMarkers.filter((marker) => marker.side === 'enemy')} activeId={playbackEvent?.attackerId} targetId={playbackEvent?.targetId ?? playbackEvent?.unitId} event={playbackEvent} playback={battlePlayback} />
            <strong className="battlefield-versus">VS</strong>
            <BattleFormation title="Імперія" side="ally" formation={battlePlayback.allyFormation} units={[...playbackState.units.values()].filter((unit) => unit.battleSide === 'ally')} corpseMarkers={playbackState.corpseMarkers.filter((marker) => marker.side === 'ally')} activeId={playbackEvent?.attackerId} targetId={playbackEvent?.targetId ?? playbackEvent?.unitId} event={playbackEvent} playback={battlePlayback} />
          </div>
          <div className={`action-flash ${playbackEvent?.type ?? 'ready'}`}>{playbackEvent?.type === 'heal' ? '✦ Зцілення' : playbackEvent?.type === 'control' ? '⚡ Контроль' : playbackEvent?.type === 'death' ? '☠ Загибель' : '✹ Удар'}</div>
        </section>}
        {lastBattle && !battlePlayback && hubView === 'results' && <section className={`battle-report battle-results-screen ${lastBattle.outcome}`} aria-live="polite">
          <p className="eyebrow">Підсумок сутички</p>
          <h3>{lastBattle.outcome === 'victory' ? 'Перемога' : lastBattle.outcome === 'draw' ? `Нічия — ліміт часу · ${BATTLE_TIME_LIMIT_SECONDS} с` : 'Поразка'}{lastBattle.outcome !== 'draw' && ` · ${lastBattle.rounds} раундів`}</h3>
          {run.exhaustionRecovery && <p className="campaign-recovery" role="status">{locale === 'uk' ? <>Польовий лазарет повернув {getEmpireUnit(run.army.find((member) => member.instanceId === run.exhaustionRecovery.instanceId)?.unitId)?.name ?? 'бійця'} з {run.exhaustionRecovery.hp} HP. Поразка коштувала 1 життя; золото й інгредієнти не нараховано. Далі: розмістіть бійця на полі або вилікуйте його в гарнізоні.</> : <>The field infirmary restored one existing soldier to {run.exhaustionRecovery.hp} HP. Defeat cost one life; no gold or ingredients were awarded. Next: deploy the soldier or heal them in the garrison.</>}</p>}
          <p className="battle-resources">Віра: {lastBattle.faith}/100 · Сила кристала: {Math.round(lastBattle.crystal.mana)}/{lastBattle.crystal.manaMax}</p>
          {lastBattle.victory && <p>Нагорода: {lastBattle.tileRewards?.length ? lastBattle.tileRewards.map(type => (isRareTile(type) ? '◇ ' : '') + tileName(type, locale === 'uk')).join(', ') : formatPathReward(lastBattle.path.reward, locale)}.</p>}
          {lastBattle.victory && lastBattle.domainIncome && <p>{locale === 'uk' ? 'Дохід володінь' : 'Domain income'} · +{lastBattle.domainIncome.gold} {locale === 'uk' ? 'золота' : 'gold'} · +{lastBattle.domainIncome.wood} {locale === 'uk' ? 'деревини' : 'wood'} · +{lastBattle.domainIncome.xp} XP{lastBattle.domainIncome.ingredients > 0 && ` · +${lastBattle.domainIncome.ingredients} ${locale === 'uk' ? 'інгр.' : 'ingr.'}`}</p>}
          {lastBattle.outcome === 'draw' && <p>Жодна армія не була знищена: похід продовжується без нагороди за шлях і без втрати життя.</p>}
          {lastBattle.battleExperienceReward > 0 && <p>Досвід за переможених: +{formatStat(lastBattle.battleExperienceReward)} лорду · +{formatStat(companyExperience(lastBattle,run.army))} EXP загону.</p>}
          {lastBattle.victory && run.lastUnlockedUnitId && <p>Відкрито для набору: <b>{getEmpireUnit(run.lastUnlockedUnitId)?.name}</b>.</p>}
          <div className="battle-state" aria-label="Фінальний стан бою">
            <div><h4>Імперія</h4>{lastBattle.allies.map((unit) => <BattleUnitCard key={unit.id} unit={unit} />)}</div>
            <div><h4>Рейдери</h4>{lastBattle.enemies.map((unit) => <BattleUnitCard key={unit.id} unit={unit} />)}</div>
          </div>
          <div className="survivors">
            {lastBattle.survivors.map((unit) => <span key={unit.id}>{getEmpireUnit(run.army.find((member) => member.instanceId === unit.id)?.unitId)?.name ?? unit.id}: {unit.hp}/{unit.maxHp} HP</span>)}
          </div>
          <section className="battle-experience-breakdown" aria-label="Отриманий досвід">
            <h4>Отриманий досвід</h4>
            <p><b>{lord.name}</b>: рівень {lastBattle.lordLevelBefore} → {lord.level} · EXP {formatStat(lastBattle.lordExperienceBefore)} → {formatStat(lord.experience)}</p>
            <ul>
              {run.army.map((member) => {
                const before = lastBattle.unitExperienceBefore?.[member.instanceId] ?? member.exp;
                const gained = Number(member.exp) - Number(before);
                return <li key={member.instanceId}><b>{getEmpireUnit(member.unitId)?.name ?? member.instanceId}</b>: EXP {formatStat(before)} → {formatStat(member.exp)} {gained > 0 ? `(+${formatStat(gained)})` : '(без нагороди)'}</li>;
              })}
            </ul>
          </section>
          <details>
            <summary>Журнал бою — {lastBattle.events.length} подій</summary>
            <ol className="battle-log">
              {lastBattle.events.slice(0, 30).map((event, index) => <li key={`${event.round}-${index}`}><b>Р{event.round}.</b> {describeBattleEvent(event)}</li>)}
            </ol>
          </details>
          <div className="results-actions"><button className="replay-button" onClick={replayLastBattle}>↻ Переглянути бій ще раз</button><button className="battle-button results-continue" onClick={() => { campaignStore.acknowledgeResult(); publishCampaign(); setLastBattle(null); setHubView('hub'); }}>Продовжити похід →</button></div>
        </section>}
        {run.phase === 'game_over' && !battlePlayback && <button className="battle-button" onClick={() => { if (campaignStore.startNew(createRun())) { setLastBattle(null); setLastReplay(null); setHubView('hub'); } publishCampaign(); }}>Почати новий забіг</button>}
        {run.phase === 'hub' && !battlePlayback && hubView !== 'results' && <button className="reset-button" onClick={() => { if (campaignStore.startNew(createRun())) { setLastBattle(null); setLastReplay(null); setHubView('hub'); } publishCampaign(); }}>Скинути забіг</button>}
        {showLordDetails && <LordDetails lord={lord} onClose={() => setShowLordDetails(false)} onSpendAttributePoint={(attribute) => setRun((current) => spendLordAttributePoint(current, attribute))} canSpendAttributePoint={run.phase === 'hub' && !battlePlayback} />}
      </section>
    </main>
  );
}

const root = import.meta.hot?.data.root ?? createRoot(document.getElementById('root'));
if (import.meta.hot) import.meta.hot.data.root = root;
root.render(<StrictMode><App /></StrictMode>);
