import { createContext, useEffect, useState } from 'react';

export const MotionLimit = createContext(false);

// Presentation preferences live separately from the campaign and its battle receipts.
const key = 'alon-lords.preferences.v1';
const storage = () =>
  import.meta.env.DEV && new window.URLSearchParams(window.location.search).has('rehearsal')
    ? window.sessionStorage
    : window.localStorage;
function preferences() {
  try {
    return JSON.parse(storage().getItem(key)) || {};
  } catch {
    return {};
  }
}
const defaults = preferences();
let audible = defaults.sound !== false;
let context;
export function sound(kind = 'press') {
  if (!audible || !window.AudioContext || document.hidden) return;
  // Direct links can begin a demonstration before the first user gesture.
  // Never queue sounds on a suspended context and play them all on first click.
  if (window.navigator.userActivation?.hasBeenActive === false) return;
  try {
    context ??= new window.AudioContext();
    if (context.state === 'suspended') context.resume().catch(() => {});
    const now = context.currentTime;
    const burst = (start, duration, high, low, level, noise = false) => {
      const gain = context.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(level, start + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      gain.connect(context.destination);
      let source;
      if (noise) {
        source = context.createBufferSource();
        const samples = context.createBuffer(1, Math.ceil(duration * context.sampleRate), context.sampleRate);
        const channel = samples.getChannelData(0);
        for (let i = 0; i < channel.length; i++) channel[i] = Math.random() * 2 - 1;
        source.buffer = samples;
        const filter = context.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(high, start);
        filter.frequency.exponentialRampToValueAtTime(low, start + duration);
        source.connect(filter).connect(gain);
      } else {
        source = context.createOscillator();
        source.frequency.setValueAtTime(high, start);
        source.frequency.exponentialRampToValueAtTime(low, start + duration);
        source.connect(gain);
      }
      source.start(start);
      source.stop(start + duration);
    };
    if (kind === 'press') {
      burst(now, 0.09, 2200, 750, 0.055, true);
      burst(now, 0.12, 320, 120, 0.042);
    }
    if (kind === 'coin') {
      burst(now, 0.24, 1610, 1580, 0.032);
      burst(now + 0.06, 0.31, 2480, 2450, 0.022);
    }
    if (kind === 'impact') {
      burst(now, 0.25, 156, 43, 0.16);
      burst(now, 0.22, 3500, 190, 0.18, true);
      burst(now, 0.26, 2100, 1820, 0.018);
    }
    if (kind === 'bow') {
      burst(now, 0.1, 680, 180, 0.06);
      burst(now + 0.01, 0.18, 4800, 1100, 0.105, true);
    }
    if (kind === 'pierce') {
      burst(now, 0.07, 1620, 610, 0.12, true);
      burst(now, 0.18, 135, 74, 0.09);
    }
    if (kind === 'rush') burst(now, 0.25, 450, 4100, 0.095, true);
    if (kind === 'magic') {
      burst(now, 0.48, 580, 2550, 0.05, true);
      burst(now, 0.43, 490, 930, 0.035);
    }
    if (kind === 'banner') {
      burst(now, 0.72, 106, 44, 0.17);
      burst(now, 0.66, 1450, 90, 0.11, true);
    }
  } catch {
    /* A browser without audio playback still runs the full presentation. */
  }
}

export function usePreferences() {
  const [prefs, set] = useState(() => ({
    sound: audible,
    camera: defaults.camera !== false,
    duel: defaults.duel !== false,
    reduced: defaults.reduced ?? window.matchMedia('(prefers-reduced-motion: reduce)').matches
  }));
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => set(p => ({ ...p, reduced: media.matches }));
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  const change = value => {
    const next = { ...prefs, ...value };
    audible = next.sound;
    set(next);
    try {
      storage().setItem(key, JSON.stringify(next));
    } catch {
      /* session only */
    }
  };
  return [prefs, change];
}
