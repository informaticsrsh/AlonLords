/* eslint-disable react/prop-types */
import { useState } from 'react';
import {
  BASE_TILES, COMMON_TILES, RARE_TILES, RARE_EXCHANGE_GOLD, RARE_TILE_CHANCES,
  canRecallTile, exchangeTiles, expandDomain, isRareTile, keepCost, salvageTile, tileYield, trackRecipe, upgradeKeep, winsUntilRareChoice
} from '@empire/game-core';
import { Icon } from '../Insignia';
import { tileArt, tileName } from './content';
import { projectGain, sealsLastTriangle } from './strategy';
import { planNeeds, sparePair, spareRare, spendsPlannedTile } from './guide';

export function Income({ income, uk, multiplier = 1 }) {
  const labels = uk
    ? { gold: 'Золото', wood: 'Деревина', xp: 'Досвід лорда', ingredients: 'Інгредієнти' }
    : { gold: 'Gold', wood: 'Wood', xp: 'Lord XP', ingredients: 'Ingredients' };
  const icons = { gold: 'gold', wood: 'wood', xp: 'crown', ingredients: 'flask' };
  return (
    <span className="land-income">
      {Object.entries(labels).map(([key, label]) => income[key] ? (
        <span key={key} title={label} aria-label={label + ' ' + income[key] * multiplier}>
          <Icon name={icons[key]} /><span>{label}</span>
          <b>{income[key] * multiplier > 0 && '+'}{income[key] * multiplier}{key === 'xp' && <small> XP</small>}</b>
        </span>
      ) : null)}
    </span>
  );
}

function Portrait({ type, title, subtitle, undead, level, children }) {
  return (
    <div className="land-portrait">
      <img src={tileArt(type, undead, level)} alt="" />
      {children}
      <div><span className="kicker">{subtitle}</span><h2>{title}</h2></div>
    </div>
  );
}

function Trade({ uk, domain, gold, type, commit, cancel, plan, focus, spendingPlan }) {
  const rare = isRareTile(type);
  const market = rare ? RARE_TILES : ['wood', ...COMMON_TILES];
  const targets = market.filter(t => t !== type);
  const requested = focus.target ?? plan?.need;
  const [target, choose] = useState(targets.includes(requested) ? requested : targets[0]);
  const wood = target === 'wood';
  const cost = wood || rare ? 1 : 2;
  const shortfall = rare ? Math.max(0, RARE_EXCHANGE_GOLD - gold) : 0;
  const reserved = spendsPlannedTile(domain, spendingPlan, Array(cost).fill(type));
  const subtitle = reserved ? uk ? 'Потрібно для мети' : 'Needed for goal'
    : rare ? uk ? 'Рідкісні землі' : 'Rare lands' : uk ? 'Обмін запасів' : 'Trade tiles';
  return <>
    <Portrait type={type} title={tileName(type, uk)} subtitle={subtitle}>
      <button className="r-icon land-dismiss" aria-label={uk ? 'Скасувати' : 'Cancel'} onClick={cancel}><Icon name="close" /></button>
    </Portrait>
    <div className="land-text trade-text">
      {reserved ? <p role="status" className="land-warning">{uk
        ? 'Обмін витратить запас для мети «' + tileName(domain.goal, uk) + '».'
        : 'This trade uses tiles needed for ' + tileName(domain.goal, uk) + '.'}</p>
        : <p>{rare ? uk ? 'Виберіть іншу рідкісну землю. За обмін гільдія бере золото.' :
          'Choose another rare land. The guild charges gold for the trade.'
          : uk ? 'Один тайл можна обміняти на деревину, два однакові — на інший звичайний тайл.' :
          'Trade one tile for wood or two identical tiles for another common tile.'}</p>}
      <div className={'land-trades' + (rare ? ' rare-trades' : '')}>
        {targets.map(item => (
          <button key={item} aria-pressed={target === item} onClick={() => choose(item)} aria-label={item === 'wood' ? (uk ? 'Деревина' : 'Wood') : tileName(item, uk)}
            disabled={!rare && item !== 'wood' && domain.stock[type] < 2}
            title={item === 'wood' ? uk ? 'Деревина' : 'Wood' : tileName(item, uk)}>
            {item === 'wood' ? <Icon name="wood" /> : <img src={tileArt(item)} alt="" />}
            {rare && <small>{tileName(item, uk)}</small>}
          </button>
        ))}
      </div>
      <b>{cost} × {tileName(type, uk)} → {wood ? (uk ? 'Деревина +1' : 'Wood +1') : tileName(target, uk)}</b>
      {shortfall > 0 && <small className="land-shortfall" role="status">
        {uk ? 'Бракує ' + shortfall + ' золота' : 'Need ' + shortfall + ' more gold'}
      </small>}
      <button className="r-gold" disabled={domain.stock[type] < cost || shortfall > 0}
        onClick={() => commit(run => wood ? salvageTile(run, type) : exchangeTiles(run, type, target),
          focus.guide ? { ...focus, type: undefined, trade: false } : wood ? { key: '0,0' } : { type: target })}>
        {rare ? <>{uk ? 'Обміняти за' : 'Trade for'} {RARE_EXCHANGE_GOLD} <Icon name="gold" /></>
          : uk ? 'Підтвердити обмін' : 'Confirm trade'}
      </button>
    </div>
  </>;
}

