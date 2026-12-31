/* eslint-disable react/prop-types */
import { useEffect, useMemo, useState } from 'react';
import { domainRecipes, getRouteScouts, getUnit, isRareTile } from '@empire/game-core';
import { scoutLabel, tileArt, tileName } from './domain/content';
import { trackedPlan } from './domain/strategy';
import { planNeeds } from './domain/guide';
import { localizeUnit } from '../i18n';
import { Face, Icon, LordFace, ScoutPortrait } from './Insignia';
import { actorArt, lordArt, roman } from './art';
import { useDeploymentDrag } from './useDeploymentDrag';
import { deploymentAnchor, soldierDefinition } from './deployment';
import './route-rewards.css';

export function Formation({
  uk,
  run,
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
      const name = unit ? nameOf(unit, run.army) : uk ? 'Порожня клітинка' : 'Empty slot';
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
                  <b>{nameOf(item, run.army)}</b>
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

function tileCount(count, uk) {
  return uk ? `${count} випадкові тайли` : `${count} random tiles`;
}

function ScoutedTile({ type }) {
  return <span className={'scouted-tile' + (isRareTile(type) ? ' rare-spoil' : '')}>
    <img src={tileArt(type)} alt="" />
    {isRareTile(type) && <Icon name="jewel" />}
  </span>;
}

function SealedTiles({ count, uk, known, goal }) {
  const hidden = count - (known ? 1 : 0);
  return (
    <span className="r-reward sealed-tiles">
      <span className="route-spoils" aria-hidden="true">
        {known && <ScoutedTile type={known} />}
        {Array.from({ length: hidden }, (_, i) => (
          <svg key={i} viewBox="0 0 36 40">
            <path d="M18 1 34 10.5v19L18 39 2 29.5v-19Z" fill="#0a1627" stroke="currentColor" strokeWidth="2" />
            <path d="M18 5 31 12.5v15L18 35 5 27.5v-15Z" fill="#1e364b" stroke="#ac8957" />
            <path d="m9 15 18 10M9 25l18-10" stroke="#87bad4" />
            <path d="m18 8 3 9 8 3-8 3-3 9-3-9-8-3 8-3Z" fill="currentColor" />
            <path d="m18 16 2 4-2 4-2-4Z" fill="#182134" />
          </svg>
        ))}
      </span>
      {known ? <span className="scout-caption">
        <small className={goal ? 'for-recipe' : isRareTile(known) ? 'rare-caption' : ''}>{goal
          ? (uk ? 'Для мети · ' : 'For goal · ') + tileName(goal, uk)
          : isRareTile(known) ? uk ? 'Рідкісна земля' : 'Rare land' : uk ? 'За перемогу' : 'On victory'}</small>
        {scoutLabel(known, count, uk)}
      </span> : tileCount(count, uk)}
    </span>
  );
}

export function Reward({ reward, uk, known, goal }) {
  if (!reward) return null;
  if (reward.type === 'tiles') return <SealedTiles count={reward.amount} uk={uk} known={known} goal={goal} />;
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

export function Marches({ run, uk, paths, enemyFor, canBattle, setView, startBattle, lord, prefs, browse, domainGuide }) {
  const [id, pick] = useState(paths[0].id);
  const leads = getRouteScouts(run);
  const needs = useMemo(() => {
    const plan = trackedPlan(run.domain, domainRecipes(run.lordId), domainGuide);
    return plan ? planNeeds(run.domain, plan) : {};
  }, [run.domain, run.lordId, domainGuide]);
  const current = paths.find(p => p.id === id);
  const showRisk = id === 'risky' || run.lives === 1;
  const consequence = run.lives === 1
    ? (uk ? 'Поразка завершить похід' : 'Defeat ends the campaign')
    : (uk ? 'За поразку −1 життя' : 'Defeat costs 1 life');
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
            title={scouts.get(path.id).lord.name + ' · ' + tileName(leads[path.id], uk)}
            aria-pressed={id === path.id}
            style={{ left: routes[path.id].x + '%', top: routes[path.id].y + '%' }}
          >
            <span>
              <LordFace lord={scouts.get(path.id).lord} />
              <ScoutedTile type={leads[path.id]} />
              {needs[leads[path.id]] && <span className="scouted-goal" role="img"
                aria-label={(uk ? 'Для мети · ' : 'For goal · ') + tileName(run.domain.goal, uk)}><Icon name="focus" /></span>}
            </span>
            <b>
              {path.name}
              <small>
                {uk ? 'Загроза' : 'Threat'} {roman(path.threat)}
                {path.reward?.type === 'tiles' && (
                  <span className="route-tile-count" role="img" aria-label={(isRareTile(leads[path.id]) ? (uk ? 'Рідкісна земля · ' : 'Rare land · ') : '') + scoutLabel(leads[path.id], path.reward.amount, uk)}>
                    {path.reward.amount}
                  </span>
                )}
              </small>
              {isRareTile(leads[path.id]) && <span className="route-rare-name" aria-hidden="true">
                {tileName(leads[path.id], uk)}
              </span>}
            </b>
          </button>
        ))}
      </div>
      <div className="route-brief">
        <div key={id} className="scouting">
          <div>
            <p className={'kicker' + (showRisk ? ' route-risk' : '')}>
              <span>{army.label} · {uk ? 'Загроза' : 'Threat'} {roman(current.threat)}</span>
              {showRisk && <span id="route-consequence" role="status"><Icon name="heart" />{consequence}</span>}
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
                unit={soldierDefinition(unit, army.units)}
                uk={uk}
                lord={army.lord}
                browse={browse}
                enemy
              />
            ))}
          </div>
        </div>
        <div className="route-choice">
          <Reward reward={current.reward} uk={uk} known={leads[id]} goal={needs[leads[id]] && run.domain.goal} />
          <button className="r-gold" disabled={!canBattle} onClick={() => startBattle(current)}
            aria-describedby={showRisk ? 'route-consequence' : undefined}>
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
