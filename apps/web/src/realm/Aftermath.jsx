/* eslint-disable react/prop-types */
import { useEffect, useRef, useState } from 'react';
import { BATTLE_TIME_LIMIT_SECONDS, getUnit } from '@empire/game-core';
import { localizePath, localizeUnit } from '../i18n';
import { AbilityMark, Bar, Face, Icon } from './Insignia';
import { definition, eventName } from './timeline';
import { Reward } from './Marches';
import { companyExperience } from '../application/results';
import { amount, art } from './art';
import { sound } from './world';

function Record({ report, uk, run, lord, replay, entry }) {
  const [log, show] = useState(entry != null);
  const current = useRef(null);
  useEffect(() => {
    if (entry == null || !log || !current.current) return;
    current.current.focus({ preventScroll: true });
    current.current.scrollIntoView({ block: 'nearest' });
  }, [entry, log]);
  const units = new Map();
  for (const [side, army] of [
    ['ally', report.allies],
    ['enemy', report.enemies]
  ]) {
    for (const unit of army) units.set(unit.id, { ...unit, side, definition: definition(unit, uk) });
  }
  return (
    <section className="chronicle">
      <header>
        <button aria-pressed={!log} onClick={() => show(false)}>
          {uk ? 'Стан війська' : 'Armies'}
        </button>
        <button aria-pressed={log} onClick={() => show(true)}>
          {uk ? 'Журнал бою' : 'Battle log'} · {report.events.length}
        </button>
      </header>
      {log ? (
        <ol>
          {report.events.map((event, index) => {
            const actor = units.get(event.attackerId ?? event.unitId ?? event.sourceId);
            const target = units.get(event.targetId ?? event.summonId);
            const action = actor?.definition.combat?.actions.find(item => item.id === event.actionId);
            const hasHealth = Number.isFinite(event.hpBefore) && Number.isFinite(event.hpAfter);
            const value =
              hasHealth && (event.type === 'damage' || event.type === 'attack')
                ? Math.max(0, event.hpBefore - event.hpAfter)
                : (event.amount ?? event.damage ?? event.value);
            const hint = uk ? 'Переглянути момент' : 'View this moment';
            const active = entry === index;
            return (
              <li key={index}>
                <button
                  className="review-event"
                  ref={active ? current : null}
                  aria-current={active || undefined}
                  onClick={() => replay(index)}
                  title={hint}
                >
                  <small>{event.round}</small>
                  {action && <AbilityMark action={action} />}
                  <span>
                    {actor && (
                      <>
                        <em className={actor.side}>{actor.definition.name}</em> ·{' '}
                      </>
                    )}
                    <b>{eventName(event, actor, uk)}</b>
                    {target && (
                      <>
                        {' '}
                        → <em className={target.side}>{target.definition.name}</em>
                      </>
                    )}
                    {event.isCritical && ' ✦'} {event.isEvaded && (uk ? 'Ухил' : 'Evade')}
                    {event.guardianId && (
                      <>
                        {' '}
                        · {uk ? 'Захист' : 'Guard'} {units.get(event.guardianId)?.definition.name} −
                        {amount(event.redirectedDamage)}
                      </>
                    )}
                  </span>
                  {value != null && <b>{amount(value)}</b>}
                  <Icon name="play" />
                </button>
              </li>
            );
          })}
        </ol>
      ) : (
        <div className="outcome-units">
          {[report.allies, report.enemies].map((side, i) => (
            <div key={i}>
              <h3>{(uk ? ['Ваш загін', 'Противник'] : ['Your company', 'Enemy'])[i]}</h3>
              {side.map(unit => {
                const item = units.get(unit.id);
                const member = run.army.find(m => m.instanceId === unit.id);
                return (
                  <div key={unit.id} className={unit.hp > 0 ? '' : 'fallen'}>
                    <Face unit={item.definition} />
                    <span>
                      <b>{item.definition.name}</b>
                      <Bar value={unit.hp} max={unit.maxHp} />
                      <small>
                        {amount(unit.hp)} / {amount(unit.maxHp)} HP
                        {member && (
                          <>
                            {' '}
                            · {amount(report.unitExperienceBefore?.[unit.id] ?? member.exp)} → {amount(member.exp)}{' '}
                            XP
                          </>
                        )}
                      </small>
                    </span>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}
      <footer>
        <span>
          <Icon name="crown" />
          {lord.name} · {uk ? 'Рів.' : 'Lv.'} {report.lordLevelBefore} → {lord.level} ·{' '}
          {amount(report.lordExperienceBefore)} → {amount(lord.experience)} XP
        </span>
        <span>
          <Icon name="sun" />
          {report.faith} / 100 <Icon name="crystal" />
          {amount(report.crystal.mana)} / {report.crystal.manaMax}
        </span>
      </footer>
    </section>
  );
}

export function Aftermath({ uk, lastBattle: report, run, lord, go, proceed, replay, details, entry }) {
  useEffect(() => {
    sound('banner');
  }, []);
  const { victory, outcome, rounds, path } = report;
  const recovered = run.army.find(m => m.instanceId === run.exhaustionRecovery?.instanceId);
  const end = run.phase === 'game_over';
  return (
    <section className={`aftermath ${outcome}`}>
      <div className="result-scroll">
        <div className="result-focus">
          <img className="result-seal" src={art('crest-' + (end ? 'over' : outcome))} alt="" />
          <p className="kicker">
            {localizePath(path).name} · {uk ? 'Раундів' : 'Rounds'} {rounds}
          </p>
          <h1>
            {
              (uk
                ? { victory: 'Перемога', defeat: 'Поразка', draw: 'Нічия' }
                : { victory: 'Victory', defeat: 'Defeat', draw: 'Draw' })[outcome]
            }
          </h1>
          <div className="gold-thread">
            <i />
          </div>
          {victory && <Reward reward={path.reward} uk={uk} />}
          {outcome === 'defeat' && (
            <p>
              <Icon name="heart" /> −1 · {uk ? 'Залишилось життів' : 'Lives left'} {run.lives}
            </p>
          )}
          {outcome === 'draw' && (
            <p>
              {uk
                ? 'Ліміт часу. Без втрати життя й нагороди за шлях.'
                : 'Time limit. No life lost or route reward.'}{' '}
              ({BATTLE_TIME_LIMIT_SECONDS} s)
            </p>
          )}
          {report.battleExperienceReward > 0 && (
            <p>
              +{amount(report.battleExperienceReward)} XP · {lord.name}
              {report.survivingUnitCount > 0 && (
                <>
                  <br />+{amount(companyExperience(report, run.army))} XP · {uk ? 'загін' : 'company'}
                </>
              )}
            </p>
          )}
          {lord.level > report.lordLevelBefore && (
            <p className="rank-up">
              <Icon name="crown" /> {uk ? 'Новий рівень' : 'Level up'} · {lord.level}
            </p>
          )}
          {victory && run.lastUnlockedUnitId && (
            <p>
              {uk ? 'Відкрито' : 'Unlocked'} · {localizeUnit(getUnit(run.lastUnlockedUnitId)).name}
            </p>
          )}
          {recovered && (
            <p className="recovery">
              {uk ? 'Лазарет повернув бійця в резерв' : 'The infirmary restored a reserve soldier'} ·{' '}
              {localizeUnit(getUnit(recovered.unitId)).name} ({recovered.hp} HP)
            </p>
          )}
          {end && <p>{uk ? 'Похід завершено' : 'Campaign ended'}</p>}
          <button className="r-quiet" onClick={details}>
            <Icon name="book" />
            {uk ? 'Профіль лорда' : 'Lord profile'}
          </button>
        </div>
        <Record report={report} uk={uk} lord={lord} run={run} replay={replay} entry={entry} />
      </div>
      <footer className="march-actions">
        <button className="r-quiet" onClick={() => replay()}>
          <Icon name="replay" />
          {uk ? 'Повтор бою' : 'Battle replay'}
        </button>
        <button className="r-gold" onClick={end ? () => go('faction') : proceed}>
          {end ? (uk ? 'Новий похід' : 'New campaign') : uk ? 'Продовжити похід' : 'Continue campaign'}
          <Icon name="arrow" />
        </button>
      </footer>
    </section>
  );
}
