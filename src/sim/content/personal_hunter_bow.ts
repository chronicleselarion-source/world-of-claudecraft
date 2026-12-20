import { type ItemDef, MAX_LEVEL } from '../types';

export const PERSONAL_HUNTER_BOW_ID = 'dawnstring_founders_bow';
export const PERSONAL_HUNTER_BOW_RANGE_MULTIPLIER = 2;
export const PERSONAL_HUNTER_BOW_COOLDOWN_MULTIPLIER = 0.5;
export const PERSONAL_HUNTER_BOW_AUTO_DAMAGE_MULTIPLIER = 2;
export const PERSONAL_HUNTER_BOW_SKILL_DAMAGE_MULTIPLIER = 3;

export function personalHunterBowBonuses(level: number) {
  const levelsGained = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level))) - 1;
  const progress = levelsGained / (MAX_LEVEL - 1);
  return {
    attackPower: 700 + 35 * levelsGained,
    agility: 50 + Math.round(50 * progress),
    critChance: (80 + Math.round(10 * progress)) / 100,
    castHaste: (70 + Math.round(30 * progress)) / 100,
    xpMultiplier: (200 + Math.round(50 * progress)) / 100,
  };
}

export const PERSONAL_HUNTER_BOW: ItemDef = {
  id: PERSONAL_HUNTER_BOW_ID,
  name: "Dawnstring, Founder's Bow",
  kind: 'weapon',
  slot: 'mainhand',
  hand: 'twohand',
  quality: 'legendary',
  requiredLevel: 1,
  requiredClass: ['hunter'],
  weapon: { min: 5, max: 9, speed: 2.3 },
  stats: { agi: 50 },
  sellValue: 0,
  unique: true,
  soulbound: true,
  noDiscard: true,
  noVendorSell: true,
  noMarketList: true,
};