function Frontier({ uk, domain, gold, expansion, undead, select, commit, afterExpansion, focus, cancel }) {
  const { level, plots, settled, wood, added, capacity, ready, radius } = expansion;
  const rows = [
    ['keep', uk ? 'Рівень резиденції' : 'Keep level', domain.level, level],
    ['domain', uk ? 'Освоєно ділянок' : 'Settled plots', settled, plots],
    ['wood', uk ? 'Деревина' : 'Wood', domain.wood, wood],
    ['gold', uk ? 'Золото' : 'Gold', gold, expansion.gold]
  ];
  const price = uk ? 'Приєднати за ' + wood + ' деревини та ' + expansion.gold + ' золота'
    : 'Claim for ' + wood + ' wood and ' + expansion.gold + ' gold';
  const back = () => select({ key: '0,0' });
  const project = focus.fromRecipe && (domain.goal ?? focus.fromRecipe);
  const claim = run => {
    const next = expandDomain(run, radius);
    return next !== run && project && !domain.goal ? trackRecipe(next, project) : next;
  };
  return <>
    <Portrait type={undead ? 'frontier-necropolis' : 'frontier'}
      subtitle={(uk ? 'Межі · ' : 'Capacity · ') + (capacity - added) + ' → ' + capacity}
      title={uk ? 'Нові землі' : 'New lands'}>
      <button className="r-icon land-dismiss" aria-label={uk ? 'Закрити перегляд' : 'Close preview'} onClick={cancel}>
        <Icon name="close" />
      </button>
    </Portrait>
    <div className="land-text frontier-text">
      {project ? <strong className="frontier-goal">
        {uk ? 'Мета після розширення' : 'Goal after expansion'} · {tileName(project, uk)}
        {focus.afterRecall && project === focus.fromRecipe && <><br />
          {uk ? 'Далі поверніть у запас' : 'Then recall'} · {tileName(domain.cells[focus.afterRecall.key].type, uk)}</>}
      </strong>
        : <p>{uk ? 'Відкриється нове кільце. Розміщуйте там тайли із запасу.' :
          'Unlock one more ring of land to settle with tiles from your stock.'}</p>}
      <div className="frontier-price">
        {rows.map(([icon, label, have, need]) => <div key={icon} className={have >= need ? 'enough' : 'lacking'}>
          <Icon name={icon} /><span>{label}</span><b>{have} / {need}</b>
          {have >= need ? <Icon name="check" /> : <span aria-label={uk ? 'Бракує' : 'Short'}>−{need - have}</span>}
        </div>)}
      </div>
      <button className="r-gold" disabled={!ready} aria-label={price} title={price}
        onClick={() => commit(claim, afterExpansion)}>
        <span>{uk ? 'Приєднати' : 'Claim'}</span> +{added} ·
        <span className="land-price-item">{wood}<Icon name="wood" /></span>
        <span className="land-price-item">{expansion.gold}<Icon name="gold" /></span>
      </button>
      {domain.level < level && <button className="r-quiet" onClick={back}>
        <Icon name="keep" />{uk ? 'До резиденції' : 'Go to keep'}
      </button>}
    </div>
  </>;
}

function rareHint(domain, uk) {
  const next = winsUntilRareChoice(domain);
  return next === 1 ? uk ? 'Зараз на кожному шляху є рідкісна земля.' : 'Every route offers a rare land now.'
    : uk ? 'Гарантований вибір через ' + next + (next === 5 ? ' перемог.' : ' перемоги.')
      : 'Guaranteed choice in ' + next + ' wins.';
}

