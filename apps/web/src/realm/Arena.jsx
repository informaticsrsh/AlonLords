/* eslint-disable react/prop-types */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { localizeEnemyArmy, localizePath } from '../i18n';
import { buildTimeline, eventName, repeatedImmunity, roundStops, turnForEvent } from './timeline';
import { cameraAt, cameraViews } from './camera';
import { paint, loadSprites } from './paint';
import { contact, release, shoots } from './motion';
import { effectText, term } from './combatCopy';
import { AbilityMark, Bar, Face, Icon, LordFace } from './Insignia';
import { amount, art, canHarvest, commanderPortrait, lordArt, roman } from './art';
import { sound } from './world';

function Duel({ left, right, path, uk, curtain, skip }) {
  return (
    <button className="duel" ref={curtain} onClick={skip} aria-label={uk ? 'Пропустити вступ' : 'Skip opening'}>
      {[left, right].map((leader, i) => (
        <span className={i ? 'challenger' : 'defender'} key={leader.id}>
          <img alt="" src={lordArt(leader.id)} draggable="false" />
          <b>{leader.name}</b>
        </span>
      ))}
      <i className="clash">
        <Icon name="army" />
      </i>
      <span className="duel-place">
        <i />
        {path.name}
        <i />
      </span>
    </button>
  );
}

function ArmyMeter({ side, frame, leader, mana, max }) {
  const units = [...frame.units.values()].filter(u => u.side === side);
  const living = units.filter(u => u.hp > 0).length;
  const hp = units.reduce((sum, u) => sum + u.hp, 0);
  const total = units.reduce((sum, u) => sum + u.maxHp, 0);
  return (
    <section className={`army-meter ${side}`}>
      <LordFace lord={leader} />
      <div>
        <b>{leader.name}</b>
        <Bar value={hp} max={total} />
        <span>
          <Icon name="shield" />
          {living}/{units.length}
          {mana != null && (
            <>
              <Icon name="crystal" />
              {amount(mana)}/{max}
            </>
          )}
        </span>
      </div>
    </section>
  );
}

function FieldNotes({ unit, uk, onClose }) {
  const info = unit.definition;
  const effects = unit.effects ?? [];
  const abilities =
    info.combat?.actions.map(a => a.name).join(' · ') ?? eventName({ actionId: 'summon_strike' }, unit, uk);
  return (
    <aside className={'field-notes ' + unit.side} role="status">
      <header>
        <Face unit={info} />
        <div>
          <small className="kicker">
            {unit.side === 'ally' ? (uk ? 'Ваш загін' : 'Your company') : uk ? 'Противник' : 'Enemy'} ·{' '}
            {roman(info.tier)}
          </small>
          <h3>{info.name}</h3>
        </div>
        <button className="r-icon" aria-label={uk ? 'Закрити' : 'Close'} onClick={onClose}>
          <Icon name="close" />
        </button>
      </header>
      <Bar value={unit.hp} max={unit.maxHp} />
      <strong>
        {amount(unit.hp)} / {amount(unit.maxHp)} HP
      </strong>
      {unit.position && (
        <span>
          {' '}
          · {uk ? 'Позиція' : 'Position'} {unit.position.row + 1} × {unit.position.column + 1}
        </span>
      )}
      {unit.attackSpeed > 0 && (
        <p className="initiative">
          <Icon name="speed" />
          {uk ? 'Швидкість' : 'Speed'} {amount(unit.attackSpeed)}
          {info.role && <> · {term(info.role, uk)}</>}
        </p>
      )}
      {abilities && (
        <p className="field-abilities">
          <Icon name="sword" />
          {abilities}
        </p>
      )}
      {effects.map((effect, i) => (
        <p key={i} className={'condition ' + effect.kind}>
          <Icon name={effect.kind === 'buff' ? 'shield' : 'skull'} />
          {effectText(effect, uk)}
        </p>
      ))}
    </aside>
  );
}

