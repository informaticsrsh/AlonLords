/* eslint-disable react/prop-types */
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { canRecallTile, domainOptions, domainRecipes, getLord, isRareTile } from '@empire/game-core';
import { translate } from '../../i18n';
import { Icon } from '../Insignia';
import { tileArt, tileName } from './content';
import { guideRecipe, planNeeds } from './guide';
import { findObstruction, frontierPlan } from './strategy';
import { hexagon, outline, recipeGain } from './map';
import './book.css';

function factionIcon(faction) {
  if (!faction) return 'domain';
  return faction === 'empire' ? 'sun' : 'skull';
}

function factionName(faction, uk) {
  if (!faction) return uk ? 'Загальний рецепт' : 'General recipe';
  return translate(uk ? 'uk' : 'en', `faction.${faction}.name`);
}

function assess(domain, recipe, recipes) {
  const steps = guideRecipe(domain, recipe, recipes);
  if (!steps?.length) {
    return { state: 'blocked', canRecall: Object.keys(domain.cells).some(key => canRecallTile(domain, key)) };
  }
  // A prerequisite and its upgrade can refer to the same plots.
  const missing = Object.entries(planNeeds(domain, steps));
  const total = missing.reduce((sum, [, count]) => sum + count, 0);
  return { state: total ? 'missing' : 'stock', total, missing, before: steps.slice(0, -1) };
}

function useCatalogue(domain, lordId, initialId) {
  const catalogue = useMemo(() => {
    const recipes = domainRecipes(lordId);
    const known = new Map();
    for (const { recipe } of domainOptions(domain, lordId)) {
      known.set(recipe.id, { state: 'ready', count: (known.get(recipe.id)?.count ?? 0) + 1 });
    }
    const first = recipes.find(r => r.id === initialId) ?? recipes.find(r => known.has(r.id)) ?? recipes[0];
    if (!known.has(first.id)) known.set(first.id, assess(domain, first, recipes));
    return { recipes, first, known };
  }, [domain, lordId, initialId]);
  const [completed, setCompleted] = useState(null);

  // Yield between searches for the other cards. Changing pages never restarts this work.
  useEffect(() => {
    const { recipes, known } = catalogue;
    const pending = recipes.filter(r => !known.has(r.id));
    if (!pending.length) return;
    const results = new Map(known);
    let timer;
    const next = () => {
      const recipe = pending.shift();
      results.set(recipe.id, assess(domain, recipe, recipes));
      if (pending.length) timer = window.setTimeout(next, 0);
      else setCompleted({ catalogue, results });
    };
    timer = window.setTimeout(next, 0);
    return () => window.clearTimeout(timer);
  }, [catalogue, domain]);
  return { ...catalogue, plans: completed?.catalogue === catalogue ? completed.results : catalogue.known };
}

function availability(plan, uk) {
  switch (plan?.state) {
    case 'ready': return uk ? 'Готово' : 'Ready';
    case 'stock': return uk ? 'Із запасу' : 'In stock';
    case 'missing': return (uk ? 'Бракує ' : 'Missing ') + plan.total;
    case 'blocked': return uk ? 'Немає місця' : 'No space';
    default: return uk ? 'Пошук…' : 'Checking…';
  }
}