function departureLabel(destination, uk) {
  return destination === 'paths' ? (uk ? 'Обрати шлях' : 'Choose route')
    : destination === 'opponents' ? (uk ? 'До розстановки' : 'Formation') : (uk ? 'Зібрати загін' : 'Gather troops');
}

function Discover({ domain, focus, uk, depart, destination, select, spendingPlan, route }) {
  const type = focus.discover;
  const spare = spareRare(domain, spendingPlan ?? []);
  const chances = ['safe', 'rich', 'risky'].map(id => Math.round(RARE_TILE_CHANCES[id] * 100) + '%').join(' / ');
  return <>
    <Portrait type={type} title={tileName(type, uk)} subtitle={uk ? 'Рідкісна земля' : 'Rare land'}>
      <button className="r-icon land-dismiss" aria-label={uk ? 'Закрити' : 'Close'} onClick={() => select({ key: '0,0' })}>
        <Icon name="close" />
      </button>
    </Portrait>
    <div className="land-text discover-text">
      <div className="land-value">
        <span>{uk ? 'За перемогу' : 'Per win'}</span><Income income={tileYield(type)} uk={uk} />
      </div>
      <p>{route ? <>{uk ? 'Розвідка' : 'Scouted'} · <b className="land-scout">{route.name}</b>. </>
        : !spare && <>{uk ? 'Шанс рідкісної землі за рівнем загрози' : 'Rare chance by threat'} · {chances}. </>}
        {rareHint(domain, uk)}</p>
      {spare && <button className="r-secondary" onClick={() => select({ type: spare, trade: true, target: type })}>
        <Icon name="swap" />{tileName(spare, uk)} + {RARE_EXCHANGE_GOLD} <Icon name="gold" />
      </button>}
      <button className="r-gold" onClick={depart}><Icon name="map" />{departureLabel(destination, uk)}</button>
    </div>
  </>;
}

function Opening({ choices, uk, preview, follow }) {
  return (
    <div className="land-opening">
      <span className="kicker">{uk ? 'Розвиток поселення' : 'Village development'}</span>
      <h2>{uk ? 'Перша споруда' : 'First building'}</h2>
      <p>{uk ? 'Оберіть план або розмістіть тайли самостійно.' : 'Choose a plan or place tiles on your own.'}</p>
      <h3 className="kicker">{uk ? 'Приріст за перемогу' : 'Extra income per win'}</h3>
      {choices.map(({ guide, gain, recipe }) => (
        <button key={recipe.id} onClick={() => follow(guide)}
          onPointerEnter={e => { if (e.pointerType === 'mouse') preview(guide[0]); }}
          onPointerLeave={() => preview(null)} onFocus={() => preview(guide[0])} onBlur={() => preview(null)}>
          <img src={tileArt(recipe.id)} alt="" />
          <strong>{tileName(recipe.id, uk)}</strong>
          <Income income={gain} uk={uk} />
          <Icon name="arrow" />
        </button>
      ))}
    </div>
  );
}

function GuildOrder({ order, domain, undead, uk, commit, select, spendingPlan }) {
  const name = type => tileName(type, uk);
  const reserved = !order.missing.length && spendsPlannedTile(domain, spendingPlan, order.tiles);
  const title = uk ? 'Гільдія будівничих' : 'Builders’ guild';
  const close = uk ? 'До резиденції' : 'Back to keep';
  const cost = uk ? 'Покращити за ' + order.wood + ' деревини та ' + order.gold + ' золота'
    : 'Upgrade for ' + order.wood + ' wood and ' + order.gold + ' gold';
  return <>
    <Portrait type="keep" title={title} subtitle={(uk ? 'Рівень ' : 'Level ') + domain.level + ' → ' + (domain.level + 1)}
      undead={undead} level={domain.level}>
      <button className="r-icon land-dismiss" aria-label={close} title={close} onClick={() => select({ key: '0,0' })}>
        <Icon name="back" />
      </button>
    </Portrait>
    <div className="land-text keep-order">
      {reserved ? <p role="status" className="land-warning">{uk
        ? 'За знижку 50% на деревину гільдія візьме тайли для мети «' + name(domain.goal) + '».'
        : 'The guild halves the wood cost but takes tiles needed for ' + name(domain.goal) + '.'}</p>
        : <p>{uk ? 'Гільдія візьме три тайли із запасу й золото за знижку 50% на деревину.' :
          'The guild takes three spare tiles and gold to halve the wood cost.'}</p>}
      <div className="land-formula">
        {order.tiles.map((item, i) => {
          const enough = domain.stock[item] > order.tiles.slice(0, i).filter(t => t === item).length;
          return <span key={i} className={enough ? '' : 'needed'}>
            <img src={tileArt(item)} alt="" />{name(item)}{enough ? ' ✓' : ' ×'}
          </span>;
        })}
      </div>
      <div className="land-value">
        <span>{uk ? 'Розвиток лорда' : 'Lord development'}</span><b>+1 SP</b>
      </div>
      <button className="r-gold" disabled={!order.ready} aria-label={cost} title={cost}
        onClick={() => commit(run => upgradeKeep(run, 'guild'), { key: '0,0' })}>
        {uk ? 'Покращити' : 'Upgrade'} · {order.wood} <Icon name="wood" /> {order.gold} <Icon name="gold" />
      </button>
    </div>
  </>;
}

