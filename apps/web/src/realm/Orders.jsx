/* eslint-disable react/prop-types */
import { useEffect, useState } from 'react';
import { createDefaultTactics } from '@empire/game-core';
import {
  actionConditionKind,
  actionPriorityOrder,
  actionRuleFor,
  canConfigureTargetsFor,
  movePriorityItem,
  targetPriorityOrder
} from '../application/tactics';
import { actorArt } from './art';
import { AbilityMark, Icon } from './Insignia';
import { targetText, term } from './combatCopy';

function Rank({ label, action, index, items, onMove, uk, children }) {
  return (
    <li>
      <div className="order-row">
        <b>{index + 1}</b>
        {action && <AbilityMark action={action} />}
        <h3>{label}</h3>
        {[-1, 1].map(direction => {
          const up = direction < 0;
          const text = up ? (uk ? 'Підняти' : 'Raise') : uk ? 'Опустити' : 'Lower';
          return (
            <button
              key={direction}
              className="r-icon"
              disabled={up ? index === 0 : index === items.length - 1}
              aria-label={text + ' ' + label}
              onClick={() => onMove(movePriorityItem(items, items[index], direction))}
            >
              <Icon name="arrow" />
            </button>
          );
        })}
      </div>
      {children}
    </li>
  );
}

function Rules({ uk, action, rule, onEdit }) {
  const type = actionConditionKind(action);
  const healthKey = type === 'allyHealth' ? 'healthThreshold' : 'enemyHealthThreshold';
  const text = (ua, en) => (uk ? ua : en);
  const select = (key, label, options) => (
    <label className="order-select">
      {label}
      <select value={rule[key]} onChange={e => onEdit({ [key]: e.target.value })}>
        {Object.entries(options).map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
  const number = (key, label, percent = false) => (
    <label>
      {label}
      {percent ? ' %' : ''}
      <input
        type="number"
        min={percent ? 1 : 0}
        max={percent ? 100 : undefined}
        value={rule[key]}
        onChange={e =>
          onEdit({
            [key]: percent
              ? Math.max(1, Math.min(100, Number(e.target.value)))
              : Math.max(0, Number(e.target.value))
          })
        }
      />
    </label>
  );
  const ignore = text('Не враховувати', 'Ignore');
  return (
    <div className="order-body">
      <p>
        {term(action.effectKind, uk)} · {targetText(action.targetRule, uk)}
        {action.cooldown &&
          ' · ' +
            (action.cooldown === 'once_per_battle'
              ? text('Раз за бій', 'Once per battle')
              : text('Відновлення ', 'Cooldown ') + action.cooldown)}
      </p>
      <div className="order-rules">
        {['allyHealth', 'enemyHealth'].includes(type) && (
          <>
            {select(
              type,
              type === 'allyHealth'
                ? text('Стан союзників', 'Allied health')
                : text('Стан ворогів', 'Enemy health'),
              {
                any: ignore,
                any_below: text('Хоча б один має HP не вище', 'Someone at or below'),
                all_above: text('Усі мають HP не нижче', 'Everyone at or above')
              }
            )}
            {rule[type] !== 'any' && number(healthKey, text('Поріг HP', 'HP threshold'), true)}
          </>
        )}
        {type === 'effect' &&
          select('effectState', text('Ефект на цілі', 'Effect on target'), {
            missing: text('Тільки якщо ще не діє', 'If missing'),
            any: ignore
          })}
        {select('crystal', text('Заряд кристала', 'Crystal charge'), {
          enough: text('Достатньо для вміння', 'Enough to cast'),
          at_least: text('Не нижче', 'At least'),
          at_most: text('Не вище', 'At most')
        })}
        {rule.crystal !== 'enough' && number('crystalValue', text('Поріг заряду', 'Charge threshold'))}
        {!!(action.ingredientCost || action.ingredientAltCast) && (
          <>
            {select('ingredient', action.ingredientAltCast
              ? text('Інгредієнти без могили', 'Ingredients if no grave')
              : text('Інгредієнти', 'Ingredients'), {
              auto: text('Автоматично', 'Automatic'),
              disabled: text('Не витрачати', 'Do not spend')
            })}
            {rule.ingredient !== 'disabled' && number('ingredientReserve', text('Резерв', 'Reserve'))}
            {action.effectKind === 'heal' &&
              rule.ingredient === 'auto' &&
              number('ingredientHealthThreshold', text('HP для авто', 'Auto-use HP'), true)}
          </>
        )}
      </div>
    </div>
  );
}

export function Orders({ member, unit, uk, onClose, onChange }) {
  const [tab, pick] = useState('skills');
  const sections = ['skills', ...['enemy', 'ally'].filter(side => canConfigureTargetsFor(unit, side))];
  const skills = tab === 'skills';
  const priorities = skills ? actionPriorityOrder(member, unit) : targetPriorityOrder(member, tab);
  const labels = uk
    ? { skills: 'Уміння', enemy: 'Вороги', ally: 'Союзники' }
    : { skills: 'Abilities', enemy: 'Enemies', ally: 'Allies' };
  const title = uk ? 'Тактика' : 'Tactics';
  const patch = changes => onChange({ ...member.tactics, ...changes });
  const move = items =>
    patch(
      skills ? { actionPriority: items } : { targetPriority: { ...member.tactics?.targetPriority, [tab]: items } }
    );
  useEffect(() => {
    const exit = e => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', exit);
    return () => window.removeEventListener('keydown', exit);
  }, [onClose]);
  return (
    <article
      className="realm-surface annex orders"
      role="dialog"
      aria-modal="true"
      aria-label={title + ' · ' + unit.name}
    >
      <header className="annex-heading">
        <h2>
          {title} · {unit.name}
        </h2>
        <button className="r-icon" onClick={onClose} aria-label={uk ? 'Закрити тактику' : 'Close tactics'}>
          <Icon name="close" />
        </button>
      </header>
      <div className="orders-stage">
        <img src={actorArt(unit.id)} draggable="false" alt="" />
      </div>
      <section className="orders-book">
        <nav>
          {sections.map(id => (
            <button key={id} aria-pressed={tab === id} onClick={() => pick(id)}>
              {labels[id]}
            </button>
          ))}
        </nav>
        <div className="orders-scroll" key={tab}>
          <p>
            {skills
              ? uk
                ? 'На початку ходу боєць застосовує перше доступне вміння, умови якого виконані.'
                : 'Each turn, the first available ability that meets its conditions is used.'
              : uk
                ? 'Зміна черги замінює власний вибір цілей для всіх відповідних умінь.'
                : 'Reordering targets overrides the default selection for all applicable abilities.'}
          </p>
          <ol>
            {priorities.map((id, index) => {
              const action = skills && unit.combat.actions.find(a => a.id === id);
              const rule = action && actionRuleFor(member, action);
              return (
                <Rank
                  key={id}
                  action={action}
                  label={skills ? action.name : term(id, uk)}
                  items={priorities}
                  index={index}
                  onMove={move}
                  uk={uk}
                >
                  {action && (
                    <Rules
                      {...{ action, rule, uk }}
                      onEdit={value =>
                        patch({ actionRules: { ...member.tactics?.actionRules, [id]: { ...rule, ...value } } })
                      }
                    />
                  )}
                </Rank>
              );
            })}
          </ol>
        </div>
        <footer>
          <button className="r-quiet" onClick={() => onChange(createDefaultTactics(unit))}>
            {uk ? 'Відновити типові умови' : 'Restore defaults'}
          </button>
          <button className="r-gold" onClick={onClose}>
            {uk ? 'Готово' : 'Done'}
          </button>
        </footer>
      </section>
    </article>
  );
}
