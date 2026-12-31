/* eslint-disable react/prop-types */
import { useEffect, useMemo, useState } from 'react';
import {
  BASE_TILES, COMMON_TILES, MAX_DOMAIN_RADIUS, RARE_TILES, activateRecipe, canRecallTile, domainCapacity, domainOptions, domainRadius,
  domainRecipes, domainYield, expansionOffer, getRouteScouts, isRareTile,
  keepCost, keepOrder, placeTile, recallTile, trackRecipe
} from '@empire/game-core';
import { Icon } from '../Insignia';
import { sound } from '../world';
import { tileArt, tileName } from './content';
import { DomainMap } from './DomainMap';
import { DomainPanel, Income } from './DomainPanel';
import { finishingMoves, recipeGain } from './map';
import { guideRecipe, previewStep } from './guide';
import { openingChoices, placementFocus, relatedOptions, sameLayout, trackedPlan } from './strategy';

function firstChoice(domain, choices, spoils) {
  // After battle, focus the new loot and keep the comparison one tap away.
  if (choices.length && !domain.victories) return { opening: true };
  const available = type => domain.stock[type] > 0;
  const type = spoils?.find(t => isRareTile(t) && available(t)) ?? spoils?.find(available) ?? BASE_TILES.find(available);
  if (Object.keys(domain.cells).length === domainCapacity(domain) && domainRadius(domain) < MAX_DOMAIN_RADIUS) return { expansion: true };
  return type && Object.keys(domain.cells).length < domainCapacity(domain) ? { type } : { key: '0,0' };
}

function Stock({ uk, stock, spoils, selected, select }) {
  const rarePage = isRareTile(selected);
  const other = rarePage ? COMMON_TILES : RARE_TILES;
  const switchPage = () => {
    const first = other.find(t => stock[t] > 0 && spoils?.includes(t)) ?? other.find(t => stock[t] > 0);
    // Never leave a tile from the hidden page armed for a placement.
    select(first ? { type: first } : rarePage ? { key: '0,0' } : { discover: RARE_TILES[0] });
  };
  const label = rarePage ? uk ? 'Звичайні' : 'Common' : uk ? 'Рідкісні' : 'Rare';
  const total = other.reduce((sum, item) => sum + stock[item], 0);
  const group = uk ? 'Запас тайлів' : 'Tile stock';
  return <div className={'land-stock' + (rarePage ? ' rare-page' : '')} role="group" aria-label={group}>
    {BASE_TILES.map(item => {
      const rare = isRareTile(item);
      const title = tileName(item, uk) + ' · ' + stock[item] + (rare ? (uk ? ' · Рідкісна земля' : ' · Rare land') : '');
      return <button key={item} aria-pressed={selected === item} disabled={!stock[item] && !rare}
        className={(rare ? 'rare-stock' : 'basic-stock') + (spoils?.includes(item) ? ' new-stock' : '') + (!stock[item] ? ' empty-stock' : '')}
        aria-label={title} title={title} onClick={() => select(stock[item] ? { type: item } : { discover: item })}>
        <span><img src={tileArt(item)} alt="" />{rare && <Icon name="jewel" />}<b>{stock[item]}</b></span>
        <small>{tileName(item, uk)}</small>
      </button>;
    })}
    <button className={'stock-page' + (other.some(item => spoils?.includes(item)) ? ' has-spoils' : '')}
      aria-label={label + ' · ' + total} onClick={switchPage}>
      <span><Icon name={rarePage ? 'domain' : 'jewel'} /><b>{total}</b></span>
      <small>{label}</small>
    </button>
  </div>;
}