function PlanStatus({ plan, uk, obstruction, expand, future, recipe }) {
  const { state, count, before, missing } = plan;
  const rare = recipe.inputs.filter(isRareTile);
  return (
    <div className="book-status" data-state={state} role="status" aria-atomic="true">
      {rare.length > 0 && <div className="book-rarity">
        <Icon name="crystal" /> {uk ? 'Рідкісні землі' : 'Rare lands'} · {tileList(rare, uk)}
        {missing?.some(([type]) => isRareTile(type)) && <div>{uk
          ? 'Кожна п’ята перемога гарантує вибір із трьох земель на шляхах.'
          : 'Every fifth win offers a choice of three rare lands on the routes.'}</div>}
      </div>}
      {before?.length > 0 && <div className="book-before">
        {uk ? 'Спершу' : 'First'} · {before.map(step => tileName(step.recipe.id, uk)).join(' → ')}
      </div>}
      {state === 'ready' && <div><Icon name="check" /> {uk ? 'Готових варіантів на карті' : 'Ready on the map'} · {count}</div>}
      {state === 'stock' && <div>{uk ? 'Запасу вистачить на весь план' : 'You have all tiles for this plan'}</div>}
      {state === 'missing' && <div className="book-needs">
        <strong>{uk ? 'До цілі бракує' : 'Still needed'}</strong>
        {missing.map(([type, amount]) => <span key={type} className={isRareTile(type) ? 'book-rare' : undefined}>
          {tileName(type, uk)} × {amount}
        </span>)}
      </div>}
      {obstruction && <>
        <strong>{uk ? 'Достатньо звільнити одну ділянку' : 'Free one plot to make space'}</strong>
        {obstruction.missing > 0 && <div>
          {uk ? 'Після повернення ще бракуватиме тайлів' : 'Tiles still needed after recall'} · {obstruction.missing}
        </div>}
      </>}
      {future?.key && <strong>{uk ? 'Після розширення треба звільнити одну ділянку.' :
        'After expanding, return one tile to stock.'}</strong>}
      {state === 'blocked' && !obstruction && !future && <>
        <strong>{uk ? 'Для цієї схеми немає місця' : 'No space for this layout'}</strong>
        {expand && <div>{uk ? 'Самого наступного кільця не вистачить.' : 'One more ring alone will not be enough.'}</div>}
        <div>{plan.canRecall
          ? uk ? 'Спробуйте повернути в запас незакріплені землі, зберігши зв’язок із резиденцією.' :
            'Try returning unbound tiles to stock while keeping all lands connected to the keep.'
          : uk ? 'Жодну землю не можна повернути в запас.' : 'No tiles can be returned to stock.'}</div>
        {!plan.canRecall && <div>{uk ? 'Виберіть інший рецепт.' : 'Choose another recipe.'}</div>}
      </>}
      {future && !future.key && !obstruction && <strong>{uk ? 'На новому кільці є місце для цього плану.' :
        'This layout fits on the next ring.'}</strong>}
    </div>
  );
}

function tileList(types, uk) {
  return [...new Set(types)].map(type => {
    const count = types.filter(t => t === type).length;
    return tileName(type, uk) + (count > 1 ? ` × ${count}` : '');
  }).join(' + ');
}

// Same 100 × 75 center spacing as the map, with each diagram centered on the origin.
const triangle = [[0, -37.5], [-50, 37.5], [50, 37.5]];
const mergedTriangle = outline([
  { q: 0, r: 0, x: 0, y: -37.5 },
  { q: -1, r: 1, x: -50, y: 37.5 },
  { q: 0, r: 1, x: 50, y: 37.5 }
]);
const line = [[0, 0], [-100, 0], [100, 0]];
const otherNeighbors = [[-50, -75], [50, -75], [-50, 75], [50, 75]];

