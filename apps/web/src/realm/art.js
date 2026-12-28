import { units } from '@empire/game-core';

export const art = name => `${import.meta.env?.BASE_URL ?? '/'}art/realm/${name}.webp`;
export const lordArt = id => art(id.split('_').at(-1));
export const commanders = ['henrik', 'arthur', 'korvin', 'avern', 'vaylar', 'vanguard', 'legionary', 'warlord'];
export function commanderPortrait(id) {
  const index = commanders.indexOf(id?.split('_').at(-1));
  return index < 0 ? null : { src: art('faces/commanders'), index, count: commanders.length };
}
// Older recordings label every summoned creature a skeleton. Recover the
// visible creature from its source's ability without changing the recording.
const summons = new Map();
const creatures = {
  summon_rats: { line: 'rats', skin: 'plague-rats', uk: 'Чумний щур', en: 'Plague rat' },
  summon_rat_swarm: { line: 'rats', skin: 'rat-swarm', uk: 'Рій щурів', en: 'Rat swarm' },
  rally_the_fallen: {
    line: 'garrison',
    skin: 'garrison-oath',
    face: 'necro_garrison_t2_oathbreaker',
    uk: 'Покликаний вартовий',
    en: 'Risen guard'
  }
};
for (const unit of units) {
  const cast = unit.combat.actions.find(action => action.effectKind === 'summon');
  if (cast && creatures[cast.id]) summons.set('summon:' + unit.id, creatures[cast.id]);
}
export const summonName = (id, uk) =>
  uk ? (summons.get(id)?.uk ?? 'Покликаний скелет') : (summons.get(id)?.en ?? 'Summoned skeleton');
export const unitLine = id =>
  id?.startsWith('summon:')
    ? (summons.get(id)?.line ?? 'skeleton')
    : (id?.match(/(?:empire|necro)_([a-z]+)_t\d/)?.[1] ?? 'skeleton');
const specializations = {
  necro_cultist_t2_conjurer: 'cultist-conjurer',
  necro_cultist_t2_defiler: 'cultist-defiler',
  necro_plaguedoc_t2_poisoner: 'plaguedoc-poison',
  necro_plaguedoc_t2_miasma: 'plaguedoc-miasma',
  necro_garrison_t2_oathbreaker: 'garrison-oath',
  necro_garrison_t2_bannerman: 'garrison-banner',
  necro_cursed_t2_anguished_spirit: 'cursed-spirit',
  necro_cursed_t2_wraith_archer: 'cursed-archer',
  necro_gravedigger_t2_warden: 'gravedigger-warden',
  necro_gravedigger_t2_gatherer: 'gravedigger-gather',
  necro_zombie_t2_rotten: 'zombie-rotten',
  necro_zombie_t2_bloated: 'zombie-bloated',
  necro_vampire_t2_duelist: 'vampire-duelist',
  necro_vampire_t2_seducer: 'vampire-seducer',
  empire_silent_t2_hammerer: 'silent-hammer',
  empire_silent_t2_undead_slayer: 'silent-slayer',
  empire_inquisition_t2_witch_hunter: 'inquisition-hunter',
  empire_inquisition_t2_tormentor: 'inquisition-tormentor',
  empire_priest_t2_healer: 'priest-healer',
  empire_priest_t2_preacher: 'priest-preacher',
  empire_truth_t2_stormcaller: 'truth-storm',
  empire_truth_t2_enforcer: 'truth-judge',
  empire_knight_t2_heavy_cavalry: 'knight-heavy',
  empire_knight_t2_light_cavalry: 'knight-light',
  empire_infantry_t2_vanguard: 'infantry-vanguard',
  empire_infantry_t2_duelist: 'infantry-duelist',
  empire_archer_t2_sniper: 'archer-sniper',
  empire_archer_t2_crossbow: 'archer-crossbow',
  necro_skeleton_t2_spear: 'skeleton-spear',
  necro_skeleton_t2_archer: 'skeleton-archer'
};
const costumes = new Map(
  units.map(({ id, tier }) => {
    const name = id.split('_').slice(1).join('-');
    return [id, tier >= 3 ? name : (specializations[id] ?? unitLine(id))];
  })
);
export const costume = id => costumes.get(id) ?? summons.get(id)?.skin ?? unitLine(id);
export const actorArt = (id, pose = 'ready') => art(`${costume(id)}-${pose}`);
// Each family has one small horizontal WebP strip of head-and-shoulder
// portraits. Use a stable order shared with the offline packer.
export const portraitStrips = new Map();
for (const unit of units) {
  const line = unitLine(unit.id);
  if (!portraitStrips.has(line)) portraitStrips.set(line, []);
  portraitStrips.get(line).push(unit.id);
}
portraitStrips.set(
  'rats',
  [...summons.keys()].filter(id => unitLine(id) === 'rats')
);
for (const ids of portraitStrips.values()) ids.sort();
export function portrait(id) {
  const line = unitLine(id);
  const ids = portraitStrips.get(line);
  return {
    src: art('faces/' + line),
    count: ids.length,
    index: Math.max(0, ids.indexOf(summons.get(id)?.face ?? id))
  };
}

export const landscape = pathId => ({ safe: 'glade', rich: 'crossing', risky: 'pass' })[pathId] ?? 'crossing';
export const usesIngredients = unit => unit.faction === 'necropolis' && ['zombie', 'skeleton'].includes(unit.line);
export const canHarvest = lord =>
  lord.primaryFaction === 'necropolis' || lord.secondaryFactions?.includes('necropolis');
export const amount = value => Number(Number(value).toFixed(1));
export const roman = number =>
  ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][number - 1] ?? String(number);