function Forecast({ income, domain, plan, uk }) {
  const change = projectGain(domain, plan);
  const icons = { gold: 'gold', wood: 'wood', xp: 'crown', ingredients: 'flask' };
  const names = uk ? { gold: 'Золото', wood: 'Деревина', xp: 'Досвід', ingredients: 'Інгредієнти' }
    : { gold: 'Gold', wood: 'Wood', xp: 'XP', ingredients: 'Ingredients' };
  return <div className="land-forecast">
    {Object.keys(change).filter(k => change[k]).map(k => (
      <span key={k} title={names[k]} aria-label={names[k] + ' ' + income[k] + ' → ' + (income[k] + change[k])}>
        <Icon name={icons[k]} /><span>{names[k]}</span>
        <b>{income[k]} <span>→</span> {income[k] + change[k]}</b>
      </span>
    ))}
  </div>;
}

function RecipePreview({ uk, gold, plan, goal, ready, count, cursor, change, build, cancel, book, focus, domain, select, undo, income, sameRecipe, pick, destination, depart, route }) {
  const { recipe } = plan;
  const category = recipe.faction === 'empire' ? (uk ? 'Імперія' : 'Empire')
    : recipe.faction === 'necropolis' ? (uk ? 'Орди Нежиті' : 'Undead Hordes') : (uk ? 'Загальний рецепт' : 'Common recipe');
  const missing = plan.missing ?? [];
  const special = recipe.kind === 'specialize';
  const complex = recipe.kind === 'complex';
  const name = type => tileName(type, uk);
  const need = plan.need;
  const rare = isRareTile(need);
  const pair = !ready && !plan.next && focus.guide &&
    (rare ? gold >= RARE_EXCHANGE_GOLD && spareRare(domain, focus.guide) : sparePair(domain, focus.guide));
  const needed = !ready && !plan.next ? planNeeds(domain, focus.guide ?? [plan])[need] : 0;
  const departLabel = departureLabel(destination, uk);
  const dismiss = focus.guide ? (uk ? 'Зняти мету' : 'Clear goal') : (uk ? 'Закрити перегляд' : 'Close preview');
  const heading = sameRecipe ? (uk ? 'Розташування' : 'Layout') : (uk ? 'Комбінація' : 'Recipe');
  return <>
    <Portrait type={recipe.id} title={name(recipe.id)} subtitle={goal ? (uk ? 'Мета · ' : 'Goal · ') + name(goal) : category}>
      <button className="r-icon land-dismiss" aria-label={dismiss} title={dismiss} onClick={cancel}><Icon name="close" /></button>
    </Portrait>
    <div className="land-text preview-text">
      <button className="land-formula" onClick={() => book(recipe.id)} title={uk ? 'Відкрити рецепт' : 'Open recipe'}>
        {recipe.inputs.map((item, i) => (
          <span key={i} className={missing.some(m => m.key === plan.keys[i]) ? 'needed' : ''}>
            <img src={tileArt(item)} alt="" />{name(item)}
          </span>
        ))}
      </button>
      {ready && <p>{special
        ? uk ? 'Поселення стане лісопильнею, а два ліси — лісництвами. Вони завжди даватимуть деревину.'
          : 'The village becomes a sawmill. Both forests become forestry that always produces wood.'
        : complex
          ? uk ? 'Три ділянки назавжди утворять один комплекс.' : 'These three plots will permanently form one complex.'
          : uk ? 'Зміниться центр. Сусіди закріпляться й зможуть підтримувати інші споруди.' :
            'Only the center changes. Neighbors stay and can support other buildings.'}</p>}
      {ready && sealsLastTriangle(domain, plan) && <p className="land-warning">{uk
        ? 'Це останнє вільне місце для трикутного комплексу.' : 'This is the last free space for a triangular complex.'}</p>}
      {!ready && <p>{plan.next
        ? (uk ? 'Натисніть на підсвічену ділянку або кнопку нижче.' : 'Choose the highlighted plot or use the button below.')
        : <>{uk ? 'Бракує' : 'Needed'} · <b>{name(need)}{needed > 1 ? ' × ' + needed : ''}.</b>{' '}
          {route ? <>{uk ? 'Розвідка' : 'Scouted'} · <b className="land-scout">{route.name}</b>.</>
            : rare && !pair ? rareHint(domain, uk) : uk ? 'Здобудьте в бою або обміняйте.' : 'Win it in battle or trade for it.'}</>}</p>}
      <Forecast {...{ income, domain, plan, uk }} />
      {plan.next && <button className="r-gold" onClick={() => pick(plan.next.key)}>
        <Icon name="plus" />{uk ? 'Розмістити' : 'Place'} · {name(need)}
      </button>}
      {count > 1 && <div className="land-cycle">
        <button className="r-icon" onClick={() => change(-1)} aria-label={uk ? 'Попередній варіант' : 'Previous option'}><Icon name="back" /></button>
        <span aria-live="polite"><span>{heading} </span>{cursor + 1}/{count}</span>
        <button className="r-icon" onClick={() => change(1)} aria-label={uk ? 'Наступний варіант' : 'Next option'}><Icon name="arrow" /></button>
      </div>}
      {ready && <button className="r-gold" onClick={build}><Icon name="domain" />{uk ? 'Створити' : 'Build'}</button>}
      {pair && <button className="r-secondary" onClick={() => select({ ...focus, type: pair, trade: true })}>
        <Icon name="swap" />{uk ? 'Обміняти' : 'Trade'} {rare ? 1 : 2} × {name(pair)}{rare && <> · {RARE_EXCHANGE_GOLD} <Icon name="gold" /></>}
      </button>}
      {needed > 0 && !pair && <button className="r-gold" onClick={depart}>
        <Icon name={destination === 'paths' ? 'map' : 'army'} />{departLabel}
      </button>}
      {undo ? <button className="r-quiet" onClick={undo} title={name(domain.cells[focus.last].type)}>
        <Icon name="back" />{uk ? 'Повернути тайл' : 'Return tile'}
      </button> : null}
    </div>
  </>;
}

