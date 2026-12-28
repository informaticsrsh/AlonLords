import { actionPose, pivot, poseHeight, release, shoots } from './motion.js';
import { arrowhead, charge, cut, footfall, sigil } from './effects.js';

const between = (t, start, end) => Math.min(1, Math.max(0, (t - start) / (end - start)));
const smooth = t => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;

// Fit the whole motion at a single scale. Recentring each tightly cropped
// sprite independently makes a long sword drag its owner backwards.
export function practiceStage(id, images, melee) {
  const reaches = images.map((image, i) => {
    if (!image) return null;
    const height = poseHeight(id, i);
    const width = (height * image.width) / image.height;
    const left = width * pivot(id, i);
    return { image, width, height, left, right: width - left };
  });
  const active = reaches.filter(Boolean);
  const rear = Math.max(...active.map(r => r.left));
  const front = Math.max(...active.map(r => r.right));
  const peak = Math.max(...active.map(r => r.height));
  const stride = melee ? 0.146 : 0;
  const ready = reaches[0];

  return (w, h, t) => {
    const idle = Math.min(h, w / ready.width);
    const scale = Math.min(h / peak, w / (rear + stride + front));
    const zoom = smooth(between(t, -0.14, 0.03)) * (1 - smooth(between(t, 0.94, 1.1)));
    const size = mix(idle, scale, zoom);
    const start = w / 2 + idle * (ready.left - ready.width / 2);
    const stance = w / 2 + (scale * (rear - front - stride)) / 2;
    const rush = smooth(between(t, 0.235, 0.49)) * (1 - smooth(between(t, 0.705, 0.925)));
    const step = scale * stride * rush;
    const x = mix(start, stance, zoom) + step;
    const pose = actionPose(id, t, melee);
    const cell = reaches[pose];
    return {
      cell,
      pose,
      x,
      y: h,
      h: size,
      direction: 1,
      origin: stance,
      left: x - size * cell.left,
      top: h - size * cell.height,
      width: cell.width * size,
      height: cell.height * size
    };
  };
}

export function practiceFrame(ctx, width, height, sample, id, melee, element, t) {
  const body = sample(width, height, t);
  const { cell, x, y, h, left, top, width: w, height: tall } = body;
  const bow = shoots(id);
  const color =
    { lightning: '#9fcaff', holy: '#ffe89e', poison: '#9ee759', fire: '#ff843a', heal: '#70f6b7' }[element] ??
    '#ad9dff';
  ctx.clearRect(0, 0, width, height);
  if (melee) {
    charge(ctx, body, between(t, 0.27, 0.55), false);
    footfall(ctx, { ...body, x: body.origin }, between(t, 0.23, 0.63));
  } else if (!bow) {
    sigil(ctx, { ...body, y: y - h * 0.056 }, between(t, 0.03, 0.78), color);
  }
  ctx.drawImage(cell.image, left, top, w, tall);
  if (melee && t > 0.45 && t < 0.78) {
    cut(ctx, { ...body, x: left + w * 0.79, h: h * 0.68, y: y - h * 0.13 }, between(t, 0.45, 0.78), 1);
    footfall(ctx, body, between(t, 0.45, 0.78));
  }
  if (bow && t >= release && t <= 0.66) {
    const flight = between(t, release, 0.66);
    ctx.save();
    ctx.translate(
      mix(x + h * 0.395, width + h * 0.46, flight),
      y - h * (0.78 + 0.04 * Math.sin(Math.PI * flight))
    );
    arrowhead(ctx, h, '#ffdb80', element === 'fire');
    ctx.restore();
  }
}