function Layout({ recipe, after, uk }) {
  const clip = useId();
  const complex = recipe.kind === 'complex';
  const types = after ? recipe.outputs : recipe.inputs;
  const positions = complex ? triangle : line;
  const combined = complex && after;
  const outlines = combined ? <path d={mergedTriangle} /> : positions.map(([x, y], i) => (
    <polygon key={i} points={hexagon} transform={`translate(${x} ${y})`} />
  ));
  return (
    <figure>
      <div className="book-label">{after ? (uk ? 'Після створення' : 'After building') : (uk ? 'Розташування' : 'Layout')}</div>
      <svg className="book-hexes" viewBox={complex ? '-110 -110 220 220' : '-156 -156 312 312'} aria-hidden="true">
        <defs>
          <clipPath id={clip}>{combined ? outlines : <polygon points={hexagon} />}</clipPath>
        </defs>
        {!complex && otherNeighbors.map(([x, y]) => (
          <polygon key={`${x},${y}`} points={hexagon} transform={`translate(${x} ${y})`}
            fill="#95cafa0b" stroke="#a8ceef66" strokeWidth="1.5" strokeDasharray="6 5" />
        ))}
        {combined ? (
          <image href={tileArt(types[0])} x="-102" y="-102" width="204" height="204" clipPath={`url(#${clip})`} />
        ) : positions.map(([x, y], i) => (
          <g key={i} transform={`translate(${x} ${y})`}>
            <image href={tileArt(types[i])} x="-50" y="-50" width="100" height="100"
              clipPath={`url(#${clip})`} />
          </g>
        ))}
        <g fill="none" stroke="#081222" strokeWidth="5">{outlines}</g>
        <g fill="none" stroke={complex ? 'var(--gold)' : '#b4cde0'} strokeWidth="1.8">{outlines}</g>
        {!complex && <polygon points={hexagon} fill="none" stroke="var(--gold)" strokeWidth="4" />}
      </svg>
      <figcaption>
        {combined ? (
          <strong>{tileName(types[0], uk)} · {types.length} {uk ? 'гекси' : 'hexes'}</strong>
        ) : complex ? tileList(types, uk) : (
          <>
            <strong>{uk ? 'Центр' : 'Center'} · {tileName(types[0], uk)}</strong>
            {tileList(types.slice(1), uk)}
          </>
        )}
      </figcaption>
    </figure>
  );
}