export function DomainPanel(props) {
  const { domain, uk, undead, commit, focus, select, plan, book, recall, details, moves, option, full } = props;
  if (focus.expansion && props.expansion) return <Frontier {...props} />;
  if (focus.discover) return <Discover {...props} />;
  if (focus.guild && props.order) return <GuildOrder {...props} />;
  if (focus.opening) return <Opening {...props} />;
  if (focus.trade) return <Trade key={focus.type} {...props} type={focus.type} />;
  if (plan) return <RecipePreview {...props} />;
  const cell = domain.cells[focus.key];
  const type = cell?.type ?? focus.type;
  const name = tileName(type, uk);
  if (focus.obstruction) {
    const target = tileName(focus.obstruction.steps.at(-1).recipe.id, uk);
    return <>
      <Portrait type={type} title={name} subtitle={(uk ? 'Мета · ' : 'Goal · ') + target} />
      <div className="land-text">
        <p>{uk ? 'Поверніть виділену землю в запас, щоб звільнити місце для споруди.' :
          'Return the highlighted tile to stock to make room for this building.'}</p>
        <div className="land-value">
          <span>{uk ? 'Зміна доходу' : 'Income change'}</span>
          <Income income={tileYield(type)} uk={uk} multiplier={-1} />
        </div>
        <button className="r-gold" onClick={recall}>{uk ? 'Повернути й продовжити' : 'Recall and continue'}</button>
        <button className="r-quiet" onClick={() => select({ key: focus.key })}>{uk ? 'Скасувати' : 'Cancel'}</button>
      </div>
    </>;
  }
  const keep = type === 'keep';
  const cost = keepCost(domain);
  const suggested = moves.values().next().value;
  const subtitle = isRareTile(type) ? (uk ? 'Рідкісна земля' : 'Rare land') + (cell ? '' : ' · ' + domain.stock[type])
    : keep ? (uk ? 'Рівень ' : 'Level ') + domain.level
    : cell?.group ? (uk ? 'Комплекс · 3 гекси' : 'Complex · 3 hexes')
    : cell ? (uk ? 'На карті' : 'On map') : (uk ? 'У запасі · ' : 'In stock · ') + domain.stock[type];
  return <>
    <Portrait type={type} title={name} subtitle={subtitle} undead={undead} level={domain.level} />
    <div className="land-text">
      <div className="land-value">
        <span>{uk ? 'За перемогу' : 'Per win'}</span>
        <Income income={tileYield(type)} uk={uk} multiplier={cell?.group ? 3 : 1} />
      </div>
      {keep ? <>
        <p>{uk ? 'Покращення дає лорду +1 SP для розвитку характеристик.' :
          'Each keep upgrade grants your lord one attribute point.'}</p>
        <div className="land-progress"><Icon name="wood" />
          <span><i style={{ width: Math.min(100, domain.wood / cost * 100) + '%' }} /></span>{domain.wood} / {cost}
        </div>
        <button className="r-gold" disabled={domain.wood < cost} onClick={() => commit(upgradeKeep, { key: '0,0' })}>
          {uk ? 'Покращити' : 'Upgrade'} · {cost}<Icon name="wood" />
        </button>
        {props.order && <button className="r-secondary" onClick={() => select({ key: '0,0', guild: true })}>
          <Icon name="swap" />{uk ? 'Гільдія будівничих' : 'Builders’ guild'}{props.order.ready && <Icon name="check" />}
        </button>}
        {props.expand && <button className="r-secondary" onClick={() => props.expand()}>
          <Icon name="frontier" />{uk ? 'Розширити' : 'Expand'} · {props.expansion.capacity - props.expansion.added} → {props.expansion.capacity}
        </button>}
        <button className="r-quiet" onClick={details}><Icon name="crown" />{uk ? 'Профіль лорда' : 'Lord profile'}</button>
      </> : !cell ? <>
        <p>{full && props.expand ? uk ? 'Карта заповнена. Відкрийте нове кільце ділянок або поверніть тайл у запас.' :
          'Map full. Unlock a new ring of plots or return a tile to stock.'
          : full ? uk ? 'Карта заповнена. Поверніть вільну землю в запас або обміняйте тайл.' :
          'Map full. Recall an unbound plot or trade a spare tile.'
          : suggested ? uk ? 'Поставте тайл на золоту зірку, щоб відкрити комбінацію.' :
            'Place this tile on a gold star to unlock a recipe.'
          : uk ? 'Виберіть вільний гекс із плюсом поруч зі своєю землею.' :
            'Choose a free hex marked with a plus next to your land.'}</p>
        {full && props.expand && <button className="r-gold" onClick={() => props.expand()}>
          <Icon name="frontier" />{uk ? 'Розширити' : 'Expand'} +{props.expansion.added}
        </button>}
        {suggested && <button className="r-gold" onClick={() => props.follow([suggested])}>
          <Icon name="focus" />{tileName(suggested.recipe.id, uk)}
        </button>}
        <button className="r-secondary" onClick={() => select({ type, trade: true })}>
          <Icon name="swap" />{uk ? 'Обміняти тайл' : 'Trade tile'}
        </button>
      </> : <>
        {option && <button className="r-gold" onClick={() => select({ option, scope: focus.key })}>
          <Icon name="domain" />{tileName(option.recipe.id, uk)}
        </button>}
        {canRecallTile(domain, focus.key) ?
          <button className="r-secondary" onClick={recall}><Icon name="back" />{uk ? 'Повернути в запас' : 'Return to stock'}</button>
          : <p>{cell.bound ? (uk ? 'Ця земля підтримує споруду. Її можна далі розвивати на карті.' :
            'This land supports a building. You can still develop it here.')
          : BASE_TILES.includes(type) ? (uk ? 'Без цієї землі частина володінь втратить зв’язок із резиденцією.' :
            'Removing this plot would disconnect land from your keep.')
          : ['forestry', 'ironwood', 'rangers'].includes(type) ? (uk ? 'Видобуток деревини зберігається за будь-якого розвитку.' :
            'This land always produces wood, even after upgrades.')
          : (uk ? 'Цю ділянку закріплено у володіннях.' : 'This plot is a permanent part of your domain.')}</p>}
        {!BASE_TILES.includes(type) && <button className="r-quiet" onClick={() => book(type === 'forestry' ? 'sawmill' : type)}>
          <Icon name="book" />{uk ? 'Рецепт' : 'Recipe'}
        </button>}
      </>}
    </div>
  </>;
}