function TimelineTrack({ frames, index, seek, uk }) {
  const [hover, preview] = useState(null);
  const [focus, setFocus] = useState(false);
  const last = frames.length - 1;
  const stops = useMemo(() => roundStops(frames), [frames]);
  const position = step => (last ? (100 * step) / last + '%' : '0%');
  const describe = step => {
    const turn = frames[step],
      actor = turn.units.get(turn.actorId);
    const label = (uk ? 'Раунд ' : 'Round ') + turn.round + (actor ? ' · ' + actor.definition.name : '');
    return { actor, label, action: eventName(turn.primary, actor, uk) };
  };
  const current = describe(index);
  const step = hover ?? (focus ? index : null);
  const tip = step == null ? null : describe(step);
  const track = e => {
    if (e.pointerType === 'touch' && !e.buttons) return;
    const { left, width } = e.currentTarget.getBoundingClientRect();
    // A range thumb travels between centres, seven CSS pixels from either edge.
    const fraction = (e.clientX - left - 7) / Math.max(1, width - 14);
    preview(Math.round(Math.min(1, Math.max(0, fraction)) * last));
  };
  return (
    <div className="r-timeline">
      <div className="round-track" aria-hidden="true">
        {stops.map(i => (
          <i key={i} className={i <= index ? 'past' : ''} style={{ left: position(i) }} />
        ))}
        {tip && (
          <div className="turn-tip" style={{ '--at': position(step) }}>
            {tip.actor && <Face unit={tip.actor.definition} />}
            <div>
              <small>{tip.label}</small>
              <b>{tip.action}</b>
            </div>
          </div>
        )}
      </div>
      <input
        type="range"
        aria-label={uk ? 'Хід бою' : 'Battle timeline'}
        aria-valuetext={current.label + ' · ' + current.action}
        min={0}
        max={last}
        value={index}
        onChange={e => seek(Number(e.target.value))}
        onPointerDown={track}
        onPointerMove={track}
        onPointerLeave={() => preview(null)}
        onPointerUp={e => {
          if (e.pointerType !== 'mouse') preview(null);
        }}
        onPointerCancel={() => preview(null)}
        onFocus={e => setFocus(e.target.matches(':focus-visible'))}
        onBlur={() => {
          setFocus(false);
          preview(null);
        }}
        onKeyDown={e => {
          preview(null);
          setFocus(e.key !== 'Escape');
        }}
        style={{ '--progress': position(index) }}
      />
    </div>
  );
}

