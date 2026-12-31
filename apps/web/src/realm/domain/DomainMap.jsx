/* eslint-disable react/prop-types */
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { canPlaceTile, domainRadius, isRareTile, MAX_DOMAIN_RADIUS } from '@empire/game-core';
import { Icon } from '../Insignia';
import { adjacentPlot, mapGeometry, mapRegions, mapZoom, hexagon } from './map';
import { tileArt, tileName } from './content';
import './map-expansion.css';

const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

function RareMark() {
  return (
    <g className="land-rare-mark" transform="translate(0 32)">
      <path d="M-24-1 0 11 24-1" fill="none" stroke="#80efe7" strokeWidth="2.5" />
      <path d="M0-13 10 0 0 13 -10 0Z" fill="#131d3c" stroke="#abfeff" strokeWidth="2" />
      <path d="M0-9 6 0 0 9 -6 0Z" fill="url(#land-gem)" />
    </g>
  );
}

function Region({ region, undead, selected, active, placed, level, over }) {
  const id = useId();
  const { x, y, width, height, path, type, group } = region;
  const focus = group.some(p => selected === p.key);
  const marked = group.some(p => active?.includes(p.key));
  const fresh = group.some(p => placed?.includes(p.key));
  return (
    <g className={['land-region', focus && 'chosen', group.some(p => p.key === over) && 'looking', marked && 'marked', fresh && 'new-land',
      type === 'keep' && 'citadel'].filter(Boolean).join(' ')}>
      <clipPath id={id}><path d={path} /></clipPath>
      <path className="land-stone" d={path} />
      <g clipPath={'url(#' + id + ')'}>
        <image href={tileArt(type, undead, level)} x={x} y={y} width={width} height={height} preserveAspectRatio="xMidYMid slice" />
        <path d={path} fill="none" strokeWidth="8" stroke="#11162570" />
      </g>
      <path className="land-edge" d={path} />
      {isRareTile(type) && <g transform={'translate(' + group[0].x + ' ' + group[0].y + ')'}><RareMark /></g>}
      {fresh && placed.length === 3 && <path className="land-built" d={path} pathLength="1" />}
    </g>
  );
}

function Star() {
  return (
    <g className="map-star">
      <circle r="17" fill="#111d2c" stroke="#dca549" strokeWidth="1.5" />
      <path d="M0-14 4-4 13 0 4 4 0 14 -4 4 -13 0 -4-4Z" fill="#ffe6a0" />
    </g>
  );
}

function Frontier({ board, preview }) {
  const { ring, perimeter, boundary } = board;
  return (
    <g className={preview ? 'land-frontier' : 'land-arrival'}>
      {ring.map(({ x, y, key }) =>
        <g key={key} transform={'translate(' + x + ' ' + y + ')'}>
          <polygon points={hexagon} />
          {preview && <path d="M-7 13V-13m0 1c7-5 12 5 20 0l-4 6 4 6C5 5 0-5-7 0" />}
        </g>
      )}
      <path d={perimeter} className="land-future-border" />
      {preview && <path d={boundary} className="land-current-border" />}
    </g>
  );
}

function MapControl({ label, icon, onClick, disabled }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled}>
      {icon === 'minus' ? <svg className="insignia" aria-hidden="true" viewBox="0 0 24 24">
        <path d="M4 12H20" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg> : <Icon name={icon} />}
    </button>
  );
}

function plotCenter(button, map) {
  return {
    x: (button.offsetLeft + button.offsetWidth / 2) / map.offsetWidth,
    y: (button.offsetTop + button.offsetHeight / 2) / map.offsetHeight
  };
}