export function Domain({ run, lord, uk, setRun, setView, open, details, blocked, domainGuide, rememberGuide, spoils, canBattle, ready, paths }) {
  const { domain, lordId } = run;
  const { stock, cells } = domain;
  const recipes = useMemo(() => domainRecipes(lordId), [lordId]);
  const options = useMemo(() => domainOptions(domain, lordId), [domain, lordId]);
  const choices = useMemo(() => openingChoices(domain, recipes), [domain, recipes]);
  const findGuide = id => {
    const ready = options.find(o => o.recipe.id === id);
    return ready ? [ready] : guideRecipe(domain, recipes.find(r => r.id === id), recipes);
  };
  // Keep the exact layout through battles. On reload only the validated goal
  // is needed to find a new layout that fits the player's current holdings.
  const resumeGuide = () => trackedPlan(domain, recipes, domainGuide);
  const [focus, select] = useState(() => {
    const guide = domain.goal && resumeGuide();
    return guide ? { guide } : firstChoice(domain, choices, spoils);
  });
  const [flash, show] = useState(null);
  const [placed, mark] = useState([]);
  const [peek, preview] = useState(null);
  const readyKeys = new Set(options.map(o => o.keys[0]));
  const step = focus.guide?.[0] ?? focus.option;
  const option = step && options.find(o => sameLayout(o, step));
  const plan = option ?? (step && previewStep(domain, step));
  const goal = focus.guide?.length > 1 ? focus.guide.at(-1).recipe.id : null;
  const type = !focus.trade && (plan ? plan.next?.type : focus.type);
  const moves = useMemo(() => finishingMoves(domain, recipes, type), [domain, recipes, type]);
  const count = Object.keys(cells).length;
  const capacity = domainCapacity(domain);
  const full = count === capacity;
  const expansion = expansionOffer(run);
  const expand = expansion ? (fromRecipe = null, fromFilter, afterRecall) => {
    open('');
    preview(null);
    select({ expansion: true, fromRecipe, fromFilter, afterRecall });
  } : undefined;
  const selectedStock = type || focus.type || focus.discover;
  const wanted = focus.discover ?? (!plan?.next && plan?.need);
  const scouts = wanted && getRouteScouts(run);
  const route = wanted && paths?.find(path => scouts[path.id] === wanted);
  const income = domainYield(domain);
  income.gold += run.mines;
  const undead = lord.primaryFaction === 'necropolis';
  const available = options.length;
  const related = relatedOptions(options, focus);
  const cursor = option ? related.indexOf(option) : -1;
  function change(offset) {
    const next = related[(cursor + offset + related.length) % related.length];
    const last = next.keys.includes(focus.last) ? focus.last : undefined;
    if (focus.guide) follow([next], focus.history?.filter(key => next.keys.includes(key)));
    else select({ option: next, scope: focus.scope, last });
  }
  const back = () => setView('hub');
  const destination = canBattle ? 'paths' : ready?.length ? 'opponents' : 'hub';
  useEffect(() => {
    if (focus.guide && focus.guide.at(-1).recipe.id === domain.goal) {
      rememberGuide({ cells, steps: focus.guide });
    } else if (!domain.goal) rememberGuide(null);
  }, [cells, domain.goal, focus.guide, rememberGuide]);
  function follow(guide, history) {
    const id = guide.at(-1).recipe.id;
    if (domain.goal !== id && !setRun(current => current === run ? trackRecipe(current, id) : current)) return;
    preview(null);
    select({ guide, history, last: history?.at(-1) });
  }
  function resume() {
    const guide = resumeGuide();
    if (guide) return select({ guide });
    book(domain.goal);
  }
  function cancel() {
    if (focus.expansion) return focus.fromRecipe ? book(focus.fromRecipe, focus.fromFilter) : select({ key: '0,0' });
    if (focus.trade && focus.target) return select({ discover: focus.target });
    if (focus.trade) return select(focus.guide ? { ...focus, type: undefined, trade: false } : { type: focus.type });
    if (focus.guide && domain.goal && !setRun(current => current === run ? trackRecipe(current, null) : current)) return;
    select(focus.last ? { key: focus.last } : choices.length ? { opening: true } : { key: cells[plan.keys[0]] ? plan.keys[0] : '0,0' });
  }
  const book = (initialId, initialFilter) => open({
    recipes: true, initialId, initialFilter, expand,
    inspect: obstruction => {
      open('');
      select({ key: obstruction.key, obstruction });
    },
    clearGoal: () => {
      open('');
      setRun(current => current === run ? trackRecipe(current, null) : current);
      select(firstChoice(domain, choices));
    },
    choose: id => {
      open('');
      const guide = findGuide(id);
      if (guide) follow(guide);
      else show({ text: uk ? 'Для цієї схеми немає місця.' : 'No space for this layout.' });
    }
  });
  function showBook() {
    const lookingAt = selectedStock || cells[focus.key]?.type;
    if (isRareTile(lookingAt) && !plan && !focus.trade) {
      const matches = r => r.inputs.includes(lookingAt);
      const found = options.find(o => matches(o.recipe))?.recipe ?? recipes.find(matches);
      if (found) return book(found.id, 'rare');
    }
    book(goal ?? plan?.recipe.id ?? focus.fromRecipe ?? domain.goal, focus.fromFilter);
  }
  useEffect(() => {
    if (!flash) return;
    const timer = window.setTimeout(() => show(null), 2600);
    return () => window.clearTimeout(timer);
  }, [flash]);
  useEffect(() => {
    if (blocked) return;
    const handle = e => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (focus.obstruction) select({ key: focus.key });
      else if (focus.expansion || focus.trade) cancel();
      else if (focus.guild || focus.discover) select({ key: '0,0' });
      else if (plan) select(firstChoice(domain, choices));
      else setView('hub');
    };
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  });

  function commit(command, after, keys = []) {
    let next;
    const saved = setRun(current => {
      if (current !== run) return current;
      next = command(current);
      return next;
    });
    if (!saved || !next || next === run) return;
    mark(keys);
    select(typeof after === 'function' ? after(next) : after);
    if (domainCapacity(next.domain) > capacity) {
      sound('banner');
      show({ text: (uk ? 'Кордони розширено · +' : 'Domain expanded · +') + expansion.added + (uk ? (expansion.added === 24 ? ' ділянки' : ' ділянок') : ' plots') });
    } else if (next.domain.level > domain.level) {
      sound('banner');
      show({ text: (uk ? 'Резиденція · рівень ' : 'Keep · level ') + next.domain.level + '  ·  +1 SP' });
    } else if (next.domain.builds !== domain.builds) {
      sound('magic');
      show({ text: (uk ? 'Створено · ' : 'Built · ') + tileName(option.recipe.id, uk), gain: recipeGain(option.recipe) });
    } else if (focus.trade) {
      sound('coin');
      show({ text: uk ? 'Обмін завершено' : 'Trade complete' });
    } else show(null);
  }
  function pick(key) {
    if (cells[key]) {
      const match = options.find(o => o.keys[0] === key);
      if (!plan && match) return select({ option: match, scope: key });
      return select({ key });
    }
    if (!type || (plan && plan.next?.key !== key)) return;
    commit(current => placeTile(current, type, key), next => {
      if (focus.guide) return { guide: focus.guide, history: [...(focus.history ?? []), key], last: key };
      return placementFocus(domainOptions(next.domain, lordId), key, moves.get(key));
    }, [key]);
  }
  function recall() {
    const guide = focus.obstruction?.steps;
    commit(current => {
      const next = recallTile(current, focus.key);
      return next !== current && guide ? trackRecipe(next, guide.at(-1).recipe.id) : next;
    }, guide ? { guide } : { type: cells[focus.key].type });
  }
  const undo = focus.last && canRecallTile(domain, focus.last) ? () => {
    const history = focus.history?.slice(0, -1);
    const after = focus.guide ? { guide: focus.guide, history, last: history?.at(-1) } : { type: cells[focus.last].type };
    commit(current => recallTile(current, focus.last), after);
  } : null;
  const build = () => commit(current => {
    const built = activateRecipe(current, option);
    return built !== current && domain.goal === option.recipe.id ? trackRecipe(built, null) : built;
  }, goal ? { guide: focus.guide.slice(1) } : { key: option.keys[0] }, option.keys);
  const order = keepOrder(run);
  const spendingPlan = focus.guild || focus.trade || focus.discover ? focus.guide ?? resumeGuide() : null;
  const canUpgrade = domain.wood >= keepCost(domain) || order?.ready;
  const mapPlan = focus.opening && peek ? previewStep(domain, peek) : plan;
  const sameRecipe = option && related.every(o => o.recipe.id === option.recipe.id);
  return (
    <section className="land-scene">
      <div className="land-head">
        <div className="land-name">
          <span className="kicker"><span>{uk ? 'Землі лорда' : 'Lord’s lands'} · </span>{count} / {capacity}</span>
          <h1>{uk ? 'Володіння' : 'Domain'}</h1>
        </div>
        <div className="land-ledger">
          <h3 className="kicker">{uk ? 'Дохід за перемогу' : 'Income per win'}</h3>
          <Income income={income} uk={uk} />
          {run.mines > 0 && <small>{uk ? 'З них від рудників' : 'From mines'} +{run.mines}</small>}
        </div>
        <div className="land-commands">
          <button className={'r-secondary' + (canUpgrade ? ' upgrade' : '')} onClick={() => select({ key: '0,0' })}
            aria-label={(uk ? 'Резиденція ' : 'Keep ') + domain.level + (canUpgrade ? (uk ? ' · Покращити' : ' · Upgrade') : '')}>
            <Icon name="keep" /><span>{uk ? 'Резиденція' : 'Keep'}</span> {canUpgrade ? '↑' : domain.level}
          </button>
          {expansion && <button className={'r-secondary land-expand' + (expansion.ready ? ' upgrade' : '')}
            aria-label={(uk ? 'Розширити володіння · ' : 'Expand domain · ') + capacity + ' → ' + expansion.capacity}
            aria-pressed={Boolean(focus.expansion)} onClick={() => expand()}>
            <Icon name="frontier" /><span>{uk ? 'Розширити' : 'Expand'}</span> +{expansion.added}
          </button>}
          {available > 0 && <button className="r-secondary ready-combos" onClick={() => select({ option: options[(options.indexOf(option) + 1) % available] })}
            aria-label={(uk ? 'Комбінації ' : 'Recipes ') + available}>
            <Icon name="check" /><span>{uk ? 'Варіанти' : 'Layouts'}</span> {available}
          </button>}
          {domain.goal && !focus.guide && <button className="r-secondary resume-goal" onClick={resume}
            aria-label={(uk ? 'Продовжити · ' : 'Resume · ') + tileName(domain.goal, uk)}>
            <Icon name="focus" /><span>{tileName(domain.goal, uk)}</span>
          </button>}
          {choices.length > 0 && !focus.opening && !domain.goal && <button className="r-secondary" onClick={() => select({ opening: true })}>
            <Icon name="book" /><span>{uk ? 'Перша споруда' : 'First building'}</span>
          </button>}
        </div>
      </div>
      <DomainMap {...{ domain, uk, undead, type, moves, placed, pick, readyKeys }} plan={mapPlan}
        previewRadius={focus.expansion ? expansion?.radius : undefined}
        selected={focus.opening ? '1,0' : focus.afterRecall?.key ?? focus.key} />
      <div className="land-side">
        <aside className={'land-panel' + (focus.opening ? ' opening' : '')}
          key={[focus.opening, focus.guild, focus.expansion, focus.discover, focus.type, focus.key, plan?.recipe.id, focus.trade].join(':')}>
          <DomainPanel {...{ domain, uk, undead, commit, focus, select, plan, goal, cancel, book, recall, details, moves, full, cursor, change, build, undo, income, choices, preview, follow, order, sameRecipe, pick }}
            ready={Boolean(option)} count={option ? related.length : 0} option={options.find(o => o.keys.includes(focus.key))}
            gold={run.gold} route={route} expansion={expansion} expand={expand} afterExpansion={next => {
              if (focus.afterRecall && next.domain.goal === focus.fromRecipe) {
                return { key: focus.afterRecall.key, obstruction: focus.afterRecall };
              }
              const guide = next.domain.goal && trackedPlan(next.domain, recipes, domainGuide);
              return guide ? { guide } : firstChoice(next.domain, choices, spoils);
            }}
            spendingPlan={spendingPlan} destination={destination} depart={() => setView(destination)} />
        </aside>
      </div>
      <footer className="land-dock">
        <button className="r-quiet land-back" onClick={back}><Icon name="back" />{uk ? 'До табору' : 'To camp'}</button>
        <Stock {...{ uk, stock, spoils, select }} selected={selectedStock} />
        <button className="r-secondary land-book" onClick={showBook}>
          <Icon name="book" />{uk ? 'Книга комбінацій' : 'Recipe book'}
        </button>
      </footer>
      {flash && <div className="land-flash" role="status">
        <span><Icon name="check" />{flash.text}</span>
        {flash.gain && <Income income={flash.gain} uk={uk} />}
      </div>}
    </section>
  );
}