function IncomeChange({ recipe, uk, multiStep }) {
  const resources = [
    ['gold', 'gold', uk ? 'Золото' : 'Gold'],
    ['wood', 'wood', uk ? 'Деревина' : 'Wood'],
    ['xp', 'crown', uk ? 'Досвід лорда' : 'Lord XP'],
    ['ingredients', 'flask', uk ? 'Інгредієнти' : 'Ingredients']
  ];
  const change = recipeGain(recipe);
  return (
    <section className="book-income">
      <h4 className="book-label">{multiStep
        ? uk ? 'Приріст за перемогу · останній крок' : 'Gain per victory · final step'
        : uk ? 'Зміна доходу за перемогу' : 'Income change per victory'}</h4>
      <ul>
        {resources.map(([key, icon, label]) => {
          const delta = change[key];
          return delta !== 0 && (
            <li key={key}>
              <Icon name={icon} />
              {label} <b>{delta > 0 && '+'}{delta}</b>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const instructions = {
  complex: [
    'Складіть трикутник так, щоб кожна земля межувала з обома іншими. Комплекс залишиться назавжди.',
    'Form a triangle with each tile touching both others. All three permanently merge into one complex.'
  ],
  specialize: [
    'Два сусідні з поселенням ліси стануть лісництвами. Їх не можна забрати, а видобуток деревини зберігається.',
    'Two forests on any two sides of the village become forestry. They can no longer return to stock or count as forests.'
  ],
  transform: [
    'Зміниться центр. Два його сусіди з будь-яких боків залишаться на карті й підійдуть для інших комбінацій.',
    'Only the center changes. Neighbors on any two sides can still be used in other recipes but cannot return to stock.'
  ]
};

const pageSize = 9;

export function RecipeBook({ run, uk, close, choose, initialId, inspect, clearGoal, expand, initialFilter = 'all' }) {
  const { recipes, first, plans } = useCatalogue(run.domain, run.lordId, initialId);
  const [selected, select] = useState(first.id);
  const [filter, setFilter] = useState(initialFilter);
  const filters = [
    ['all', uk ? 'Усі' : 'All', recipes],
    ['general', uk ? 'Загальні' : 'General', recipes.filter(r => !r.faction)],
    ['faction', uk ? 'Фракції' : 'Faction', recipes.filter(r => r.faction)],
    ['rare', uk ? 'Рідкісні' : 'Rare', recipes.filter(r => r.inputs.some(isRareTile))],
    ['ready', uk ? 'Готові' : 'Ready', recipes.filter(r => plans.get(r.id)?.state === 'ready')]
  ];
  const results = filters.find(([id]) => id === filter)[2];
  const visible = results.length ? results : recipes;
  const recipe = visible.find(r => r.id === selected) ?? visible[0];
  const plan = useMemo(() => plans.get(recipe.id) ?? assess(run.domain, recipe, recipes), [plans, run.domain, recipe, recipes]);
  const obstruction = useMemo(() => plan.state === 'blocked' && plan.canRecall
    ? findObstruction(run, recipe, recipes) : null, [run, recipe, recipes, plan.state, plan.canRecall]);
  const future = useMemo(() => {
    if (plan.state !== 'blocked' || !expand) return null;
    const next = frontierPlan(run, recipe, recipes);
    // Don't ask the player to buy land and recall a tile when a recall alone works.
    return obstruction && next?.key ? null : next;
  }, [run, recipe, recipes, plan.state, expand, obstruction]);
  const index = visible.indexOf(recipe);
  const page = Math.floor(index / pageSize);
  const pages = Math.ceil(visible.length / pageSize);
  const scroll = useRef(null);
  const details = useRef(null);
  const current = useRef(null);
  const moveFocus = useRef(false);
  const title = uk ? 'Книга комбінацій' : 'Recipe book';
  const step = direction => select(visible[(index + direction + visible.length) % visible.length].id);
  const turn = direction => select(visible[((page + direction + pages) % pages) * pageSize].id);
  const navigate = event => {
    const grid = window.getComputedStyle(event.currentTarget).display === 'grid';
    const target = {
      ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: visible.length - 1,
      PageUp: Math.max(0, index - pageSize), PageDown: Math.min(visible.length - 1, index + pageSize),
      ...(grid && { ArrowUp: Math.max(0, index - 3), ArrowDown: Math.min(visible.length - 1, index + 3) })
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    const next = (target + visible.length) % visible.length;
    if (next === index) return;
    moveFocus.current = true;
    select(visible[next].id);
  };

  useLayoutEffect(() => {
    scroll.current.scrollTop = 0;
    details.current.scrollTop = 0;
  }, [filter, recipe.id]);

  // Center the active thumbnail in the phone carousel without scrolling the whole dialog.
  useLayoutEffect(() => {
    const item = current.current;
    const strip = item.parentElement;
    if (moveFocus.current) {
      item.focus();
      moveFocus.current = false;
    }
    const center = () => { strip.scrollLeft = item.offsetLeft + (item.offsetWidth - strip.clientWidth) / 2; };
    center();
    window.addEventListener('resize', center);
    return () => window.removeEventListener('resize', center);
  }, [recipe.id, filter]);

  return (
    <div className={'recipe-book' + (getLord(run.lordId).primaryFaction === 'necropolis' ? ' undead' : '')} role="dialog" aria-modal="true" aria-label={title}>
      <header className="book-heading">
        <Icon name="book" />
        <h2>{title}</h2>
        <button className="r-icon" onClick={close} aria-label={uk ? 'Закрити' : 'Close'}>
          <Icon name="close" />
        </button>
        <div className="book-filters" role="group" aria-label={uk ? 'Фільтр рецептів' : 'Recipe filter'}>
          {filters.map(([id, label, items]) => (
            <button key={id} aria-pressed={filter === id} disabled={!items.length}
              aria-label={label + ' · ' + items.length} onClick={() => {
                setFilter(id);
                if (!items.includes(recipe)) select(items[0].id);
              }}>
              {label}<span>{items.length}</span>
            </button>
          ))}
        </div>
      </header>
      <div className="book-scroll" ref={scroll}>
        <div className="book-spread">
          <div className="book-catalogue">
            <div className="book-index" role="toolbar" onKeyDown={navigate} aria-label={uk ? 'Рецепти лорда' : 'Lord’s recipes'}>
              {visible.map((r, position) => {
                const rare = r.inputs.some(isRareTile);
                const preview = recipe === r ? plan : plans.get(r.id);
                const status = availability(preview, uk);
                return <button key={r.id} aria-pressed={recipe === r} ref={recipe === r ? current : null}
                  data-page={Math.floor(position / pageSize) === page ? 'current' : 'other'}
                  data-state={preview?.state} tabIndex={recipe === r ? 0 : -1}
                  onClick={() => select(r.id)}
                  aria-label={[tileName(r.id, uk), factionName(r.faction, uk),
                    rare && (uk ? 'Рідкісні землі' : 'Rare lands'), status].filter(Boolean).join(' · ')}>
                  <img src={tileArt(r.id)} alt="" draggable="false" />
                  {r.faction && <Icon name={factionIcon(r.faction)} />}
                  {rare && <Icon name="crystal" />}
                  <span>{tileName(r.id, uk)}<small>{preview?.state === 'ready' && <Icon name="check" />}{status}</small></span>
                </button>;
              })}
            </div>
            {pages > 1 && <div className="book-pages">
              <button className="r-icon" onClick={() => turn(-1)} aria-label={uk ? 'Попередня сторінка' : 'Previous page'}>
                <Icon name="back" />
              </button>
              <span>{uk ? 'Сторінка' : 'Page'} {page + 1} / {pages}</span>
              <button className="r-icon" onClick={() => turn(1)} aria-label={uk ? 'Наступна сторінка' : 'Next page'}>
                <Icon name="arrow" />
              </button>
            </div>}
          </div>
          <section className="book-page">
            <div className="book-details" ref={details}>
              <div className="book-turn">
                <button className="r-icon" disabled={visible.length < 2} onClick={() => step(-1)} aria-label={uk ? 'Попередній рецепт' : 'Previous recipe'}>
                  <Icon name="back" />
                </button>
                <div aria-live="polite" aria-atomic="true">
                  <div className="book-label">
                    <Icon name={factionIcon(recipe.faction)} />
                    {factionName(recipe.faction, uk)} · {index + 1} / {visible.length}
                  </div>
                  <h3>{tileName(recipe.id, uk)}</h3>
                </div>
                <button className="r-icon" disabled={visible.length < 2} onClick={() => step(1)} aria-label={uk ? 'Наступний рецепт' : 'Next recipe'}>
                  <Icon name="arrow" />
                </button>
              </div>
              <div className="book-diagram">
                <Layout recipe={recipe} uk={uk} />
                <Icon name="arrow" />
                <Layout recipe={recipe} uk={uk} after />
              </div>
              <p>{instructions[recipe.kind][uk ? 0 : 1]}</p>
              <IncomeChange recipe={recipe} uk={uk} multiStep={plan.before?.length > 0} />
              <PlanStatus {...{ plan, uk, obstruction, expand, future, recipe }} />
            </div>
            {plan.state === 'blocked' && <div className="book-actions">
              {obstruction && <button className="r-gold" onClick={() => inspect(obstruction)}>
                <Icon name="focus" />
                {uk ? 'Показати ділянку' : 'Locate plot'}
              </button>}
              {future && <button className={obstruction ? 'r-secondary' : 'r-gold'}
                onClick={() => expand(recipe.id, filter, future.key ? future : null)}>
                <Icon name="expand" />
                {uk ? 'Розширити володіння' : 'Expand domain'}
              </button>}
              {run.domain.goal === recipe.id &&
                <button className="r-quiet" onClick={clearGoal}>{uk ? 'Зняти мету' : 'Clear goal'}</button>}
              {!future && !obstruction && run.domain.goal !== recipe.id &&
                <button className="r-secondary" onClick={close}>
                  <Icon name="map" />{uk ? 'До карти' : 'Back to map'}
                </button>}
            </div>}
            {plan.state !== 'blocked' && <button className="r-gold" onClick={() => choose(recipe.id)}>
              <Icon name="map" />
              {uk ? 'Показати на карті' : 'Show on map'}
            </button>}
          </section>
        </div>
      </div>
    </div>
  );
}
