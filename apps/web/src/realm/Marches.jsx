/* eslint-disable react/prop-types */
import { useEffect, useMemo, useState } from 'react';
import { getUnit } from '@empire/game-core';
import { localizeUnit } from '../i18n';
import { Face, Icon, LordFace, ScoutPortrait } from './Insignia';
import { actorArt, lordArt, roman } from './art';
import { useDeploymentDrag } from './useDeploymentDrag';
import { deploymentAnchor } from './deployment';

export function Formation({
  uk,
  t,
  grid,
  selected,
  select,
  notice,
  ready,
  placedAt,
  place,
  withdraw,
  inspect,
  nameOf,
  canBattle,
  setView,
  deployed
}) {
  const { rows, columns } = grid;
  const { dragging, preview, handlers } = useDeploymentDrag({ grid, ready, select, place });
  const front = uk ? 'Фронт' : 'Front',
    rear = uk ? 'Тил' : 'Rear';
  const reserve = uk ? 'Резерв' : 'Reserve';
  const depth = selected ? getUnit(selected.unitId).gridFootprint.rows : 1;
  const positionName = (row, col) => `${row === 0 ? front : rear} ${row + 1} · ${col + 1}`;
  useEffect(() => {
    if (!selected && ready.length) select((ready.find(m => !m.position) ?? ready[0]).instanceId);
  }, [selected, ready, select]);
  const cells = [];
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++) {
      const spot = placedAt(row, column);
      const unit = spot && ready.find(item => item.instanceId === spot.unit.id);
      if (spot && (spot.position.row !== row || spot.position.column !== column)) continue;
      const span = spot?.unit.gridFootprint.rows ?? 1;
      const stacked =
        span > 1 &&
        column > 0 &&
        grid.placements.some(p => p.position.column === column - 1 && p.unit.gridFootprint.rows > 1);
      const target = !unit && deploymentAnchor(grid, selected, row, column);
      const shift = target ? row - target.row - (depth - 1) / 2 : 0;
      const name = unit ? nameOf(unit, ready) : uk ? 'Порожня клітинка' : 'Empty slot';
      const active = unit && selected?.instanceId === unit.instanceId;
      const label = positionName(row, column) + (span > 1 ? ' · ' + span + ' × 1' : '');
      const click = () => {
        if (unit) select(unit.instanceId);
        else place(target?.row ?? row, column);
      };
      cells.push(
        <button
          key={label}
          className={`field-cell ${unit ? 'occupied' : ''} ${active ? 'chosen' : ''} ${!unit && !target ? 'blocked' : ''} ${span > 1 ? 'wide' : ''} ${stacked ? 'stacked' : ''}`}
          data-lane={column}
          data-rank={row}
          data-soldier={unit?.instanceId}
          style={{ gridColumn: `${rows - row - span + 1} / span ${span}`, gridRow: column + 1 }}
          aria-label={`${label} · ${name}`}
          title={`${label} · ${name}`}
          onClick={click}
        >
          <span className="plinth">{!unit && <Icon name="plus" />}</span>
          {unit && <img className="field-body" src={actorArt(unit.unitId)} alt="" draggable="false" />}
          {target && (
            <img
              className="field-body proposed"
              src={actorArt(selected.unitId)}
              alt=""
              style={{ left: (0.5 + shift) * 100 + '%' }}
              draggable="false"
            />
          )}
          {unit && <small>{name}</small>}
        </button>
      );
    }
  return (
    <section className={dragging ? 'muster moving' : 'muster'} {...handlers}>
      <img ref={preview} className="drag-soldier" draggable="false" alt="" />
      <div className="muster-select">
        <p className="kicker">
          {t('campaign.deployment')} · {deployed.length}/{ready.length}
        </p>
        <h2>{uk ? 'Бойовий стрій' : 'Formation'}</h2>
        <p>
          {depth > 1
            ? uk
              ? 'Потрібні два місця в одному ряду. Оберіть будь-яке з них.'
              : 'Choose either of two adjacent spaces in the same lane.'
            : uk
              ? 'Перетягніть бійця або оберіть його й вільну позицію.'
              : 'Drag a soldier or select them and an open spot.'}
        </p>
        <div className="muster-list">
          {ready.map(item => {
            const unit = localizeUnit(getUnit(item.unitId));
            return (
              <button
                key={item.instanceId}
                data-soldier={item.instanceId}
                aria-pressed={item.instanceId === selected?.instanceId}
                onClick={() => select(item.instanceId)}
              >
                <Face unit={unit} />
                <span>
                  <b>{nameOf(item, ready)}</b>
                  <small>{item.position ? positionName(item.position.row, item.position.column) : reserve}</small>
                </span>
                <span>
                  <Icon name="crown" />
                  {unit.combat.leadershipCost}
                </span>
              </button>
            );
          })}
        </div>
        {selected && (
          <div className="muster-commands">
            <button className="r-secondary" onClick={() => inspect(selected)}>
              {uk ? 'Деталі' : 'Details'}
            </button>
            {selected.position && (
              <button className="r-secondary" onClick={() => withdraw(selected.instanceId)}>
                {uk ? 'В резерв' : 'To reserve'}
              </button>
            )}
          </div>
        )}
      </div>
      <div className="muster-field">
        <header>
          <span>{rear}</span>
          <span>
            {grid.rows} × {grid.columns}
          </span>
          <span>
            {front} <Icon name="arrow" />
          </span>
        </header>
        <div
          className={columns >= 3 ? 'field-board crowded' : 'field-board'}
          role="group"
          aria-label={uk ? 'Тактичне поле' : 'Tactical field'}
          style={{ '--lanes': columns, '--ranks': rows }}
        >
          {cells}
        </div>
        {notice && (
          <div role="status" className="field-notice">
            {notice}
          </div>
        )}
      </div>
      <footer className="march-actions">
        <button className="r-quiet" onClick={() => setView('hub')}>
          <Icon name="back" />
          {uk ? 'Гарнізон' : 'Garrison'}
        </button>
        <button className="r-gold" disabled={!canBattle} onClick={() => setView('paths')}>
          {uk ? 'Обрати шлях' : 'Choose route'}
          <Icon name="map" />
        </button>
      </footer>
    </section>
  );
}