export function Arena({ uk, t, playback, endPlayback, lord, prefs, update, scenery, switchShowcase, run }) {
  const garrison = playback.showcase ? undefined : run.army;
  const { frames, layout } = useMemo(() => buildTimeline(playback, uk, garrison), [playback, uk, garrison]);
  const { battle, report } = playback;
  const shortcut = useMemo(
    () => playback.isReplay || playback.showcase ? null : repeatedImmunity(frames, report.outcome),
    [frames, report.outcome, playback.isReplay, playback.showcase]
  );
  const [skipped, setSkipped] = useState(0);
  const first = turnForEvent(frames, playback.startAtEvent);
  const [index, setIndex] = useState(first);
  const [announced, announce] = useState(first);
  const [paused, pause] = useState(first > 0);
  const [finished, finish] = useState(false);
  const [opening, open] = useState(() =>
    Boolean(
      !first &&
        !prefs.reduced &&
        prefs.duel &&
        commanderPortrait(lord.id) &&
        commanderPortrait(report.enemyArmy?.lord?.id)
    )
  );
  const curtain = useRef(null);
  const [inspecting, inspect] = useState(null);
  const [revision, redraw] = useState(0);
  const buttons = useRef(new Map());
  const [speed, rate] = useState(1);
  const follow = prefs.camera && !prefs.reduced && speed <= 1;
  const cameraText =
    speed > 1
      ? uk
        ? 'Камера нерухома на високій швидкості'
        : 'Camera fixed at high speed'
      : uk
        ? 'Динамічна камера'
        : 'Follow action';
  const [error, setError] = useState(false);
  const [attempt, retry] = useState(0);
  const [images, setImages] = useState(null);
  const canvas = useRef(null);
  const playhead = useRef({ step: first, portion: first ? 0.64 : 0 });
  const end = useRef(endPlayback);
  useEffect(() => {
    end.current = endPlayback;
  }, [endPlayback]);
  const frame = frames[index];
  const last = frames.length - 1;
  const turn = frames[announced];
  const actor = turn.units.get(turn.actorId);
  const target = turn.units.get(turn.targetId);
  const selected = frame.units.get(inspecting);
  const pauseLabel = finished
    ? t('menu.watchAgain')
    : paused
      ? uk
        ? 'Продовжити'
        : 'Resume'
      : uk
        ? 'Пауза'
        : 'Pause';
  const seek = useCallback(step => {
    open(false);
    setSkipped(0);
    finish(false);
    playhead.current = { step, portion: step === 0 ? 0 : 0.64 };
    announce(step);
    setIndex(step);
    inspect(null);
    redraw(x => x + 1);
    pause(true);
  }, []);
  const togglePause = useCallback(() => {
    if (finished) {
      seek(0);
      pause(false);
      return;
    }
    open(false);
    inspect(null);
    pause(value => !value);
  }, [finished, seek]);
  const opponent = localizeEnemyArmy(report.enemyArmy, report.path.id);
  const path = localizePath(report.path);

  useEffect(() => {
    let live = true;
    const units = [...frames.at(-1).units.values()];
    const show = result => {
      if (live) setImages(result);
    };
    loadSprites(units, report.path.id === 'risky', show)
      .then(show)
      .catch(() => {
        if (live) setError(true);
      });
    return () => {
      live = false;
    };
  }, [frames, report.path.id, attempt]);
  useEffect(() => {
    const toggle = e => {
      if (e.code === 'Space' && !['BUTTON', 'INPUT', 'SELECT'].includes(e.target.tagName)) {
        e.preventDefault();
        togglePause();
      }
      if (e.key === 'Escape') {
        open(false);
        inspect(null);
        pause(true);
      }
    };
    window.addEventListener('keydown', toggle);
    return () => window.removeEventListener('keydown', toggle);
  }, [togglePause]);
  useEffect(() => {
    if (!images) return;
    const node = canvas.current,
      ctx = node.getContext('2d');
    const cursor = playhead.current;
    const backdrop = scenery.current;
    let width, height, id, previous, views;
    function render() {
      const next = frames[cursor.step],
        before = frames[Math.max(0, cursor.step - 1)];
      if (!width || !height) return;
      if (curtain.current) {
        const p = cursor.step ? 1 : cursor.portion;
        // Sample the wipe on the battle clock too. Hiding the browser tab or
        // pausing the replay never leaves a wall-clock animation running.
        const exit = Math.max(0, (p - 0.79) / 0.21);
        const enter = Math.max(0, 1 - p / 0.2);
        curtain.current.style.setProperty('--part', String(enter ** 3 + exit ** 2));
        curtain.current.style.opacity = String(1 - exit);
      }
      const view = cameraAt(views, cursor.step, cursor.portion);
      const { zoom } = view;
      backdrop.style.transform = 'matrix(' + [zoom, 0, 0, zoom, view.x, view.y].join(',') + ')';
      ctx.save();
      ctx.translate(view.x, view.y);
      ctx.scale(zoom, zoom);
      const bodies = paint(
        ctx,
        width,
        height,
        images,
        layout,
        before,
        next,
        cursor.portion,
        prefs.reduced,
        uk,
        cursor.step
      );
      ctx.restore();
      // Only hit targets move with the canvas. They are also real focusable
      // controls, so every living combatant is inspectable without a mouse.
      for (const [id, button] of buttons.current) {
        const body = bodies.find(b => b.unit.id === id && b.unit.hp > 0);
        if (button.hidden === !!body) button.hidden = !body;
        if (!body) continue;
        const x = body.x * zoom + view.x,
          y = body.y * zoom + view.y,
          h = body.h * zoom;
        const w = Math.max(31, h * 0.58);
        const box =
          'width:' +
          w +
          'px;height:' +
          h +
          'px;transform:translate(' +
          (x - w / 2) +
          'px,' +
          (y - h) +
          'px);z-index:' +
          (id === next.actorId ? 2 : 1);
        if (button.dataset.box !== box) {
          button.style.cssText = box;
          button.dataset.box = box;
        }
      }
    }
    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = node.clientWidth;
      height = node.clientHeight;
      node.width = Math.round(width * dpr);
      node.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      views = follow && width && height ? cameraViews(frames, layout, width, height) : null;
      render();
    }
    function tick(time) {
      const dt = previous == null ? 0 : Math.min(time - previous, 80) * speed;
      previous = time;
      const next = frames[cursor.step];
      const duration = !cursor.step
        ? opening
          ? 1850
          : 1000
        : !next.primary?.actionId
          ? 580
          : next.melee
            ? 1160
            : 1260;
      const fraction = cursor.portion;
      cursor.portion += dt / duration;
      if (opening && !cursor.step && fraction < 0.13 && cursor.portion >= 0.13) sound('banner');
      const bow = next.primary?.type === 'damage' && shoots(next.units.get(next.actorId)?.unitId);
      const windup = bow ? release : 0.19;
      if (cursor.step && fraction < windup && cursor.portion >= windup && next.primary?.actionId)
        sound(bow ? 'bow' : 'rush');
      if (cursor.step && fraction < contact && cursor.portion >= contact) {
        setIndex(cursor.step);
        if (next.primary?.actionId)
          sound(next.primary.isEvaded ? 'rush' : bow ? 'pierce' : next.melee ? 'impact' : 'magic');
      }
      if (cursor.portion >= 1) {
        if (cursor.step === frames.length - 1) {
          if (playback.showcase) {
            cursor.portion = 1;
            pause(true);
            finish(true);
            sound('banner');
          } else end.current();
          return;
        }
        if (opening) open(false);
        if (cursor.step === shortcut?.from) {
          cursor.step = shortcut.to;
          setSkipped(shortcut.skipped);
        } else cursor.step++;
        announce(cursor.step);
        cursor.portion = 0;
      }
      render();
      id = window.requestAnimationFrame(tick);
    }
    resize();
    const observer = new window.ResizeObserver(resize);
    observer.observe(node);
    if (!paused) id = window.requestAnimationFrame(tick);
    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(id);
      backdrop.style.removeProperty('transform');
    };
  }, [
    images,
    frames,
    shortcut,
    layout,
    paused,
    speed,
    prefs.reduced,
    uk,
    revision,
    follow,
    scenery,
    opening,
    playback.showcase
  ]);

  const title = playback.showcase
    ? t('menu.showcase')
    : playback.isReplay
      ? uk
        ? 'Повтор бою'
        : 'Replay'
      : uk
        ? 'Автобій'
        : 'Auto-battle';
  return (
    <section className={`live-arena ${paused ? 'on-hold' : ''}`} aria-label={title} data-lanes={layout.density}>
      <canvas ref={canvas} aria-label={uk ? 'Поле бою' : 'Battlefield'} />
      <div className="actor-buttons" inert={opening && !error}>
        {[...frames.at(-1).units.values()].map(unit => {
          const current = frame.units.get(unit.id);
          const side = unit.side === 'ally' ? (uk ? 'Союзник' : 'Ally') : uk ? 'Противник' : 'Enemy';
          const label = side + ' · ' + unit.definition.name + ' · ' + amount(current?.hp ?? 0) + ' HP';
          return (
            <button
              key={unit.id}
              ref={button => {
                if (button) buttons.current.set(unit.id, button);
                else buttons.current.delete(unit.id);
              }}
              className="battle-piece"
              aria-label={label}
              title={label}
              aria-pressed={inspecting === unit.id}
              onFocus={e => {
                if (e.target.matches(':focus-visible')) pause(true);
              }}
              onClick={() => {
                pause(true);
                inspect(inspecting === unit.id ? null : unit.id);
              }}
            />
          );
        })}
      </div>
      <header>
        <ArmyMeter
          side="ally"
          frame={frame}
          leader={lord}
          mana={frame.mana}
          max={battle.allyCrystal?.manaMax ?? report.crystal.manaMax}
        />
        <div className="round-banner">
          <small className="kicker">{title}</small>
          <h2>
            {uk ? 'Раунд' : 'Round'} {turn.round}
          </h2>
          <span>{path.name}</span>
          {switchShowcase && (
            <div className="showcase-arrows" inert={opening && !error}>
              {[-1, 1].map(direction => {
                const hint =
                  direction < 0
                    ? uk
                      ? 'Попередній показовий бій'
                      : 'Previous exhibition battle'
                    : uk
                      ? 'Наступний показовий бій'
                      : 'Next exhibition battle';
                return (
                  <button key={direction} aria-label={hint} title={hint} onClick={() => switchShowcase(direction)}>
                    <Icon name={direction < 0 ? 'back' : 'arrow'} />
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <ArmyMeter
          side="enemy"
          frame={frame}
          leader={opponent?.lord ?? { name: uk ? 'Противник' : 'Enemy' }}
          mana={frame.enemyMana}
          max={battle.enemyCrystal?.manaMax}
        />
        {!finished && (
          <div className="live-caption" key={announced}>
            {turn.action && <AbilityMark action={turn.action} />}
            <div>
              <span>
                {skipped
                  ? (uk ? 'Пропущено однакових ударів · ' : 'Identical hits skipped · ') + skipped
                  : (actor?.definition.name ?? '') + (target && target !== actor ? ' → ' + target.definition.name : '')}
              </span>
              <b>{turn.primary?.isImmune && announced === index
                ? (uk ? 'Імунітет · ' : 'Immune · ') + term(turn.primary.damageType, uk)
                : eventName(turn.primary, actor, uk)}</b>
            </div>
          </div>
        )}
      </header>
      {(!images || error) && (
        <div role="status" className="loading-scene">
          {error
            ? playback.showcase
              ? uk
                ? 'Не вдалося завантажити бійців'
                : 'Sprites unavailable'
              : uk
                ? 'Не вдалося завантажити бійців. Підсумок збережено.'
                : 'Sprites unavailable. Battle result saved.'
            : uk
              ? 'Війська займають позиції…'
              : 'Armies take position…'}
          {error && (
            <button
              className="r-secondary"
              onClick={() => {
                setError(false);
                retry(i => i + 1);
              }}
            >
              <Icon name="replay" />
              {uk ? 'Завантажити ще раз' : 'Retry loading'}
            </button>
          )}
        </div>
      )}
      {finished && (
        <div className="exhibition-end" role="status">
          <img alt="" src={art('crest-' + report.outcome)} />
          <h2>
            {
              (uk
                ? { victory: 'Перемога', defeat: 'Поразка', draw: 'Нічия' }
                : { victory: 'Victory', defeat: 'Defeat', draw: 'Draw' })[report.outcome]
            }
          </h2>
          {switchShowcase && (
            <button className="r-secondary" onClick={() => switchShowcase(1)}>
              {uk ? 'Наступний бій' : 'Next battle'}
              <Icon name="arrow" />
            </button>
          )}
        </div>
      )}
      {selected && <FieldNotes unit={selected} uk={uk} onClose={() => inspect(null)} />}
      {images && paused && !finished && !selected && (
        <p className="inspect-hint">{uk ? 'Торкніться бійця для огляду' : 'Select a combatant to inspect'}</p>
      )}
      {opening && images && !error && (
        <Duel
          left={lord}
          right={opponent.lord}
          path={path}
          uk={uk}
          curtain={curtain}
          skip={() => {
            playhead.current.portion = 1;
            open(false);
          }}
        />
      )}
      <footer className="transport">
        <TimelineTrack frames={frames} index={index} seek={seek} uk={uk} />
        <div className="battle-faith">
          <Icon name="sun" />
          <span>
            {uk ? 'Віра' : 'Faith'} {amount(frame.faith)}
          </span>
          {canHarvest(lord) && frame.ingredients != null && (
            <>
              <Icon name="flask" />
              {frame.ingredients}
            </>
          )}
        </div>
        <div className="transport-center">
          <button
            className="r-icon"
            aria-pressed={prefs.sound}
            aria-label={uk ? 'Звукові ефекти' : 'Sound effects'}
            onClick={() => update({ sound: !prefs.sound })}
          >
            <Icon name={prefs.sound ? 'sound' : 'mute'} />
          </button>
          {!prefs.reduced && (
            <button
              className="r-icon lens"
              title={cameraText}
              aria-pressed={follow}
              aria-label={cameraText}
              disabled={speed > 1}
              onClick={() => update({ camera: !prefs.camera })}
            >
              <Icon name="focus" />
            </button>
          )}
          <button
            className="r-icon"
            aria-label={uk ? 'Крок назад' : 'Step back'}
            disabled={!index}
            onClick={() => seek(index - 1)}
          >
            <Icon name="previous" />
          </button>
          <button className="r-secondary" aria-label={pauseLabel} onClick={togglePause}>
            <Icon name={finished ? 'replay' : paused ? 'play' : 'pause'} />
            <span>{pauseLabel}</span>
          </button>
          <button
            className="r-icon"
            aria-label={uk ? 'Крок уперед' : 'Step forward'}
            disabled={index >= last}
            onClick={() => seek(index + 1)}
          >
            <Icon name="next" />
          </button>
          <select
            aria-label={uk ? 'Швидкість' : 'Speed'}
            value={speed}
            onChange={e => {
              open(false);
              rate(Number(e.target.value));
            }}
          >
            {[0.5, 1, 2, 4].map(s => (
              <option value={s} key={s}>
                {s}×
              </option>
            ))}
          </select>
        </div>
        <button className="r-quiet skip" onClick={endPlayback}>
          {playback.showcase ? t('menu.leaveShowcase') : uk ? 'До підсумку' : 'Results'}
          <Icon name="next" />
        </button>
      </footer>
    </section>
  );
}
