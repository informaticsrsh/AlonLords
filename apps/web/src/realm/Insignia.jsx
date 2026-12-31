/* eslint-disable react/prop-types */
import { useEffect, useRef } from 'react';
import { art, portrait, commanderPortrait, roman } from './art';
import { badgeFrame } from './abilities';

const marks = {
  frontier: <path d="M4 22V3m0 2c6-6 10 5 17-1l-3 5 3 5c-7 6-11-5-17 1M1.5 22h5" />,
  jewel: <path d="m2 9 5-6h10l5 6-10 12zM2 9h20M12 3 8 9l4 12 4-12z" />,
  wood: (
    <>
      <path fill="#9f6337" stroke="#ffc786" d="M4 13 14 3c4-1 8 3 7 7L11 20Z" />
      <circle cx="7.5" cy="16.5" r="5" fill="#d59050" stroke="#ffda99" />
      <circle cx="7.5" cy="16.5" r="2" stroke="#714427" />
      <path stroke="#764725" d="m10 12 7-7m-5 11 6-6" />
    </>
  ),
  domain: <path d="M12 2 3 7v10l9 5 9-5V7zM7 16v-6l3 2V7h4v5l3-2v6z" />,
  keep: <path d="M3 21v-9l-1-2V6h3v2h2V6h2v4H15V6h2v2h2V6h3v4l-1 2v9H3ZM9 10V5l3-3 3 3v5M10 21v-4a2 2 0 0 1 4 0v4" />,
  swap: <path d="M3 8h17l-5-5m6 13H4l5 5" />,
  check: <path d="m4 12 5 5L20 6" />,
  crown: (
    <>
      <path d="m3 8 6 4 3-8 3 8 6-4-2.5 10h-13zM6 21h12" />
      <path d="m12 12 1.6 2-1.6 2-1.6-2z" fill="currentColor" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="5" />
      <path d="M12 1v4m0 14v4M1 12h4m14 0h4M4 4l3 3m10 10 3 3M4 20l3-3M17 7l3-3" />
      <circle cx="12" cy="12" r="2" fill="currentColor" />
    </>
  ),
  skull: (
    <>
      <path d="M9 21v-4l-4-2a8 8 0 1 1 14 0l-4 2v4zm3-3v2" />
      <path fill="currentColor" d="m7 10 3 1a1.5 1.5 0 0 1-3-1zm10 0-3 1a1.5 1.5 0 0 0 3-1z" />
    </>
  ),
  gold: (
    <>
      <circle cx="12" cy="12" r="9" fill="#cb8934" stroke="#f9df88" />
      <circle cx="12" cy="12" r="6.6" stroke="#86501b" />
      <path d="m12 7 3 5-3 5-3-5z" fill="#ffe49a" stroke="#fee49a" />
    </>
  ),
  heart: <path fill="#a73945" stroke="#ff9c86" d="M12 21 2.8 11C-1 4 7 1 12 7 17 1 25 4 21.2 11Z" />,
  mine: <path d="m2 20 6-13 4 6 3-10 7 17zm7 0 3-4 3 4M12 13l3 3" />,
  flask: <path d="M9 3h6m-5 0v6l-6 9q-1 3 2 3h12q3 0 2-3l-6-9V3M7 14h10" />,
  shield: <path d="m12 2 8 3v7q-1 6-8 10-7-4-8-10V5zm0 3v13m-5-9h10" />,
  sword: <path d="m3 21 5-5m-4-4 8 8m-6-6L17 3l5-1-1 5-11 11" />,
  army: (
    <>
      <path d="m2 3 5 1 15 15-3 3L4 7zM13 21l8-8M2 21l6-6m-5-2 8 8M14 8l4-4 4-1-1 4-4 4" />
    </>
  ),
  camp: <path d="m2 20 10-16 10 16zm6 0 4-8 4 8M10 2l2 2 2-2m-8 9L2 16m16-5 4 5" />,
  flag: <path d="M5 22V3l5-1 6 2 5-1v11l-5 1-6-2-5 1" />,
  book: <path d="M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15" />,
  tactic: <path d="M4 5h5m-5 7h14M4 19h8m4-17v6m-3-3h6M7 9v6m9 1 5 5m0-5-5 5" />,
  map: <path d="m2 5 7-2 6 3 7-3v16l-7 3-6-3-7 2zm7-2v16m6 3V6" />,
  crystal: <path d="m12 1 6 9-6 13-6-13zM6 10h12m-6 13V1" />,
  focus: (
    <>
      <path d="M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="12" cy="12" r="1" fill="currentColor" />
    </>
  ),
  speed: <path d="M20 3C11 2 7 8 6 17l-3 4 13-13m5-5-1 6-5 3 3 1-3 3-8 1" />,
  arrow: <path d="M2 12h19m-7-7 7 7-7 7M6 9l3 3-3 3" />,
  back: <path d="M22 12H3m7-7-7 7 7 7" />,
  menu: <path d="M3 6h18M3 12h18M3 18h18" />,
  close: <path d="M5 5l14 14M5 19 19 5" />,
  sound: <path d="M3 9h4l6-5v16l-6-5H3zM16 8q4 4 0 8m3-11q6 7 0 14" />,
  mute: <path d="M3 9h4l6-5v16l-6-5H3zM16 9l6 6m0-6-6 6" />,
  expand: <path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6" />,
  pause: <path strokeWidth="4" d="M8 4v16M16 4v16" />,
  play: <path fill="currentColor" d="m7 4 13 8-13 8z" />,
  next: <path d="m5 4 11 8-11 8zm14-1v18" />,
  previous: <path d="M19 4 8 12l11 8zM5 3v18" />,
  replay: <path d="M5 9a8 8 0 1 1 0 7M4 3v7h7" />,
  plus: <path d="M4 12h16M12 4v16" />
};
export function Icon({ name }) {
  return (
    <svg
      className={`insignia i-${name}`}
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {marks[name]}
    </svg>
  );
}

