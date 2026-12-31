const names = {
  forest: ['Ліс', 'Forest'],
  village: ['Поселення', 'Village'],
  mountain: ['Гора', 'Mountain'],
  meadow: ['Рівнина', 'Meadow'],
  lake: ['Озеро', 'Lake'],
  ruins: ['Руїни', 'Ruins'],
  crystal: ['Кристали', 'Crystals'],
  spring: ['Джерело', 'Spring'],
  bog: ['Трясовина', 'Mire'],
  keep: ['Резиденція', 'Keep'],
  sawmill: ['Лісопильня', 'Sawmill'],
  forestry: ['Лісництво', 'Forestry'],
  ironwood: ['Залізне дерево', 'Ironwood'],
  mine: ['Копальня', 'Mine'],
  farm: ['Ферма', 'Farm'],
  monastery: ['Монастир', 'Monastery'],
  crypt: ['Склеп', 'Crypt'],
  cathedral: ['Собор світла', 'Cathedral of Light'],
  necropolis: ['Некрополь', 'Necropolis'],
  city: ['Місто', 'City'],
  grove: ['Прадавній ліс', 'Ancient forest'],
  bastion: ['Бастіон', 'Bastion'],
  obelisk: ['Обеліск смерті', 'Obelisk of Death'],
  market: ['Ярмарок', 'Market'],
  harbor: ['Пристань', 'Harbor'],
  apiary: ['Пасіка', 'Apiary'],
  forge: ['Кришталева кузня', 'Crystal forge'],
  baths: ['Купальні', 'Baths'],
  herbalist: ['Оселя травниці', 'Herbalist’s hut'],
  rangers: ['Лісова варта', 'Forest watch'],
  observatory: ['Обсерваторія', 'Observatory'],
  confluence: ['Серце земель', 'Heart of the lands'],
  watchtower: ['Застава', 'Border garrison'],
  beacon: ['Сонячний маяк', 'Sun beacon'],
  garden: ['Королівський сад', 'Royal garden'],
  bonewatch: ['Кістяна застава', 'Bone garrison'],
  soulspire: ['Шпиль душ', 'Soul spire'],
  ossuary: ['Гай кісток', 'Ossuary grove']
};
export const tileName = (type, uk) => names[type][uk ? 0 : 1];
export function scoutLabel(type, count, uk) {
  const n = count - 1;
  const more = uk ? (n === 1 ? 'випадковий тайл' : 'випадкові тайли') : (n === 1 ? 'random tile' : 'random tiles');
  return tileName(type, uk) + ' + ' + n + ' ' + more;
}
export function tileArt(type, undead = false, level = 1) {
  const rank = level >= 4 ? '-3' : level >= 2 ? '-2' : '';
  const file = type === 'keep' ? 'keep' + (undead ? '-necropolis' : '') + rank : type;
  return `${import.meta.env?.BASE_URL ?? '/'}art/realm/domain/${file}.webp`;
}
