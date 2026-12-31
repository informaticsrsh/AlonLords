/* eslint-disable react/prop-types */
import { useEffect, useState } from 'react';
import {
  RARE_TILES,
  createUnitInstance,
  discardDeadUnit,
  evolveUnit,
  getBattleLordStats,
  getEvolutionRequirements,
  getRecoveryCost,
  getRecruitmentCost,
  getUnit,
  getUnitExperienceCap,
  healUnit,
  recruitUnit,
  reviveUnit
} from '@empire/game-core';
import { localizeUnit } from '../i18n';
import { AbilityMark, Bar, Face, Icon } from './Insignia';
import { Practice } from './Practice';
import { amount, art, canHarvest, roman, usesIngredients } from './art';
import { abilityValue } from './progression';
import { sound } from './world';

function Cost({ unit, value }) {
  return (
    <span className="cost">
      <Icon name={usesIngredients(unit) ? 'flask' : 'gold'} />
      {value}
    </span>
  );
}

function Company({ run, uk, lord, member, pick, nameOf, unlocks, ready }) {
  return (
    <section className="company">
      <header>
        <h2>{uk ? 'Гарнізон' : 'Garrison'}</h2>
        <b>
          {ready.length} / {run.army.length}
        </b>
      </header>
      <div className="company-roll">
        {!run.army.length && (
          <div className="no-company">
            <Icon name="camp" />
            <h3>{uk ? 'Зберіть загін' : 'Raise a company'}</h3>
            <p>
              {uk
                ? 'Оберіть бійця внизу й найміть його до війська.'
                : 'Choose a recruit below and hire them into your company.'}
            </p>
          </div>
        )}
        {run.army.map(item => {
          const unit = localizeUnit(getUnit(item.unitId));
          const max = createUnitInstance(unit, getBattleLordStats(lord)).maxHp;
          const hp = item.hp ?? max;
          const cap = getUnitExperienceCap(unit);
          return (
            <button
              key={item.instanceId}
              aria-pressed={member?.instanceId === item.instanceId}
              onClick={() => pick(item.instanceId)}
              className={hp ? '' : 'fallen'}
            >
              <Face unit={unit} />
              <span>
                <b>{nameOf(item, run.army)}</b>
                <Bar value={hp} max={max} />
                <small>
                  {amount(hp)}/{amount(max)} HP{' '}
                  {cap > 0 && (
                    <>
                      {' '}
                      · {amount(item.exp)}/{cap} XP
                    </>
                  )}
                </small>
              </span>
              <Icon name={!hp ? 'skull' : cap && cap <= item.exp ? 'plus' : item.position ? 'flag' : 'camp'} />
            </button>
          );
        })}
      </div>
      <footer>
        <Icon name="flag" />
        <span>
          {unlocks.remainingUnitIds.length
            ? uk
              ? 'Складних перемог до відкриття бійця'
              : 'Hard wins to unlock a recruit'
            : uk
              ? 'Усіх бійців відкрито'
              : 'All recruits unlocked'}
        </span>
        {unlocks.remainingUnitIds.length > 0 && <strong>{unlocks.victoriesUntilNextUnlock}</strong>}
      </footer>
    </section>
  );
}

