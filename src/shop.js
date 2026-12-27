// Cosmetic Coin Shop catalog (zero pay-to-win — visual themes, ink accents & win effects).

export const SHOP_ITEMS = [
  // Skins (paper & board theme)
  { id: 'skin:classic',  slot: 'skin', key: 'classic',   name: 'Paper',     price: 0,    swatch: '#f5efe0', swatch2: '#ede5d0' },
  { id: 'skin:matcha',   slot: 'skin', key: 'matcha',    name: 'Matcha',    price: 400,  swatch: '#eef3e6', swatch2: '#dfe9d1' },
  { id: 'skin:blueprint',slot: 'skin', key: 'blueprint', name: 'Blueprint', price: 600,  swatch: '#e8eff7', swatch2: '#d5e2f0' },
  { id: 'skin:sakura',   slot: 'skin', key: 'sakura',    name: 'Sakura',    price: 800,  swatch: '#f7ecee', swatch2: '#eedce0' },
  { id: 'skin:midnight', slot: 'skin', key: 'midnight',  name: 'Midnight',  price: 1200, swatch: '#141821', swatch2: '#1d2432' },

  // Inks (accent color)
  { id: 'ink:olive',     slot: 'ink',  key: 'olive',     name: 'Olive',     price: 0,    swatch: '#6b8c42' },
  { id: 'ink:indigo',    slot: 'ink',  key: 'indigo',    name: 'Indigo',    price: 300,  swatch: '#5262b8' },
  { id: 'ink:amber',     slot: 'ink',  key: 'amber',     name: 'Amber',     price: 300,  swatch: '#b87624' },
  { id: 'ink:crimson',   slot: 'ink',  key: 'crimson',   name: 'Crimson',   price: 500,  swatch: '#b84255' },
  { id: 'ink:teal',      slot: 'ink',  key: 'teal',      name: 'Teal',      price: 500,  swatch: '#2d8a8a' },

  // Victory Effects
  { id: 'fx:glow',       slot: 'fx',   key: 'glow',      name: 'Glow',      price: 0,    swatch: '#8fb05a' },
  { id: 'fx:burst',      slot: 'fx',   key: 'burst',     name: 'Ink Burst', price: 400,  swatch: '#6b8c42' },
  { id: 'fx:gold',       slot: 'fx',   key: 'gold',      name: 'Gold',      price: 900,  swatch: '#d4a017' },
];

export const FREE_DEFAULT_IDS = SHOP_ITEMS.filter(i => i.price === 0).map(i => i.id);
export const findShopItem = id => SHOP_ITEMS.find(i => i.id === id) || null;
export const EMOTE_IDS = ['gg', 'nice', 'close', 'again'];
export const EMOTE_LABEL = { gg: 'GG', nice: 'Nice', close: 'Close!', again: 'Again!' };

export function eloTier(elo = 1000) {
  const e = Number(elo) || 1000;
  if (e >= 1400) return { id: 'gm', name: 'GM' };
  if (e >= 1250) return { id: 'master', name: 'Master' };
  if (e >= 1100) return { id: 'gold', name: 'Gold' };
  if (e >= 950)  return { id: 'silver', name: 'Silver' };
  return { id: 'bronze', name: 'Bronze' };
}

export function calcEloDelta(ratingA, ratingB, scoreA, k = 32) {
  const expectedA = 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
  return Math.round(k * (scoreA - expectedA));
}
