// Atlas order follows the four illustrated source sheets, left to right.
export const badgeSheets = {
  arms: ['blade', 'arrow', 'holy', 'blood'],
  sorcery: ['fire', 'lightning', 'poison', 'summon'],
  orders: ['buff', 'debuff', 'control', 'reposition'],
  grace: ['heal', 'revive', 'lordResourceRestore', 'battleSpirit']
};
const names = Object.values(badgeSheets).flat();

export function abilityIcon(action) {
  if (action.id === 'revive') return 'revive';
  if (action.id === 'battle_spirit_buff') return 'battleSpirit';
  if (action.effectKind === 'damage') {
    if (action.id?.startsWith('blood_')) return 'blood';
    if (['holy', 'fire', 'poison', 'lightning'].includes(action.type)) return action.type;
    return action.rangeType === 'ranged' ? 'arrow' : 'blade';
  }
  return names.includes(action.effectKind) ? action.effectKind : 'blade';
}

export function badgeFrame(action) {
  return { index: names.indexOf(abilityIcon(action)), count: names.length };
}
