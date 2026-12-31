/* eslint-disable react/prop-types */
import { useEffect, useState } from 'react';
import {
  createUnitInstance,
  formationHealthBonuses,
  getActionUsesPerBattle,
  getBattleLordStats,
  getRecruitmentCost,
  getUnit,
  getUnitExperienceCap
} from '@empire/game-core';
import { localizeUnit } from '../i18n';
import { Practice } from './Practice';
import { amount, roman, usesIngredients } from './art';
import { AbilityMark, Icon, Bar } from './Insignia';
import { Evolution } from './Evolution';
import { abilityValue, actionFormula, formulaValue, healthFormula } from './progression';
import { passiveText, targetText, term } from './combatCopy';

function Formula({ rule, stats, uk }) {
  if (!rule) return null;
  const { base = 0, lordStat, multiplier = 0, resultMultiplier = 1 } = rule;
  const value = stats[lordStat] ?? 0;
  return (
    <span className="ledger-formula">
      {resultMultiplier !== 1 && '('}
      {Number(base.toFixed(4))} + {Number(multiplier.toFixed(4))} × {term(lordStat, uk)} ({amount(value)})
      {resultMultiplier !== 1 && ') × ' + Number(resultMultiplier.toFixed(4))}
      {' = '}
      <b>{amount(formulaValue(rule, stats))}</b>
    </span>
  );
}

function Ability({ action, unit, stats, uk }) {
  const { name, effectKind, rangeType, targetRule, manaCost, ingredientCost, cooldown, maxActiveSummons } = action;
  const value = abilityValue(action, stats, unit);
  const uses = getActionUsesPerBattle(action, unit);
  const once = cooldown === 'once_per_battle';
  const costs = [
    manaCost && (uk ? 'Кристал ' : 'Crystal ') + manaCost,
    ingredientCost && (uk ? 'Інгредієнти ' : 'Ingredients ') + ingredientCost,
    action.ingredientAltCast && (uk ? 'Без тіла чи могили · інгредієнти ' : 'Without a body or grave · ingredients ') + action.ingredientAltCast.cost,
    maxActiveSummons && (uk ? 'Ліміт призову ' : 'Summon limit ') + maxActiveSummons,
    (uses || once) && (uk ? 'За бій ' : 'Per battle ') + (uses ?? 1),
    cooldown && !once && (uk ? 'Ходів до відновлення ' : 'Cooldown in turns ') + cooldown
  ].filter(Boolean);
  return (
    <div className="ledger-ability">
      <AbilityMark action={action} />
      <div>
        <h3>{name}</h3>
        <p>
          {term(effectKind, uk)} · {term(rangeType, uk)} · {targetText(targetRule, uk)}
        </p>
        {costs.length > 0 && <small>{costs.join(' · ')}</small>}
      </div>
      {value != null && <strong>{value}</strong>}
    </div>
  );
}