function Review({
  unit,
  member,
  lord,
  run,
  uk,
  inspect,
  tactics,
  setRun,
  pick,
  backToRecruit,
  selectedName,
  ready,
  notify
}) {
  const [confirm, setConfirm] = useState(false);
  const stats = getBattleLordStats(lord);
  const { maxHp } = createUnitInstance(unit, stats);
  const hp = member?.hp ?? maxHp;
  const healCost = getRecoveryCost(run, member, maxHp);
  const cap = getUnitExperienceCap(unit);
  const cost = getRecruitmentCost(unit);
  const budget = usesIngredients(unit) ? run.necromancyIngredients : run.gold;
  const upgrade = getEvolutionRequirements(unit);
  const actions = unit.combat.actions;
  const role =
    (uk
      ? { melee: 'Ближній бій', ranged: 'Дальній бій', caster: 'Заклинач' }
      : { melee: 'Melee', ranged: 'Ranged', caster: 'Caster' })[unit.role] ?? unit.role;
  const buy = () => {
    if (setRun(current => recruitUnit(current, unit.id))) sound('coin');
  };
  const evolve = id => {
    if (setRun(current => evolveUnit(current, member.instanceId, id))) {
      sound('magic');
      notify({ ...member, unitId: id, kind: 'promotion' });
    }
  };
  const restore = () => {
    if (setRun(current => (hp ? healUnit : reviveUnit)(current, member.instanceId, maxHp))) {
      sound('magic');
      notify({ ...member, kind: hp ? 'healed' : 'revived' });
    }
  };
  return (
    <section className="recruit-review">
      <div className="review-copy">
        <div className="review-kind">
          <p className="kicker">
            {member
              ? member.position
                ? uk
                  ? 'На полі'
                  : 'Deployed'
                : hp
                  ? uk
                    ? 'У резерві'
                    : 'In reserve'
                  : uk
                    ? 'Полеглий'
                    : 'Fallen'
              : uk
                ? 'Найм війська'
                : 'Recruitment'}
          </p>
          {member && (
            <button className="r-icon" onClick={backToRecruit} aria-label={uk ? 'До найму' : 'Back to recruits'}>
              <Icon name="close" />
            </button>
          )}
        </div>
        <h2>{selectedName}</h2>
        <p className="role">
          {role} <span>◆</span> {uk ? 'Ранг' : 'Tier'} {roman(unit.tier)}
        </p>
        <div className="recruit-numbers">
          <span>
            <Icon name="heart" />
            <b>
              {amount(hp)}
              {member && '/' + amount(maxHp)}
            </b>
            <small>HP</small>
          </span>
          <span>
            <Icon name="speed" />
            <b>{unit.combat.attackSpeed}</b>
            <small>{uk ? 'Швидкість' : 'Speed'}</small>
          </span>
          <span>
            <Icon name="crown" />
            <b>{unit.combat.leadershipCost}</b>
            <small>{uk ? 'Лідерство' : 'Leadership'}</small>
          </span>
        </div>
        {member && cap > 0 && (
          <div className="r-xp">
            <Bar value={member.exp} max={cap} tone="xp" />
            {amount(member.exp)}/{cap} XP
          </div>
        )}
        <div className="r-abilities">
          {actions.map(action => {
            const value = abilityValue(action, stats, unit);
            return (
              <div key={action.id}>
                <AbilityMark action={action} />
                <span>{action.name}</span>
                {value != null && <b>{value}</b>}
              </div>
            );
          })}
        </div>
        {member &&
          hp > 0 &&
          upgrade &&
          unit.combat.evolutions.map(id => {
            const target = localizeUnit(getUnit(id));
            const resource = usesIngredients(unit) ? (uk ? 'Інгредієнти' : 'Ingredients') : uk ? 'Золото' : 'Gold';
            const requirement =
              target.name +
              ' · ' +
              upgrade.experience +
              ' XP · ' +
              (uk ? 'Лідерство' : 'Leadership') +
              ' ' +
              target.combat.leadershipCost +
              ' · ' +
              resource +
              ' ' +
              upgrade.gold;
            return (
              <button
                key={id}
                className="r-upgrade"
                title={requirement}
                aria-label={requirement}
                disabled={member.exp < upgrade.experience || budget < upgrade.gold}
                onClick={() => evolve(id)}
              >
                <Face unit={target} />
                <span>
                  {target.name}
                  <small>
                    {upgrade.experience} XP <Icon name="crown" />
                    {target.combat.leadershipCost}
                  </small>
                </span>
                <Cost unit={unit} value={upgrade.gold} />
              </button>
            );
          })}
      </div>
      <div className="review-actions">
        <button className="r-secondary" onClick={() => inspect(member, unit)}>
          <Icon name="book" />
          {uk ? 'Деталі' : 'Details'}
        </button>
        {!member && (
          <button className={ready.length ? 'r-secondary' : 'r-gold'} disabled={budget < cost} onClick={buy}>
            {uk ? 'Найняти' : 'Recruit'}
            <Cost unit={unit} value={cost} />
          </button>
        )}
        {member && (
          <button className="r-secondary" onClick={() => tactics(member.instanceId)}>
            <Icon name="tactic" />
            {uk ? 'Тактика' : 'Tactics'}
          </button>
        )}
        {member && hp < maxHp && (
          <button className="r-secondary remedy" disabled={run.gold < healCost} onClick={restore}>
            {hp ? (uk ? 'Лікувати' : 'Heal') : uk ? 'Воскресити' : 'Revive'}{' '}
            <span className="cost">
              <Icon name="gold" />
              {healCost}
            </span>
          </button>
        )}
        {member && hp === 0 && (
          <button
            className="r-quiet danger"
            onClick={() => {
              if (!confirm) return setConfirm(true);
              if (setRun(current => discardDeadUnit(current, member.instanceId))) pick(null);
            }}
          >
            {confirm ? (
              uk ? (
                'Підтвердити'
              ) : (
                'Confirm'
              )
            ) : canHarvest(lord) ? (
              <>
                {uk ? 'Поховати' : 'Bury'} +{3 ** unit.tier}
                <Icon name="flask" />
              </>
            ) : uk ? (
              'Видалити'
            ) : (
              'Discard'
            )}
          </button>
        )}
      </div>
    </section>
  );
}