export function Sigil({ dark = false }) {
  return (
    <svg viewBox="0 0 144 76" aria-hidden="true" className="sigil">
      <g fill="currentColor">
        {[0, 1].map(index => (
          <g key={index} transform={index ? 'translate(144) scale(-1 1)' : ''}>
            <path d="M52 31Q30 32 3 12q10 17 40 24L15 30q10 11 30 11l-19-1q10 10 25 6l-12 5 15 1 9 6-12-21z" />
            <path d="M53 28Q27 26 8 12q17 9 42 12L34 12l22 11zM44 55q14 1 23 12l-10-5z" />
          </g>
        ))}
      </g>
      <g fill="none" stroke="currentColor" strokeWidth="1.3">
        <path d="M72 2 80 21 99 28 91 49 72 72 53 49 45 28 64 21z" />
        <path d="M72 14 82 32 72 57 62 32Z" fill="currentColor" />
        <path d="M72 14v43M62 32h20L72 14 62 32l10 25" stroke="#48301c" />
        <circle cx="72" cy="35" r="19" strokeDasharray={dark ? '2 2' : undefined} />
        <path d="m63 20-5-12 10 8m13 4 5-12-10 8M54 51l18 10 18-10" />
      </g>
    </svg>
  );
}

function StripFrame({ src, index, count }) {
  return <img src={src} style={{ width: count * 100 + '%', left: -index * 100 + '%' }} alt="" draggable="false" />;
}

export function AbilityMark({ action }) {
  return (
    <i className="ability-mark" aria-hidden="true">
      <StripFrame src={art('abilities')} {...badgeFrame(action)} />
    </i>
  );
}

export function LordFace({ lord }) {
  const face = commanderPortrait(lord?.id);
  if (!face)
    return (
      <span className="enemy-crest">
        <Icon name="army" />
      </span>
    );
  return (
    <span className="lord-face">
      <StripFrame {...face} />
    </span>
  );
}

export function Face({ unit }) {
  return (
    <span className={`soldier-face ${unit.faction}`}>
      <StripFrame {...portrait(unit.id)} />
      {unit.tier > 1 && <i>{roman(unit.tier)}</i>}
    </span>
  );
}

export function ScoutPortrait({ unit, lord, browse, uk, enemy = false }) {
  const label = (uk ? 'Оглянути' : 'Inspect') + ' · ' + unit.name;
  return (
    <button
      className="scout-portrait"
      aria-label={label}
      title={label}
      aria-haspopup="dialog"
      onClick={() => browse(unit, lord, enemy)}
    >
      <Face unit={unit} />
      {enemy && <small>{unit.name}</small>}
    </button>
  );
}

export function Bar({ value, max, tone = 'health' }) {
  return (
    <span aria-hidden="true" className={`realm-bar ${tone}`}>
      <i style={{ width: `${Math.min(100, Math.max(0, (value / (max || 1)) * 100))}%` }} />
    </span>
  );
}

// Focus stays in the active full-screen dialog, including nested dossier views.
export function Layer({ children, returnFocus }) {
  const ref = useRef(null);
  useEffect(() => {
    // The parent is already inert when effects run, so the browser may have
    // blurred the portrait that opened the dialog before this point.
    const previous = returnFocus.current ?? document.activeElement;
    const focus = () => ref.current?.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
    focus();
    const observer = new window.MutationObserver(() => {
      if (!ref.current?.contains(document.activeElement)) focus();
    });
    observer.observe(ref.current, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      if (previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, [returnFocus]);
  return (
    <div
      className="realm-layer"
      ref={ref}
      onKeyDown={e => {
        if (e.key !== 'Tab') return;
        const items = [
          ...ref.current.querySelectorAll('button:enabled,select:enabled,input:enabled,summary,[tabindex="0"]')
        ].filter(node => node.getClientRects().length);
        const first = items[0],
          last = items.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        }
        if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }}
    >
      {children}
    </div>
  );
}
