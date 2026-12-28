/* eslint-disable react/prop-types */
import { useEffect, useState } from 'react';
import {
  createRun,
  getBattleLordStats,
  getLordSkillEffects,
  getRecruitableUnits,
  getTacticsFormation,
  getUnit,
  getUnitUnlockProgress,
  lords,
  LORD_ATTRIBUTE_UPGRADES,
  LORD_SKILL_POINTS_PER_LEVEL
} from '@empire/game-core';
import { localizeUnit, translateActive as t } from '../i18n';
import { Bar, Face, Icon } from './Insignia';
import { amount, lordArt } from './art';
import { Codex } from './Codex';
import { sound } from './world';

const format = value => Number(value.toFixed(3));
const pct = value => amount(value * 100) + '%';

function Signature({ lord, uk }) {
  const s = getLordSkillEffects(lord);
  const x = (ua, en) => (uk ? ua : en);
  const lines = () => {
    switch (lord.id) {
      case 'empire_lord_arthur':
        return [
          [x('Здоров’я союзника', 'Ally HP'), '> ' + pct(s.healthyAllyThreshold)],
          [x('Здоров’я ворога', 'Enemy HP'), '< ' + pct(s.woundedTargetThreshold)],
          [x('Додаткова шкода', 'Bonus damage'), '+' + pct(s.mercyDamageMultiplier)],
          [x('Страта після удару', 'Execute after hit'), 'HP < ' + pct(s.executeThreshold)]
        ];
      case 'necro_lord_korvin':
        return [
          [x('Здоров’я полку', 'Regiment health'), '+' + pct(s.hpFormulaMultiplier - 1)],
          [x('Шкода від умінь', 'Action damage'), '+' + pct(s.actionDamageMultiplier - 1)],
          [x('Фізичний опір', 'Physical resistance'), '+' + format(s.physicalResistanceBonus)]
        ];
      case 'necro_lord_avern':
        return [
          [
            x('Ефект дії з інгредієнтом', 'Effect per ingredient action'),
            '×' + format(s.ingredientEffectMultiplier)
          ],
          [
            x('Діє на', 'Applies to'),
            x('Зцілення, шкоду та заряд кристала', 'Healing, damage and crystal charge')
          ],
          [x('Витрати', 'Cost'), x('Без змін', 'Unchanged')]
        ];
      case 'hybrid_lord_vaylar':
        return [
          [x('Найм', 'Recruits'), x('Імперія й Некрополь', 'Empire and Necropolis')],
          [x('Імперія', 'Empire'), x('Віра', 'Faith')],
          [x('Нежить', 'Undead'), x('Повертається з 50% HP', 'Returns with 50% HP')]
        ];
      default:
        return [
          [
            x('За загибель ворога', 'Enemy slain'),
            '+' + amount(10 * s.faithGainMultiplier) + ' ' + x('віри', 'faith')
          ],
          [
            x('За втрату союзника', 'Ally slain'),
            '−' + amount(10 * s.faithLossMultiplier) + ' ' + x('віри', 'faith')
          ],
          [x('Бойова присутність', 'Battle presence'), pct(Math.min(0.7 + 0.015 * (s.level - 1), 0.9))],
          [
            x('Віра понад 80', 'Above 80 faith'),
            x('Швидкість', 'Speed') +
              ' ×' +
              format(s.highFaithSpeedMultiplier) +
              ' · ' +
              x('Опір', 'Resist') +
              ' +' +
              pct(s.highFaithResistanceBonus) +
              ' · ' +
              x('Крит', 'Crit') +
              ' +' +
              pct(s.highFaithCritBonus)
          ],
          [
            x('Віра нижче 20', 'Below 20 faith'),
            x('Швидкість', 'Speed') + ' ×' + format(s.lowFaithSpeedMultiplier)
          ]
        ];
    }
  };
  return (
    <div className="signature-info">
      <p className="kicker">
        {lord.signatureSkill.scalesWithLevel
          ? t('lord.level') + ' ' + s.level
          : x('Постійна навичка', 'Permanent skill')}
      </p>
      <h3>{lord.signatureSkill.name}</h3>
      <p>{lord.signatureSkill.summary}</p>
      {lines().map(([label, value]) => (
        <div key={label}>
          <span>{label}</span>
          <b>{value}</b>
        </div>
      ))}
    </div>
  );
}