export function Camp(props) {
  const { catalog, run, uk, setView, ready, nameOf } = props;
  const stockCount = Object.values(run.domain.stock).reduce((sum, count) => sum + count, 0);
  const rareCount = RARE_TILES.reduce((sum, tile) => sum + run.domain.stock[tile], 0);
  const stockLabel = (uk ? 'Тайлів у запасі · ' : 'Tiles in stock · ') + stockCount +
    (rareCount ? (uk ? ', із них рідкісних · ' : ', including rare · ') + rareCount : '');
  const [page, setPage] = useState(0);
  const [id, choose] = useState('');
  const [memberId, pick] = useState(null);
  const [rosterOpen, setRosterOpen] = useState(false);
  const [hired, setHired] = useState(null);
  const [count, remember] = useState(run.army.length);
  const recruit = catalog.find(entry => entry.id === id) ?? catalog[0];
  const member = run.army.find(item => item.instanceId === memberId);
  const unit = member ? localizeUnit(getUnit(member.unitId)) : recruit;
  const size = 4;
  const pages = Math.ceil(catalog.length / size);
  const select = id => {
    pick(null);
    choose(id);
    setRosterOpen(false);
  };
  const changePage = offset => {
    const n = (page + offset + pages) % pages;
    setPage(n);
    select(catalog[n * size].id);
  };
  useEffect(() => {
    if (run.army.length !== count) {
      if (run.army.length > count) setHired({ ...run.army.at(-1), kind: '' });
      remember(run.army.length);
    }
  }, [run.army, count]);
  useEffect(() => {
    if (!hired) return;
    const timer = window.setTimeout(() => setHired(null), 1850);
    return () => window.clearTimeout(timer);
  }, [hired]);
  return (
    <section className={`camp ${rosterOpen ? 'roster-open' : ''}`}>
      <div className="dais" key={'stage-' + unit.id}>
        <i />
        {hired?.unitId === unit.id && (
          <span
            aria-hidden="true"
            key={hired.instanceId + hired.kind}
            className={'acclaim ' + (hired.kind ?? 'recruit')}
          />
        )}
        <Practice uk={uk} unit={unit} fallen={member?.hp === 0} />
      </div>
      <button className="roster-toggle r-secondary" onClick={() => setRosterOpen(!rosterOpen)}>
        <Icon name="shield" />
        {rosterOpen ? (uk ? 'До бійця' : 'Soldier') : uk ? 'Гарнізон' : 'Garrison'} · {run.army.length}
      </button>
      <Company
        {...props}
        member={member}
        pick={id => {
          pick(id);
          setRosterOpen(false);
        }}
      />
      <Review
        key={'review-' + (member?.instanceId ?? unit.id) + '-' + unit.id}
        {...props}
        notify={setHired}
        unit={unit}
        member={member}
        pick={pick}
        selectedName={member ? nameOf(member, run.army) : unit.name}
        backToRecruit={() => pick(null)}
      />
      {hired && (
        <div role="status" key={hired.instanceId + hired.kind} className="hired">
          <Icon name={hired.kind === 'promotion' ? 'crown' : hired.kind ? 'plus' : 'shield'} />
          {nameOf(hired, run.army)} ·{' '}
          {{
            promotion: uk ? 'Новий ранг · У резерві' : 'Promoted · In reserve',
            healed: uk ? 'Здоров’я відновлено' : 'Fully healed',
            revived: uk ? 'Знову в строю' : 'Revived'
          }[hired.kind] ?? (uk ? 'У гарнізоні' : 'Recruited')}
        </div>
      )}
      <footer className="camp-footer">
        <div className="catalog">
          <span className="kicker">{uk ? 'Найм війська' : 'Recruitment'}</span>
          {pages > 1 && (
            <button
              className="r-icon"
              onClick={() => changePage(-1)}
              aria-label={uk ? 'Попередні бійці' : 'Previous recruits'}
            >
              <Icon name="back" />
            </button>
          )}
          {catalog.slice(page * size, page * size + size).map(u => (
            <button
              key={u.id}
              aria-label={u.name}
              title={u.name}
              aria-pressed={!member && u.id === recruit.id}
              onClick={() => select(u.id)}
            >
              <Face unit={u} />
              <Cost unit={u} value={getRecruitmentCost(u)} />
            </button>
          ))}
          {pages > 1 && (
            <button
              className="r-icon"
              onClick={() => changePage(1)}
              aria-label={uk ? 'Наступні бійці' : 'Next recruits'}
            >
              <Icon name="arrow" />
            </button>
          )}
        </div>
        <button className={'r-secondary holdings-link' + (rareCount ? ' holds-rare' : '')} title={stockLabel} onClick={() => setView('domain')}>
          <img src={art('domain/wild')} alt="" />
          <Icon name={rareCount ? 'jewel' : 'domain'} />
          {uk ? 'Володіння' : 'Domain'}
          <span title={stockLabel} aria-label={stockLabel}>{stockCount}</span>
        </button>
        <button
          className={ready.length ? 'r-gold' : 'r-secondary'}
          disabled={!ready.length}
          onClick={() => setView('opponents')}
        >
          {uk ? 'Розстановка' : 'Deploy'}
          <Icon name="arrow" />
        </button>
      </footer>
    </section>
  );
}