export function Codex({ initialUnit, lord, uk, member, onClose, enemy = false }) {
  const [page, change] = useState('details');
  const [viewed, view] = useState(initialUnit.id);
  const [active, select] = useState(viewed);
  const unit = viewed === initialUnit.id ? initialUnit : localizeUnit(getUnit(viewed));
  const { combat, gridFootprint } = unit;
  const stats = getBattleLordStats(lord);
  const fighter = createUnitInstance(unit, stats);
  const healthBonuses = formationHealthBonuses(unit);
  const own = member?.unitId === viewed ? member : null;
  const hp = own?.hp ?? fighter.maxHp;
  const exp = getUnitExperienceCap(unit);
  const title = enemy ? (uk ? 'Боєць противника' : 'Enemy soldier') : uk ? 'Деталі бійця' : 'Soldier details';
  const tree = () => {
    select(viewed);
    change('tree');
  };
  const fromTree = viewed !== initialUnit.id;
  const back = () => change('details');
  useEffect(() => {
    const escape = e => {
      if (e.key !== 'Escape') return;
      if (page === 'tree') change('details');
      else if (fromTree) {
        select(viewed);
        view(initialUnit.id);
        change('tree');
      } else onClose();
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [page, fromTree, viewed, initialUnit.id, onClose]);
  if (page === 'tree')
    return (
      <Evolution
        initialId={initialUnit.id}
        active={active}
        select={select}
        lord={lord}
        uk={uk}
        onBack={back}
        onClose={onClose}
        onOpenDetails={id => {
          view(id);
          back();
        }}
      />
    );
  return (
    <article
      className={'realm-surface annex codex ' + unit.faction}
      role="dialog"
      aria-modal="true"
      aria-label={title + ' · ' + unit.name}
    >
      <header className="annex-heading">
        {fromTree && (
          <button className="r-icon" onClick={tree} aria-label={uk ? 'Назад до дерева' : 'Back to tree'}>
            <Icon name="back" />
          </button>
        )}
        <h2>{title}</h2>
        <span>{lord.name}</span>
        <button
          className="r-icon"
          onClick={onClose}
          aria-label={uk ? 'Закрити деталі бійця' : 'Close soldier details'}
        >
          <Icon name="close" />
        </button>
      </header>
      <div className="codex-stage">
        <Practice unit={unit} uk={uk} key={viewed} />
        <button className="r-gold" onClick={tree}>
          <Icon name="tactic" />
          {uk ? 'Дерево розвитку' : 'Advancement tree'}
        </button>
      </div>
      <div className="codex-ledger" key={viewed}>
        <p className="kicker">
          {term(unit.role, uk)} · {uk ? 'Ранг' : 'Tier'} {roman(unit.tier)} · {gridFootprint.rows} ×{' '}
          {gridFootprint.columns}
        </p>
        <h2>{unit.name}</h2>
        <div className="ledger-values">
          <div>
            <small>HP</small>
            <b>
              <Icon name="heart" />
              {own ? amount(hp) + ' / ' : ''}
              {amount(fighter.maxHp)}
            </b>
          </div>
          <div>
            <small>{uk ? 'Швидкість' : 'Speed'}</small>
            <b>
              <Icon name="speed" />
              {combat.attackSpeed}
            </b>
          </div>
          <div>
            <small>{uk ? 'Лідерство' : 'Leadership'}</small>
            <b>
              <Icon name="crown" />
              {combat.leadershipCost}
            </b>
          </div>
          {!enemy && unit.tier === 1 && (
            <div>
              <small>{uk ? 'Найм' : 'Recruitment'}</small>
              <b>
                <Icon name={usesIngredients(unit) ? 'flask' : 'gold'} />
                {getRecruitmentCost(unit)}
              </b>
            </div>
          )}
        </div>
        {own && (
          <div className="ledger-member">
            <span>
              {!hp
                ? uk
                  ? 'Полеглий'
                  : 'Fallen'
                : own.position
                  ? uk
                    ? 'На полі'
                    : 'Deployed'
                  : uk
                    ? 'У резерві'
                    : 'In reserve'}
            </span>
            {exp > 0 ? (
              <>
                <Bar tone="xp" value={own.exp} max={exp} />
                <b>
                  {amount(own.exp)} / {exp} XP
                </b>
              </>
            ) : (
              <b>{uk ? 'Найвищий ранг' : 'Maximum tier'}</b>
            )}
          </div>
        )}
        <h3 className="kicker">{uk ? 'Уміння' : 'Abilities'}</h3>
        {combat.actions.map(action => (
          <Ability key={action.id} {...{ action, stats, unit, uk }} />
        ))}
        {(combat.passives?.length > 0 || healthBonuses.length > 0) && (
          <>
            <h3 className="kicker">{uk ? 'Пасивні здібності' : 'Passive abilities'}</h3>
            {healthBonuses.map(({ condition, percent }) => (
              <p className="ledger-passive" key={condition}>
                <Icon name="heart" />
                +{amount(percent * 100)}% HP{' '}
                {condition === 'is_own_backline'
                  ? (uk ? 'в останньому ряду, якщо попереду є союзник' : 'in the back row with an ally in front')
                  : (uk ? 'у першому зайнятому ряду' : 'in the frontmost occupied row')}
              </p>
            ))}
            {combat.passives?.map(p => (
              <p className="ledger-passive" key={p.id}>
                <Icon name="sun" />
                {passiveText(p, uk)}
              </p>
            ))}
          </>
        )}
        <details>
          <summary>
            {uk ? 'Звідки беруться характеристики' : 'How stats are calculated'} · {lord.name}
          </summary>
          <p>
            HP
            <Formula rule={healthFormula(stats, unit)} stats={stats} uk={uk} />
          </p>
          {combat.actions.map(action => {
            const rule = actionFormula(action, stats, unit);
            const summon = action.summon;
            if (summon)
              return (
                <div key={action.id}>
                  <p>
                    {action.name} · HP
                    <Formula rule={summon.hpFormula} stats={stats} uk={uk} />
                  </p>
                  {summon.attackFormula && (
                    <p>
                      {action.name} · {uk ? 'Атака' : 'Attack'}
                      <Formula rule={summon.attackFormula} stats={stats} uk={uk} />
                    </p>
                  )}
                </div>
              );
            return (
              rule && (
                <p key={action.id}>
                  {action.name}
                  <Formula rule={rule} stats={stats} uk={uk} />
                </p>
              )
            );
          })}
          <small>
            {uk
              ? 'Швидкість і вартість лідерства залежать від класу бійця. Для решти розрахунків узято поточні бойові параметри лорда.'
              : 'Speed and leadership cost come from the unit class. The other calculations use the lord’s current combat stats.'}
          </small>
        </details>
      </div>
    </article>
  );
}
