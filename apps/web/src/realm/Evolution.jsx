/* eslint-disable react/prop-types */
import { createUnitInstance, getBattleLordStats, getEvolutionRequirements } from '@empire/game-core';
import { localizeUnit } from '../i18n';
import { Practice } from './Practice';
import { amount, roman, usesIngredients } from './art';
import { Face, Icon } from './Insignia';
import { abilityValue, familyTree, lineage } from './progression';

function Branch({ node, path, current, active, select, uk }) {
  const unit = localizeUnit(node.unit);
  const self = node.id === current;
  return (
    <button
      className={'branch' + (path.includes(node.id) ? ' lit' : '') + (self ? ' mine' : '')}
      style={{ left: node.x + '%', top: node.y + '%' }}
      aria-label={unit.name}
      aria-pressed={active === node.id}
      onClick={() => select(node.id)}
    >
      <Face unit={unit} />
      <span>{unit.name}</span>
      {self && <small>{uk ? 'Поточна форма' : 'Current form'}</small>}
    </button>
  );
}

function Preview({ node, lord, uk, onOpenDetails }) {
  const unit = localizeUnit(node.unit);
  const stats = getBattleLordStats(lord);
  const { maxHp } = createUnitInstance(unit, stats);
  const cost = node.parent && getEvolutionRequirements(node.parent.unit);
  return (
    <aside className="tree-info">
      <div className="tree-soldier">
        <Practice unit={unit} uk={uk} key={unit.id} />
      </div>
      <div className="tree-stats" aria-live="polite">
        <p className="kicker">
          {uk ? 'Ранг' : 'Tier'} {roman(unit.tier)}
        </p>
        <h3>{unit.name}</h3>
        <div className="tree-base">
          <span title="HP">
            <Icon name="heart" />
            {amount(maxHp)}
          </span>
          <span title={uk ? 'Швидкість' : 'Speed'}>
            <Icon name="speed" />
            {unit.combat.attackSpeed}
          </span>
          <span title={uk ? 'Лідерство' : 'Leadership'}>
            <Icon name="crown" />
            {unit.combat.leadershipCost}
          </span>
        </div>
        <div className="tree-abilities">
          {unit.combat.actions.map(action => {
            const value = abilityValue(action, stats, unit);
            return (
              <p key={action.id}>
                {action.name} {value != null && <b>{value}</b>}
              </p>
            );
          })}
          {cost && (
            <p className="tree-cost">
              {uk ? 'Розвиток' : 'Promotion'} · {cost.experience} XP
              <Icon name={usesIngredients(node.parent.unit) ? 'flask' : 'gold'} />
              {cost.gold}
            </p>
          )}
        </div>
      </div>
      <button className="r-gold" onClick={() => onOpenDetails(unit.id)}>
        <Icon name="book" />
        {uk ? 'Деталі' : 'Details'}
      </button>
    </aside>
  );
}

export function Evolution({ initialId, active, select, lord, uk, onBack, onClose, onOpenDetails }) {
  const { nodes, columns } = familyTree(initialId);
  const path = lineage(active);
  const chosen = nodes.find(node => node.id === active);
  const title = uk ? 'Дерево розвитку' : 'Advancement tree';
  return (
    <article className="realm-surface annex tree" role="dialog" aria-modal="true" aria-label={title}>
      <header className="annex-heading">
        <button className="r-icon" onClick={onBack} aria-label={uk ? 'Назад до бійця' : 'Back to soldier'}>
          <Icon name="back" />
        </button>
        <h2>{title}</h2>
        <span>{lord.name}</span>
        <button
          className="r-icon"
          onClick={onClose}
          aria-label={uk ? 'Закрити дерево розвитку' : 'Close advancement tree'}
        >
          <Icon name="close" />
        </button>
      </header>
      <div className="tree-field">
        <div className="tree-ranks">
          {Array.from({ length: columns }, (_, i) => (
            <span key={i}>{roman(i + 1)}</span>
          ))}
        </div>
        <div className="tree-map">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {nodes.map(({ id, x, y, parent }) => {
              if (!parent) return null;
              const mid = (parent.x + x) / 2;
              return (
                <path
                  key={id}
                  className={path.includes(id) ? 'lit' : ''}
                  d={`M${parent.x},${parent.y} C${mid},${parent.y} ${mid},${y} ${x},${y}`}
                />
              );
            })}
          </svg>
          {nodes.map(node => (
            <Branch
              key={node.id}
              node={node}
              active={active}
              select={select}
              path={path}
              current={initialId}
              uk={uk}
            />
          ))}
        </div>
      </div>
      <Preview node={chosen} lord={lord} uk={uk} onOpenDetails={onOpenDetails} />
    </article>
  );
}