function Training({ lord, uk, spend }) {
  const battle = getBattleLordStats(lord);
  const field = getTacticsFormation(lord.tactics);
  const perSecond = uk ? '/с' : '/s';
  const stats = [
    ['leadership', 'crown', uk ? 'Лідерство' : 'Leadership'],
    ['tactics', 'tactic', uk ? 'Тактика' : 'Tactics'],
    ['battlePower', 'sword', uk ? 'Бойова сила' : 'Battle power'],
    ['vitality', 'heart', uk ? 'Витривалість' : 'Vitality'],
    ['crystalVolume', 'crystal', uk ? 'Сила кристала' : 'Crystal capacity'],
    ['crystalRegenSpeed', 'speed', uk ? 'Регенерація кристала' : 'Crystal regeneration']
  ];
  const canTrain = spend && lord.skillPoints > 0;
  return (
    <div className="training">
      <div className="training-intro">
        <span>
          <Icon name="army" /> {uk ? 'Бойовий стрій' : 'Formation'} {field.rows} × {field.columns}
        </span>
        {spend && (
          <strong>
            <Icon name="crystal" /> {lord.skillPoints ?? 0} SP
          </strong>
        )}
      </div>
      {stats.map(([id, icon, label]) => {
        const regen = id === 'crystalRegenSpeed';
        const value = v => format(v / (regen ? 5 : 1)) + (regen ? perSecond : '');
        const add = value(LORD_ATTRIBUTE_UPGRADES[id].amount);
        return (
          <div className="training-row" key={id}>
            <Icon name={icon} />
            <span>{label}</span>
            {battle[id] !== lord[id] && (
              <small>
                {uk ? 'У бою' : 'In battle'} {value(battle[id])}
              </small>
            )}
            <b key={lord[id]}>{value(lord[id])}</b>
            {spend && (
              <button
                className="r-secondary"
                aria-label={(uk ? 'Покращити · ' : 'Upgrade · ') + label + ' +' + add}
                disabled={!canTrain}
                onClick={() => {
                  if (spend(id)) sound('magic');
                }}
              >
                +{add}
              </button>
            )}
          </div>
        );
      })}
      {spend && (
        <p>
          {uk
            ? `Одне покращення коштує 1 SP. За кожен рівень лорд отримує ${LORD_SKILL_POINTS_PER_LEVEL} SP.`
            : `Each upgrade costs 1 SP. The lord gains ${LORD_SKILL_POINTS_PER_LEVEL} SP per level.`}
        </p>
      )}
    </div>
  );
}

function Roster({ run, lord, uk, inspect }) {
  const campaign = run ?? createRun({ lordId: lord.id, seed: 1 });
  const catalog = getRecruitableUnits(campaign);
  const { remainingUnitIds, victoriesUntilNextUnlock } = getUnitUnlockProgress(campaign);
  const shared = lords.filter(l => l.primaryFaction === lord.primaryFaction);
  const draw = (unit, locked) => {
    const common = shared.every(l => l.starterUnitIds.includes(unit.id));
    const label = locked
      ? uk
        ? 'Ще не відкрито'
        : 'Locked'
      : !lord.starterUnitIds.includes(unit.id)
        ? uk
          ? 'Відкрито в поході'
          : 'Unlocked on campaign'
        : common
          ? uk
            ? 'Фракція'
            : 'Faction'
          : uk
            ? 'Загін лорда'
            : 'Lord’s retinue';
    return (
      <button key={unit.id} onClick={() => inspect(unit)} className={locked ? 'unavailable' : ''}>
        <Face unit={unit} />
        <span>
          {unit.name}
          <small>{label}</small>
        </span>
        <Icon name="book" />
      </button>
    );
  };
  return (
    <div className="lord-muster">
      <p className="kicker">{uk ? 'Доступні для найму' : 'Available for hire'}</p>
      <div>{catalog.map(unit => draw(localizeUnit(unit), false))}</div>
      {remainingUnitIds.length > 0 && (
        <>
          <p className="kicker">
            {uk ? 'Складних перемог до відкриття' : 'Hard wins until next unlock'} · {victoriesUntilNextUnlock}
          </p>
          <div>{remainingUnitIds.map(id => draw(localizeUnit(getUnit(id)), true))}</div>
        </>
      )}
    </div>
  );
}

export function Profile({ lord, uk, onClose, onChoose, spend, run }) {
  const [tab, pick] = useState(0);
  const [inspected, inspect] = useState(null);
  const labels = uk ? ['Характеристики', 'Навичка', 'Військо'] : ['Attributes', 'Skill', 'Troops'];
  useEffect(() => {
    if (inspected) return;
    const exit = e => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', exit);
    return () => window.removeEventListener('keydown', exit);
  }, [onClose, inspected]);
  if (inspected) return <Codex initialUnit={inspected} lord={lord} uk={uk} onClose={() => inspect(null)} />;
  return (
    <article className="realm-surface profile" role="dialog" aria-modal="true" aria-label={t('lord.profile')}>
      <div className="profile-scene">
        <img alt={lord.name} src={lordArt(lord.id)} />
        <div>
          <p className="kicker">
            {t('lord.level')} {lord.level ?? 1}
          </p>
          <h2>{lord.name}</h2>
          {run && (
            <div className="level-strip">
              <Bar tone="xp" value={lord.experience} max={lord.experienceToNextLevel} />
              <b>
                {amount(lord.experience)} / {lord.experienceToNextLevel} XP
              </b>
            </div>
          )}
        </div>
      </div>
      <button className="r-icon profile-close" onClick={onClose} aria-label={t('lord.closeProfile')}>
        <Icon name="close" />
      </button>
      <div className="profile-sheet">
        <nav>
          {labels.map((name, i) => (
            <button aria-pressed={tab === i} onClick={() => pick(i)} key={name}>
              {name}
            </button>
          ))}
        </nav>
        <section key={tab} className="profile-page">
          {tab === 0 && <Training {...{ uk, lord, spend }} />}
          {tab === 1 && <Signature {...{ uk, lord }} />}
          {tab === 2 && <Roster {...{ uk, lord, run, inspect }} />}
        </section>
        <button className="r-gold" onClick={onChoose ?? onClose}>
          {onChoose ? t('faction.chooseLord') : uk ? 'Готово' : 'Done'}
          <Icon name="arrow" />
        </button>
      </div>
    </article>
  );
}
