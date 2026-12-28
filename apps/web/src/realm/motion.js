import { costume, unitLine } from './art.js';
import { lineage } from './progression.js';
import { veteranPoses } from './veterans.js';
import { anchors } from './anchors.js';

export const poses = ['ready', 'windup', 'strike', 'hit', 'release', 'settle', 'lower', 'rest'];
// Pose height relative to the same actor at rest. Atlas cells are tightly packed.
// Heights keep equipment such as banners, raised swords and bows in proportion.
const heights = {
  ...veteranPoses,
  'plague-rats': [1, 0.83, 0.91, 1.25],
  'rat-swarm': [1, 0.83, 1.16, 1.19],
  'cultist-conjurer': [1, 1.1, 0.95, 0.92],
  'cultist-defiler': [1, 1, 0.8, 0.82],
  'plaguedoc-poison': [1, 0.95, 0.97, 0.96],
  'plaguedoc-miasma': [1, 1.07, 0.86, 0.89],
  'garrison-oath': [1, 0.97, 0.8, 0.8],
  'garrison-banner': [1, 1, 1, 1],
  'cursed-spirit': [1, 1, 0.97, 0.98],
  'cursed-archer': [1, 1.02, 1.03, 0.92, 1.03],
  'gravedigger-warden': [1, 1.03, 0.9, 0.93],
  'gravedigger-gather': [1, 1, 0.86, 0.94],
  'zombie-rotten': [1, 1, 0.89, 0.97],
  'zombie-bloated': [1, 1, 0.92, 0.97],
  'vampire-duelist': [1, 0.96, 0.82, 0.88],
  'vampire-seducer': [1, 1, 1, 0.95],
  'silent-hammer': [1, 1.22, 0.82, 0.96],
  'silent-slayer': [1, 1.02, 0.81, 0.84],
  'inquisition-hunter': [1, 0.91, 0.78, 0.88],
  'inquisition-tormentor': [1, 1.09, 0.83, 0.92],
  'priest-healer': [1, 1, 0.97, 0.94],
  'priest-preacher': [1, 1, 1, 0.95],
  'truth-storm': [1, 1.01, 0.84, 0.83],
  'truth-judge': [1, 1, 0.91, 0.87],
  'knight-heavy': [1, 0.86, 0.78, 0.97],
  'knight-light': [1, 0.88, 0.79, 0.99],
  'infantry-vanguard': [1, 0.89, 0.91, 0.91],
  'infantry-duelist': [1, 0.93, 0.79, 0.88],
  'archer-sniper': [1, 1.01, 1.07, 0.96, 1.07],
  'archer-crossbow': [1, 0.95, 0.91, 0.97, 0.91],
  'skeleton-archer': [1, 1.02, 1.05, 0.98, 1.05],
  'skeleton-spear': [1, 0.89, 0.88, 0.93],
  infantry: [1, 0.99, 0.76, 0.86],
  archer: [1, 0.99, 1.02, 0.94, 1.022, 1.013, 1.004, 1],
  priest: [1, 0.97, 0.99, 0.96],
  truth: [1, 0.95, 0.97, 0.93],
  silent: [1, 0.81, 0.88, 0.96],
  inquisition: [1, 0.89, 0.81, 0.88],
  knight: [1, 0.75, 0.71, 0.8],
  skeleton: [1, 1.19, 0.94, 1.01],
  zombie: [1, 0.99, 0.85, 0.95],
  vampire: [1, 0.93, 0.88, 0.91],
  cultist: [1, 0.89, 0.9, 0.92],
  plaguedoc: [1, 0.91, 0.93, 0.89],
  garrison: [1, 1.01, 0.82, 0.87],
  cursed: [1, 0.96, 0.88, 0.89],
  gravedigger: [1, 1.02, 0.8, 0.95]
};

// Attachment points measured across each cropped drawing. Align the feet
// across frames, even with a bow or a long blade stretching out to one side.
const pivots = {
  ...anchors,
  'vampire-t3-matriarch': [0.738, 0.688, 0.583, 0.628],
  'garrison-banner': [0.671, 0.582, 0.387, 0.604],
  'garrison-t3-deathless-captain': [0.695, 0.617, 0.43, 0.545],
  'garrison-t3-wraithbanner': [0.724, 0.617, 0.42, 0.64],
  'garrison-t4-last-battalion': [0.646, 0.627, 0.373, 0.465],
  'garrison-t4-dread-herald': [0.706, 0.609, 0.403, 0.575],
  'plague-rats': [0.57, 0.6, 0.52, 0.6],
  'rat-swarm': [0.52, 0.52, 0.5, 0.58],
  archer: [0.43, 0.406, 0.431, 0.5, 0.405, 0.4, 0.41, 0.45],
  'archer-sniper': [0.48, 0.46, 0.43, 0.44, 0.49],
  'archer-crossbow': [0.48, 0.44, 0.354, 0.47, 0.41],
  'skeleton-archer': [0.46, 0.48, 0.421, 0.48, 0.5],
  'cursed-archer': [0.51, 0.52, 0.46, 0.5, 0.51],
  infantry: [0.47, 0.48, 0.38, 0.5],
  knight: [0.54, 0.44, 0.38, 0.49],
  skeleton: [0.42, 0.46, 0.36, 0.52],
  zombie: [0.49, 0.5, 0.4, 0.51]
};
export const contact = 0.52;
export const release = 0.344;

// A short hold just after a heavy impact lets the hit register. Catch up
// during recovery, preserving the exact contact and the length of the turn.
export function impactTime(t, emphasis) {
  if (!emphasis || t <= 0.55 || t >= 0.85) return t;
  if (t <= 0.61) return 0.55;
  const p = (t - 0.61) / 0.24;
  return 0.55 + 0.3 * p * p * (2.2 - 1.2 * p);
}
const bowBranches = new Set(['necro_skeleton_t2_archer', 'necro_cursed_t2_wraith_archer']);
export const shoots = id => unitLine(id) === 'archer' || bowBranches.has(lineage(id)[1]);
export const spritePoses = id => poses.slice(0, heights[costume(id)]?.length ?? 4);
export const poseHeight = (id, pose) => heights[costume(id)]?.[pose] ?? 1;
export const pivot = (id, pose) => pivots[costume(id)]?.[pose] ?? 0.5;

export function actionPose(id, t, melee) {
  if (t <= 0.06 || t >= 0.94) return 0;
  if (shoots(id)) {
    // Higher ranks combine the draw into a single pose and have a
    // dedicated empty-bow follow-through in the third atlas cell.
    if (veteranPoses[costume(id)]) return t < release ? 1 : t < 0.71 ? 2 : 0;
    if (t < 0.199) return 1;
    if (t < release) return 2;
    if (costume(id) !== 'archer') return t < 0.68 ? 4 : 0;
    if (t < 0.46) return 4;
    if (t < 0.61) return 5;
    if (t < 0.76) return 6;
    return 7;
  }
  if (t >= 0.83) return 0;
  return t < (melee ? 0.415 : 0.28) ? 1 : 2;
}
