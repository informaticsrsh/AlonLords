/* eslint-disable react/prop-types */
import { useContext, useEffect, useRef, useState } from 'react';
import { actorArt } from './art';
import { Icon } from './Insignia';
import { practiceFrame, practiceStage } from './practiceStage';
import { contact, poseHeight, poses, release, shoots, spritePoses } from './motion';
import { MotionLimit, sound } from './world';

// Play the same hand-drawn sequence as the battlefield. No simulation, RNG,
// experience or cooldowns are involved. Decode only after a deliberate click.
export function Practice(props) {
  const reduced = useContext(MotionLimit);
  return <PracticeSequence key={String(reduced)} reduced={reduced} {...props} />;
}

function PracticeSequence({ unit, uk, fallen = false, reduced }) {
  const [pose, setPose] = useState(0);
  const [playing, play] = useState(false);
  const canvas = useRef(null);
  const frame = fallen ? 3 : reduced ? pose : 0;
  const action = unit.combat?.actions.find(a => a.effectKind === 'damage') ?? unit.combat?.actions[0];
  const element = action?.type;
  const { id, role } = unit;
  const title = reduced ? (uk ? 'Наступна поза' : 'Next pose') : uk ? 'Показати прийом' : 'Preview action';
  useEffect(() => {
    if (!playing || reduced || fallen) return;
    const node = canvas.current;
    const context = node.getContext('2d');
    let sample;
    let disposed = false;
    let request;
    let start;
    let sounded = false;
    const bow = shoots(id);
    const melee = role === 'melee';
    const images = spritePoses(id).map(p => {
      if (p === 'hit') return null;
      const image = new window.Image();
      image.src = actorArt(id, p);
      return image;
    });
    const animate = now => {
      if (disposed) return;
      start ??= now;
      const t = (now - start) / 1150 - 0.14;
      const width = node.clientWidth,
        height = node.clientHeight,
        dpr = Math.min(2, window.devicePixelRatio || 1);
      if (width && height) {
        const w = Math.round(width * dpr),
          h = Math.round(height * dpr);
        if (node.width !== w || node.height !== h) {
          node.width = w;
          node.height = h;
          context.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
        practiceFrame(context, width, height, sample, id, melee, element, t);
        node.dataset.live = 'true';
      }
      if (!sounded && t >= (bow ? release : melee ? contact - 0.14 : 0.28)) {
        sound(bow ? 'bow' : melee ? 'rush' : 'magic');
        sounded = true;
      }
      if (t >= 1.1) play(false);
      else request = window.requestAnimationFrame(animate);
    };
    Promise.all(images.filter(Boolean).map(image => image.decode()))
      .then(() => {
        sample = practiceStage(id, images, melee);
        if (!disposed) request = window.requestAnimationFrame(animate);
      })
      .catch(() => {
        if (!disposed) play(false);
      });
    return () => {
      disposed = true;
      delete node.dataset.live;
      window.cancelAnimationFrame(request);
    };
  }, [id, role, element, playing, reduced, fallen]);
  const picture = (
    <img draggable="false" src={actorArt(id, poses[frame])} alt="" style={{ '--scale': poseHeight(id, frame) }} />
  );
  if (fallen) return <span className="practice-actor fallen">{picture}</span>;
  return (
    <button
      className="practice-actor"
      aria-label={title}
      title={title}
      aria-busy={playing}
      onClick={() => {
        if (reduced) {
          const order = spritePoses(id)
            .map((_, i) => i)
            .filter(i => i !== 3);
          setPose(order[(order.indexOf(frame) + 1) % order.length]);
        } else play(true);
      }}
    >
      {picture}
      {playing && !reduced && <canvas ref={canvas} aria-hidden="true" />}
      <span className="practice-play">
        <Icon name={reduced ? 'arrow' : 'play'} />
      </span>
    </button>
  );
}