function MapViewport({ board, preview, reveal, follow, destination, uk, children }) {
  const viewport = useRef(null);
  const drag = useRef(null);
  const anchor = useRef(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(null);
  const { level, max, tileSize } = mapZoom(board, size.width, size.height, zoom, preview || reveal);
  useLayoutEffect(() => {
    const node = viewport.current;
    const measure = () => setSize({ width: node.clientWidth, height: node.clientHeight });
    measure();
    const observer = new window.ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    setZoom(null);
  }, [preview, board]);

  const center = (key, focus = false) => {
    const node = viewport.current;
    const button = node.querySelector('[data-plot="' + key + '"]');
    if (!button) return;
    if (focus) button.focus({ preventScroll: true });
    const map = node.firstElementChild;
    const { x, y } = anchor.current ?? plotCenter(button, map);
    anchor.current = null;
    node.scrollLeft = map.offsetLeft + x * map.offsetWidth - node.clientWidth / 2;
    node.scrollTop = map.offsetTop + y * map.offsetHeight - node.clientHeight / 2;
  };
  useLayoutEffect(() => {
    const entry = viewport.current.querySelector('[data-plot][tabindex="0"]');
    center(entry?.dataset.plot ?? '0,0');
  }, [tileSize, board, size]);
  useLayoutEffect(() => {
    // Follow a new plan or a selection. Changing stock while inspecting the
    // outer ring must not move the viewport to an unrelated empty plot.
    if (follow) center(follow, Boolean(viewport.current.querySelector('[data-plot]:focus-visible')));
  }, [follow]);

  const scale = next => {
    if (next < 0 || next > max || next === level) return;
    // Keep the panned position on subsequent zooms. From overview, orient
    // the player toward the next move instead of always zooming to the keep.
    const node = viewport.current;
    const map = node.firstElementChild;
    const button = node.querySelector('[data-plot]:focus-visible');
    if (button) anchor.current = plotCenter(button, map);
    else if (level && next) anchor.current = {
      x: (node.scrollLeft + node.clientWidth / 2 - map.offsetLeft) / map.offsetWidth,
      y: (node.scrollTop + node.clientHeight / 2 - map.offsetTop) / map.offsetHeight
    };
    setZoom(next);
  };
  const shortcuts = e => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key === '+' || e.key === '=') scale(level + 1);
    else if (e.key === '-') scale(level - 1);
    else if (e.key === '0') scale(0);
    else if (e.key === 'Home') center('0,0', true);
    else if (e.key === 'End') center(destination, true);
    else return;
    e.preventDefault();
  };
  // Touch and trackpads use native momentum scrolling. Capture a mouse
  // pointer only after a drag starts, so releasing it cannot place a tile.
  const start = e => {
    if (!level || e.pointerType !== 'mouse' || e.button !== 0) return;
    const node = e.currentTarget;
    drag.current = { x: e.clientX, y: e.clientY, left: node.scrollLeft, top: node.scrollTop };
  };
  const pan = e => {
    if (!drag.current || e.pointerType !== 'mouse' || !(e.buttons & 1)) return;
    const node = e.currentTarget;
    const { x, y, left, top } = drag.current;
    if (!node.hasPointerCapture(e.pointerId)) {
      if (Math.hypot(e.clientX - x, e.clientY - y) < 5) return;
      node.setPointerCapture(e.pointerId);
    }
    node.scrollLeft = left + x - e.clientX;
    node.scrollTop = top + y - e.clientY;
  };
  const stop = () => { drag.current = null; };
  return (
    <div className="land-map-space" onKeyDown={shortcuts}>
      <div ref={viewport} className={'land-viewport' + (level ? ' zoomed' : '')}
        onPointerDown={start} onPointerMove={pan} onPointerUp={stop} onPointerCancel={stop}>
        <div className="land-map" style={{ width: board.width * tileSize / 100, aspectRatio: board.width + '/' + board.height }}>
          {children}
        </div>
      </div>
      <div className="land-map-controls" role="group" aria-label={uk ? 'Керування картою' : 'Map controls'}>
        <MapControl label={uk ? 'Наблизити' : 'Zoom in'} icon="plus" onClick={() => scale(level + 1)} disabled={level === max} />
        <MapControl label={uk ? 'Віддалити' : 'Zoom out'} icon="minus" onClick={() => scale(level - 1)} disabled={!level} />
        <MapControl label={uk ? 'Вмістити всю карту' : 'Fit entire map'} icon="expand" onClick={() => scale(0)} disabled={!level} />
        <MapControl label={uk ? 'Фокус на наступній ділянці' : 'Focus next plot'} icon="focus"
          onClick={() => { if (!level && tileSize < 44) scale(1); center(destination, true); }} />
      </div>
    </div>
  );
}

