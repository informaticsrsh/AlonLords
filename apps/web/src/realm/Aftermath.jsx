/* eslint-disable react/prop-types */
import { useEffect, useRef, useState } from 'react';
import { BATTLE_TIME_LIMIT_SECONDS, getUnit, isRareTile } from '@empire/game-core';
import { localizePath, localizeUnit } from '../i18n';
import { AbilityMark, Bar, Face, Icon } from './Insignia';
import { battleDefinition, eventName } from './timeline';
import { term } from './combatCopy';
import { soldierName } from './deployment';
import { Reward } from './Marches';
import { companyExperience } from '../application/results';
import { amount, art, canHarvest } from './art';
import { tileName, tileArt } from './domain/content';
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
    for (const unit of army) {
      const definition = battleDefinition(unit, uk, army, side === 'ally' ? run.army : undefined);
      units.set(unit.id, { ...unit, side, definition });
    }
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
                    {event.isImmune && <> · {uk ? 'Імунітет' : 'Immune'} ({term(event.damageType, uk)})</>}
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
                        {unit.despawned
                          ? (uk ? 'Призов зник' : 'Summon vanished')
                          : `${amount(unit.hp)} / ${amount(unit.maxHp)} HP`}
                        {unit.hp === 0 && member?.hp > 0 && (
                          <> · {uk ? 'У таборі' : 'In camp'} {amount(member.hp)} HP</>
                        )}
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

function EarnedTiles({ tiles, uk }) {
  return (
    <div className="earned-tiles">
      <h3 className="gold-thread kicker">{uk ? 'Здобуті тайли' : 'Tiles earned'}</h3>
      <ul>
        {tiles.map((type, index) => (
          <li key={index} className={isRareTile(type) ? 'earned-rare' : undefined}
            title={isRareTile(type) ? (uk ? 'Рідкісна земля' : 'Rare land') : undefined}>
            <span>
              <img src={tileArt(type)} alt="" />
              {isRareTile(type) && <Icon name="jewel" />}
            </span>
            {tileName(type, uk)}
          </li>
        ))}
      </ul>
    </div>
  );
}

function DomainIncome({ income, uk }) {
  const gains = [
    ['gold', income.gold, uk ? 'Золото' : 'Gold'],
    ['wood', income.wood, uk ? 'Деревина' : 'Wood'],
    ['crown', income.xp, uk ? 'Досвід лорда' : 'Lord XP'],
    ['flask', income.ingredients, uk ? 'Інгредієнти' : 'Ingredients']
  ].filter(([, value]) => value > 0);
  if (!gains.length) return null;
  return (
    <div className="domain-income">
      <h3 className="kicker">{uk ? 'Дохід від володінь' : 'Domain income'}</h3>
      <ul>
        {gains.map(([icon, value, label]) => (
          <li key={icon}>
            <Icon name={icon} />
            {label} <b>+{amount(value)}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Aftermath({ uk, lastBattle: report, run, lord, go, proceed, replay, details, entry }) {
  useEffect(() => {
    sound('banner');
  }, []);
  const { victory, outcome, rounds, path, tileRewards, domainIncome } = report;
  const recovered = run.army.find(m => m.instanceId === run.exhaustionRecovery?.instanceId);
  const harvested = victory && canHarvest(lord) ? report.enemies.filter(unit => unit.hp === 0 && !unit.despawned).length : 0;
  const lastHits = report.events.slice(-5);
  const immuneDraw = outcome === 'draw' && lastHits.length === 5 &&
    lastHits.every(event => event.isImmune && event.targetId === lastHits[0].targetId && event.attackerId === lastHits[0].attackerId);
  const end = run.phase === 'game_over';
  const canVisitDomain = victory && !end;
  const replayLabel = uk ? 'Повтор бою' : 'Battle replay';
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
          {victory && tileRewards?.length > 0 ? (
            <EarnedTiles tiles={tileRewards} uk={uk} />
          ) : (
            <>
              <div className="gold-thread">
                <i />
              </div>
              {victory && path.reward?.type !== 'tiles' && <Reward reward={path.reward} uk={uk} />}
            </>
          )}
          {victory && domainIncome && <DomainIncome income={domainIncome} uk={uk} />}
          {harvested > 0 && (
            <p><Icon name="flask" /> {uk ? 'Інгредієнти за перемогу' : 'Victory ingredients'} +{harvested}</p>
          )}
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
              ({BATTLE_TIME_LIMIT_SECONDS} {uk ? 'с' : 's'})
            </p>
          )}
          {immuneDraw && (
            <p>{uk
              ? 'Останні удари зупинив імунітет. Змініть стрій або тип шкоди.'
              : 'Immunity blocked the final hits. Try a different formation or damage type.'}</p>
          )}
          {report.battleExperienceReward > 0 && (
            <p className="battle-xp">
              {victory && domainIncome && <span className="kicker">{uk ? 'Досвід за бій' : 'Battle XP'}</span>}
              <span>
                +{amount(report.battleExperienceReward)} XP · {lord.name}
              </span>
              {report.survivingUnitCount > 0 && (
                <span>
                  +{amount(companyExperience(report, run.army))} XP · {uk ? 'загін' : 'company'}
                </span>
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
              {soldierName(recovered, run.army)} ({amount(recovered.hp)} HP)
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
      <footer className={canVisitDomain ? 'march-actions victory-actions' : 'march-actions'}>
        <button className="r-quiet" aria-label={replayLabel} title={replayLabel} onClick={() => replay()}>
          <Icon name="replay" />
          <span>{replayLabel}</span>
        </button>
        {canVisitDomain ? (
          <>
            <button className="r-secondary" onClick={() => proceed()}>
              <Icon name="camp" />
              {uk ? 'До табору' : 'Continue to camp'}
            </button>
            <button className="r-gold" onClick={() => proceed('domain')}>
              {uk ? 'Володіння' : 'Domain'}
              <Icon name="arrow" />
            </button>
          </>
        ) : (
          <button className="r-gold" onClick={end ? () => go('faction') : () => proceed()}>
            {end ? (uk ? 'Новий похід' : 'New campaign') : uk ? 'Продовжити похід' : 'Continue campaign'}
            <Icon name="arrow" />
          </button>
        )}
      </footer>
    </section>
  );
}