const routes = {
  safe: { x: 16, y: 44, d: 'M54 79 Q54 66 43 66 T26 58 T16 44' },
  rich: { x: 54, y: 28, d: 'M54 79 Q45 65 53 54 T52 40 T54 28' },
  risky: { x: 86, y: 33, d: 'M54 79 Q57 67 68 64 T82 50 T86 33' }
};
export function Reward({ reward, uk }) {
  if (!reward) return null;
  const [icon, label] = {
    gold: ['gold', uk ? 'золота' : 'gold'],
    lord_experience: ['crown', uk ? 'досвіду лорда' : 'lord XP'],
    skill_points: ['crystal', uk ? 'очк. навичок' : 'skill points'],
    mines: ['mine', uk ? 'рудн.' : 'mine']
  }[reward.type] ?? ['flag', reward.type];
  return (
    <span className="r-reward">
      <Icon name={icon} />+{reward.amount} {label}
    </span>
  );
}

export function Marches({ uk, paths, enemyFor, canBattle, setView, startBattle, lord, prefs, browse }) {
  const [id, pick] = useState(paths[0].id);
  const current = paths.find(p => p.id === id);
  const scouts = useMemo(() => new Map(paths.map(path => [path.id, enemyFor(path)])), [paths, enemyFor]);
  const army = scouts.get(id);
  useEffect(() => {
    const images = army.units.map(u => actorArt(u.unitId));
    if (prefs.duel && !prefs.reduced) images.push(lordArt(lord.id), lordArt(army.lord.id));
    for (const src of images) {
      const img = new window.Image();
      img.src = src;
    }
  }, [army, lord.id, prefs.duel, prefs.reduced]);
  return (
    <section className="marches">
      <div className="march-map">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {paths.map(path => (
            <path key={path.id} d={routes[path.id].d} className={path.id === id ? 'active' : ''} />
          ))}
        </svg>
        <div className="pin-camp">
          <Icon name="camp" />
        </div>
        {paths.map(path => (
          <button
            key={path.id}
            className={`map-pin ${path.id}`}
            onClick={() => pick(path.id)}
            title={scouts.get(path.id).lord.name}
            aria-pressed={id === path.id}
            style={{ left: routes[path.id].x + '%', top: routes[path.id].y + '%' }}
          >
            <span>
              <LordFace lord={scouts.get(path.id).lord} />
            </span>
            <b>
              {path.name}
              <small>
                {uk ? 'Загроза' : 'Threat'} {roman(path.threat)}
              </small>
            </b>
          </button>
        ))}
      </div>
      <div className="route-brief">
        <div key={id} className="scouting">
          <div>
            <p className="kicker">
              {army.label} · {uk ? 'Загроза' : 'Threat'} {roman(current.threat)}
            </p>
            <h2>{current.name}</h2>
            <p>
              {army.lord.name} · {uk ? 'Рів.' : 'Lv.'} {army.lord.level}
            </p>
            <p className="army-info">
              <Icon name="sword" />
              {army.lord.battlePower}
              <Icon name="heart" />
              {army.lord.vitality}
              <Icon name="crown" />
              {army.leadershipUsed}/{army.leadershipBudget}
            </p>
          </div>
          <div className="enemy-scouts">
            {army.units.map(unit => (
              <ScoutPortrait
                key={unit.id}
                unit={localizeUnit(getUnit(unit.unitId))}
                uk={uk}
                lord={army.lord}
                browse={browse}
                enemy
              />
            ))}
          </div>
        </div>
        <div className="route-choice">
          <Reward reward={current.reward} uk={uk} />
          <button className="r-gold" disabled={!canBattle} onClick={() => startBattle(current)}>
            <Icon name="army" />
            {uk ? 'Розпочати бій' : 'Begin battle'}
          </button>
          <button className="r-quiet" onClick={() => setView('opponents')}>
            <Icon name="back" />
            {uk ? 'До розстановки' : 'Formation'}
          </button>
        </div>
      </div>
    </section>
  );
}