export function DomainMap({ domain, uk, undead, selected, type, moves, plan, placed, pick, readyKeys, previewRadius }) {
  const radius = domainRadius(domain);
  const preview = previewRadius === radius + 1 && previewRadius <= MAX_DOMAIN_RADIUS;
  const board = mapGeometry(preview ? { radius: previewRadius } : domain);
  const { width: mapWidth, height: mapHeight, perimeter } = board;
  const plots = preview ? board.interior : board.plots;
  const [lastRadius, setLastRadius] = useState(radius);
  const reveal = radius > lastRadius && !preview;
  useLayoutEffect(() => {
    if (radius === lastRadius) return;
    const timer = window.setTimeout(() => setLastRadius(radius), 960);
    return () => window.clearTimeout(timer);
  }, [radius, lastRadius]);
  const [over, hover] = useState(null);
  const [lastFocus, setLastFocus] = useState(null);
  const active = plan ?? moves.get(over);
  const ghost = new Map(plan?.missing?.map(slot => [slot.key, slot.type]));
  const cells = domain.cells;
  const target = key => type && canPlaceTile(domain, key) && (!plan || plan.next?.key === key);
  const enabled = key => Boolean(cells[key] || target(key));
  const follow = plan?.next?.key ?? plan?.missing?.[0]?.key ?? plan?.keys[0] ?? selected;
  const destination = [follow, ...(plan?.keys ?? []), selected, moves.keys().next().value]
    .find(key => key && enabled(key)) ?? plots.find(p => target(p.key))?.key ?? '0,0';
  const entry = lastFocus && enabled(lastFocus) ? lastFocus : destination;
  const label = type => tileName(type, uk) + (isRareTile(type) ? (uk ? ' · Рідкісна земля' : ' · Rare land') : '');
  const title = key => {
    const cell = cells[key];
    if (cell) return label(cell.type) + (!plan && readyKeys.has(key) ? (uk ? ' · Є комбінація' : ' · Recipe ready') : '');
    const result = plan ? plan.missing?.length === 1 && plan.recipe : moves.get(key)?.recipe;
    if (target(key)) {
      return (uk ? 'Розмістити' : 'Place') + ' · ' + label(type) +
        (result ? ' → ' + tileName(result.id, uk) : '');
    }
    return uk ? 'Вільна ділянка' : 'Empty plot';
  };
  const step = (e, plot) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    // Sparse boards can have two equally close diagonal neighbours. Page
    // keys give an explicit path to every enabled plot without extra tab stops.
    if (e.key === 'PageDown' || e.key === 'PageUp') {
      e.preventDefault();
      const buttons = Array.from(e.currentTarget.parentElement.children).filter(button => !button.disabled);
      const delta = e.key === 'PageDown' ? 1 : -1;
      buttons[(buttons.indexOf(e.currentTarget) + delta + buttons.length) % buttons.length].focus();
      return;
    }
    const dir = directions[e.key];
    if (!dir) return;
    e.preventDefault();
    const next = adjacentPlot(plots, plot, dir, enabled);
    if (next) e.currentTarget.parentElement.children[plots.indexOf(next)].focus();
  };
  return (
    <MapViewport {...{ board, preview, reveal, follow, destination, uk }}>
      <svg className={'land-atlas' + (plan ? ' planning' : selected ? ' inspecting' : '')} viewBox={'0 0 ' + mapWidth + ' ' + mapHeight} aria-hidden="true">
        <defs>
          <linearGradient id="land-gilt" x2="0" y2="1">
            <stop stopColor="#fff3b1" /><stop offset=".58" stopColor="#cca556" /><stop offset="1" stopColor="#8e642c" />
          </linearGradient>
          <linearGradient id="land-mist" x2=".3" y2="1">
            <stop stopColor="#355775" stopOpacity=".8" /><stop offset="1" stopColor="#11283d" stopOpacity=".95" />
          </linearGradient>
          <linearGradient id="land-gem" x2=".4" y2="1">
            <stop stopColor="#efffff" /><stop offset=".4" stopColor="#6beee8" /><stop offset="1" stopColor="#af8aff" />
          </linearGradient>
          <clipPath id="land-cut"><polygon points={hexagon} /></clipPath>
          <clipPath id="land-bounds"><path d={perimeter} /></clipPath>
        </defs>
        <path d={perimeter} fill="#0e1a2b" stroke="#172235" strokeWidth="9" transform="translate(0 5)" />
        <path d={perimeter} fill="none" stroke="url(#land-gilt)" strokeWidth="4" />
        <image href={tileArt('atlas')} x="0" y="0" width={mapWidth} height={mapHeight}
          clipPath="url(#land-bounds)" preserveAspectRatio="xMidYMid slice" />
        {plots.map(({ x, y, key }) => {
          if (cells[key]) return null;
          const allowed = canPlaceTile(domain, key);
          const hint = ghost.get(key);
          const match = target(key) && (plan ? plan.missing.length === 1 : moves.has(key));
          const hovering = over === key && target(key) && type;
          return (
            <g key={key} transform={'translate(' + x + ' ' + y + ')'}
              className={['land-plot', allowed && 'open', target(key) && 'placing', match && 'promising',
                over === key && 'aim', hint && 'hint', plan?.next?.key === key && 'next'].filter(Boolean).join(' ')}>
              <polygon points={hexagon} className="land-bed" />
              {(hint || hovering) &&
                <image href={tileArt(hovering || hint)} x="-50" y="-50" width="100" height="100"
                  opacity={hovering ? .85 : .43} clipPath="url(#land-cut)" />}
              {isRareTile(hovering || hint) && <RareMark />}
              <polygon points={hexagon} className="land-outline" />
              {match ? <Star /> : target(key) && !hovering
                ? <path d="M-7 0H7M0-7V7" className="land-plus" />
                : !allowed && !hint && <path d="M0-3 2 0 0 3 -2 0Z" fill="#cee9fc50" />}
            </g>
          );
        })}
        {mapRegions(cells, board).map(region => (
          <Region key={region.id + ':' + region.type + (region.type === 'keep' ? domain.level : '')}
            region={region} undead={undead} placed={placed} level={domain.level} over={over} selected={selected}
            active={active?.keys} />
        ))}
        {(preview || reveal) && <Frontier board={board} preview={preview} />}
        {active && active.recipe.kind !== 'complex' && plots.filter(p => active.keys[0] === p.key).map(p =>
          <g key={p.key} transform={'translate(' + p.x + ' ' + (p.y - 32) + ')'}>
            <path d="M0-16 14-8V8L0 16 -14 8V-8Z" fill="#122237" stroke="#ffdc86" strokeWidth="2" />
            <path d="M0-9 8 0 0 9 -8 0Z" fill="#ffdc86" />
          </g>
        )}
        {!plan && plots.filter(p => readyKeys.has(p.key) && !active?.keys.includes(p.key)).map(p =>
          <g key={p.key} transform={'translate(' + p.x + ' ' + (p.y - 28) + ')'}>
            <circle r="14" fill="#0d2838" stroke="#a4e3ff" strokeWidth="2" />
            <path d="M-7 0 -2 5 8-6" fill="none" stroke="#cff6ff" strokeWidth="3.6" strokeLinecap="round" />
          </g>
        )}
      </svg>
      <div className="land-hit" role="group" aria-label={(uk ? 'Карта володінь' : 'Domain map') +
        (preview ? (uk ? ' · Попередній перегляд розширення +' : ' · Expansion preview +') + board.ring.length : '')}
        aria-description={uk
          ? 'Стрілки або Page Up і Page Down переміщують фокус. Home — резиденція, End — наступна ділянка. Плюс і мінус змінюють масштаб, 0 показує всю карту.'
          : 'Move with the arrow keys or Page Up and Page Down. Home focuses the keep, End the next plot. Plus and minus zoom, 0 fits the map.'}>
        {plots.map((plot, i) => {
          const { x, y, key } = plot;
          return <button type="button" key={key} data-plot={key} title={title(key)}
            aria-label={title(key) + ' · ' + (i + 1)} aria-pressed={selected === key}
            disabled={!enabled(key)} tabIndex={entry === key ? 0 : -1}
            style={{ left: (x - 50) * 100 / mapWidth + '%', top: (y - 50) * 100 / mapHeight + '%',
              width: 10000 / mapWidth + '%', height: 10000 / mapHeight + '%' }}
            onPointerEnter={e => { if (e.pointerType === 'mouse') hover(key); }}
            onPointerLeave={() => hover(null)}
            onFocus={() => { setLastFocus(key); hover(key); }} onBlur={() => { setLastFocus(null); hover(null); }}
            onKeyDown={e => step(e, plot)}
            onClick={() => { hover(null); pick(key); }} />;
        })}
      </div>
    </MapViewport>
  );
}
