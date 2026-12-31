/* eslint-disable react/prop-types */
import { useEffect, useState, useRef } from 'react';
import { translate } from '../i18n';
import { art, landscape } from './art';
import { Icon, Layer, LordFace, Sigil } from './Insignia';
import { Court, Title } from './Court';
import { Camp } from './Camp';
import { Domain } from './domain/Domain';
import { RecipeBook } from './domain/RecipeBook';
import { Codex } from './Codex';
import { Formation, Marches } from './Marches';
import { Arena } from './Arena';
import { nextShowcase, showcaseBattle } from './showcase';
import { Aftermath } from './Aftermath';
import { MotionLimit, usePreferences, sound } from './world';
import './realm.css';
import './court.css';
import './camp.css';
import './marches.css';
import './arena.css';
import './dialogs.css';
import './annex.css';
import './profile.css';
import './domain/domain.css';
import './domain/frontier.css';

function Atmosphere({ scene, background, reduced, scenery }) {
  useEffect(() => {
    const node = scenery.current;
    node.style.removeProperty('--drift-x');
    node.style.removeProperty('--drift-y');
    if (reduced || scene === 'arena') return;
    const track = e => {
      if (e.pointerType !== 'mouse') return;
      node.style.setProperty('--drift-x', `${(e.clientX / window.innerWidth - 0.5) * -14}px`);
      node.style.setProperty('--drift-y', `${(e.clientY / window.innerHeight - 0.5) * -9}px`);
    };
    window.addEventListener('pointermove', track, { passive: true });
    return () => window.removeEventListener('pointermove', track);
  }, [reduced, scene, scenery]);
  return (
    <div className={'atmosphere weather-' + background} ref={scenery} aria-hidden="true">
      <img key={background} className="horizon" src={art(background)} alt="" fetchPriority="high" />
      {scene === 'menu' && <div className="beacon" />}
      {!reduced && scene !== 'paths' && scene !== 'domain' && (
        <div className="embers">
          {Array.from({ length: 32 }, (_, i) => (
            <i
              key={i}
              style={{
                left: ((i * 73) % 100) + '%',
                bottom: ((i * 41) % 84) + '%',
                animationDelay: -(i % 13) + 's',
                animationDuration: 6 + (i % 7) + 's'
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function Fullscreen({ uk, option = false }) {
  const [canExpand, setCanExpand] = useState(document.fullscreenEnabled);
  const [fullScreen, setFullScreen] = useState(Boolean(document.fullscreenElement));
  useEffect(() => {
    const sync = () => setFullScreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);
  const full = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      setCanExpand(false);
    }
  };
  if (!canExpand) return null;
  const label = uk ? 'На весь екран' : 'Full screen';
  return (
    <button
      className={option ? 'pref-toggle' : 'r-icon'}
      aria-label={label}
      aria-pressed={fullScreen}
      onClick={full}
    >
      {option ? (
        <>
          {label}
          <i />
        </>
      ) : (
        <Icon name="expand" />
      )}
    </button>
  );
}

function Controls({ prefs, update, language, uk }) {
  return (
    <div className="realm-switches">
      {language}
      <button
        className="r-icon"
        aria-label={uk ? 'Звукові ефекти' : 'Sound effects'}
        aria-pressed={prefs.sound}
        onClick={() => {
          update({ sound: !prefs.sound });
          if (!prefs.sound) sound('coin');
        }}
      >
        <Icon name={prefs.sound ? 'sound' : 'mute'} />
      </button>
      <Fullscreen uk={uk} />
    </div>
  );
}

function CampHeader({ t, uk, run, lord, leadership, limit, details, open }) {
  const resources = [
    ['heart', 'lives', run.lives],
    ['gold', 'gold', run.gold],
    ...(lord.primaryFaction === 'necropolis' || lord.secondaryFactions?.includes('necropolis')
      ? [['flask', 'ingredients', run.necromancyIngredients]]
      : []),
    ['wood', 'wood', run.domain.wood],
    ['crown', 'leadership', `${leadership}/${limit}`],
    ['flag', 'difficulty', run.difficulty]
  ];
  return (
    <header className="camp-header">
      <button className="commander" onClick={details} aria-label={t('lord.openProfile', { name: lord.name })}>
        <LordFace lord={lord} />
        <span>
          {lord.name}
          <small>
            {t('lord.level')} {lord.level}
            {lord.skillPoints > 0 && <b> +{lord.skillPoints} SP</b>}
          </small>
        </span>
      </button>
      <section className="purse" aria-label={t('campaign.resourcesLabel')}>
        {resources.map(([icon, key, value]) => (
          <span
            key={key}
            title={
              key === 'wood'
                ? (uk ? 'Деревина для резиденції та розширення володінь' : 'Wood for keep upgrades and expansion')
                : key === 'lives'
                  ? uk
                    ? 'Поразка коштує одного життя'
                    : 'A defeat costs one life'
                  : t('campaign.' + key)
            }
          >
            <Icon name={icon} />
            <span>
              <small>{key === 'wood' ? (uk ? 'Деревина' : 'Wood') : t('campaign.' + key)}</small>
              {value}
            </span>
          </span>
        ))}
      </section>
      <button className="r-icon" onClick={() => open('options')} aria-label={t('menu.settings')}>
        <Icon name="menu" />
      </button>
    </header>
  );
}

function Options({ go, game, uk, run, prefs, update, close, t, language, reset }) {
  const [confirm, setConfirm] = useState(false);
  return (
    <article className="realm-options" role="dialog" aria-modal="true" aria-label={t('menu.settings')}>
      <button className="r-icon" onClick={close} aria-label={uk ? 'Закрити' : 'Close'}>
        <Icon name="close" />
      </button>
      <div className="r-options-scroll">
        <div>
          <Sigil />
          <h2>{t('menu.settings')}</h2>
          {language}
          {game && <Fullscreen uk={uk} option />}
          {[
            ['sound', uk ? 'Звукові ефекти' : 'Sound effects'],
            ['reduced', uk ? 'Зменшити рух' : 'Reduce motion'],
            ['camera', uk ? 'Динамічна камера' : 'Follow action', prefs.reduced],
            ['duel', uk ? 'Вступ перед боєм' : 'Battle opening', prefs.reduced]
          ].map(([pref, label, disabled]) => (
            <button
              className="pref-toggle"
              key={pref}
              disabled={disabled}
              aria-pressed={prefs[pref] && !disabled}
              onClick={() => update({ [pref]: !prefs[pref] })}
            >
              {label}
              <i />
            </button>
          ))}
          <small>{t('menu.currentSeed', { seed: run.seed })}</small>
          {game && (
            <>
              <button className="r-secondary" onClick={() => go('menu')}>
                {t('campaign.backToMenu')}
              </button>
              {run.phase === 'hub' && (
                <button className="r-quiet danger" onClick={() => (confirm ? reset() : setConfirm(true))}>
                  {confirm ? (uk ? 'Підтвердити скидання' : 'Confirm reset') : uk ? 'Скинути забіг' : 'Reset run'}
                </button>
              )}
            </>
          )}
          <button className="r-gold" onClick={close}>
            {uk ? 'Готово' : 'Done'}
          </button>
        </div>
      </div>
    </article>
  );
}

export function Realm(props) {
  const {
    locale,
    screen,
    run,
    lord,
    view,
    navigate,
    setView,
    startNewRun,
    dialog,
    details,
    playback,
    lastBattle,
    status,
    dismissNotice,
    saveNotice,
    issue,
    reset
  } = props;
  const [prefs, update] = usePreferences();
  const scenery = useRef(null);
  const returnFocus = useRef(null);
  const [overlay, open] = useState('');
  const [bookmark, mark] = useState(null);
  const [domainGuide, rememberGuide] = useState(null);
  const [arrival, noteArrival] = useState(null);
  const proceed = target => {
    if (lastBattle?.tileRewards?.length) noteArrival({ cells: run.domain.cells, tiles: lastBattle.tileRewards });
    props.proceed(target);
  };
  const leaveDomain = target => {
    noteArrival(null);
    setView(target);
  };
  const [exhibition, exhibit] = useState(() =>
    screen === 'menu'
      ? showcaseBattle(Number(new window.URLSearchParams(window.location.search).get('showcase')))
      : null
  );
  function switchShowcase(direction) {
    const number = nextShowcase(exhibition.number, direction);
    const upcoming = showcaseBattle(number);
    if (!upcoming) return;
    exhibit(upcoming);
    const url = new window.URL(window.location.href);
    if (url.searchParams.has('showcase')) {
      url.searchParams.set('showcase', String(number));
      window.history.replaceState(null, '', url);
    }
  }
  function leaveShowcase() {
    exhibit(null);
    const url = new window.URL(window.location.href);
    if (url.searchParams.has('showcase')) {
      url.searchParams.delete('showcase');
      window.history.replaceState(null, '', url);
    }
  }
  const review = index => {
    mark(Number.isInteger(index) ? { report: lastBattle, index } : null);
    props.replay(index);
  };
  const uk = locale === 'uk';
  const t = (key, values) => translate(locale, key, values);
  const game = screen === 'game';
  const scene = exhibition
    ? 'arena'
    : !game
      ? screen
      : playback
        ? 'arena'
        : view === 'results' && lastBattle
          ? 'results'
          : run.phase === 'game_over'
            ? 'over'
            : view;
  const background = {
    menu: 'crowns',
    faction: 'crowns',
    paths: 'marches',
    domain: lord.primaryFaction === 'necropolis' ? 'domain/veil' : 'domain/vista',
    over: 'pass',
    results: landscape(lastBattle?.path.id),
    arena: landscape((exhibition?.playback ?? playback)?.report.path.id),
    hub: lord.primaryFaction === 'necropolis' ? 'crypt' : 'encampment',
    opponents: lord.primaryFaction === 'necropolis' ? 'pass' : 'crossing'
  }[scene];
  const go = target => {
    open('');
    navigate(target);
  };
  // Scout with the commander's own modifiers without changing the current
  // campaign, chosen route, or the unit selected in the player's garrison.
  const browse = (unit, commander, enemy) => open({ initialUnit: unit, lord: commander, enemy });
  const common = { ...props, uk, t, go, open, prefs, update, browse };
  const modal =
    dialog ||
    (overlay?.recipes && <RecipeBook {...overlay} run={run} uk={uk} close={() => open('')} />) ||
    (overlay?.initialUnit && <Codex {...overlay} uk={uk} onClose={() => open('')} />) ||
    (overlay === 'options' && (
      <Options
        {...common}
        game={game}
        reset={() => {
          open('');
          reset();
        }}
        close={() => open('')}
      />
    ));
  useEffect(() => {
    if (!saveNotice || issue) return;
    const timer = window.setTimeout(dismissNotice, 4800);
    return () => window.clearTimeout(timer);
  }, [saveNotice, issue, dismissNotice]);
  useEffect(() => {
    const back = e => {
      if (e.key !== 'Escape' || dialog || overlay?.initialUnit || e.defaultPrevented) return;
      if (overlay) open('');
      else if (scene === 'faction') navigate('menu');
      else if (scene === 'paths') setView('opponents');
      else if (scene === 'opponents') setView('hub');
      else if (scene === 'hub' || scene === 'menu') open('options');
    };
    window.addEventListener('keydown', back);
    return () => window.removeEventListener('keydown', back);
  }, [dialog, overlay, scene, navigate, setView]);
  return (
    <main
      className={`realm scene-${scene} ${prefs.reduced ? 'still' : ''} ${background === 'crypt' ? 'spectral' : ''}`}
      onClickCapture={e => {
        if (e.target.closest('button:enabled') && !e.target.closest('[aria-pressed="true"].r-icon')) sound();
      }}
    >
      <MotionLimit.Provider value={prefs.reduced}>
        <div
          className="realm-surface"
          inert={Boolean(modal)}
          onFocusCapture={event => {
            returnFocus.current = event.target;
          }}
        >
          <Atmosphere scenery={scenery} scene={scene} background={background} reduced={prefs.reduced} />
          {!game && !exhibition && <Controls {...common} />}
          {game && !playback && scene !== 'results' && <CampHeader {...common} />}
          {scene === 'menu' && <Title {...common} watch={() => exhibit(showcaseBattle())} />}
          {scene === 'faction' && <Court {...common} details={details} startNewRun={startNewRun} />}
          {scene === 'hub' && <Camp {...common} />}
          {scene === 'domain' && <Domain {...common} blocked={Boolean(modal)} domainGuide={domainGuide} rememberGuide={rememberGuide}
            spoils={arrival?.cells === run.domain.cells ? arrival.tiles : undefined} setView={leaveDomain} />}
          {scene === 'opponents' && <Formation {...common} />}
          {scene === 'paths' && <Marches {...common} domainGuide={domainGuide} />}
          {scene === 'arena' && (
            <Arena
              key={exhibition?.number ?? 'campaign'}
              switchShowcase={exhibition ? switchShowcase : undefined}
              {...common}
              {...exhibition}
              scenery={scenery}
              endPlayback={exhibition ? leaveShowcase : props.endPlayback}
            />
          )}
          {scene === 'results' && (
            <Aftermath
              {...common}
              proceed={proceed}
              replay={review}
              entry={bookmark?.report === lastBattle ? bookmark.index : null}
            />
          )}
          {scene === 'over' && (
            <section className="end-campaign">
              <img className="result-seal" src={art('crest-over')} alt="" />
              <h1>{t('campaign.completed')}</h1>
              <button className="r-gold" onClick={() => go('faction')}>
                {t('menu.newGame')}
              </button>
            </section>
          )}
          <div className="realm-frame" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </div>
          {!exhibition && status}
        </div>
        {modal && <Layer returnFocus={returnFocus}>{modal}</Layer>}
      </MotionLimit.Provider>
    </main>
  );
}
