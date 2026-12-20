import {
  personalHunterBowBonuses,
  PERSONAL_HUNTER_BOW_AUTO_DAMAGE_MULTIPLIER,
  PERSONAL_HUNTER_BOW_ID,
  PERSONAL_HUNTER_BOW_SKILL_DAMAGE_MULTIPLIER,
} from '../sim/content/personal_hunter_bow';
// Quality modifies the original item line. Enchants and gems retain attribution.
import { lootQualityBonuses, lootQualityWeapon } from '../sim/loot_quality';
import { perfectedCollectionTopUp } from '../sim/professions/perfecting_bonus';
import type { ItemDef, ItemInstancePayload } from '../sim/types';
import { esc } from './esc';
import { getLanguage, t } from './i18n';
import { itemAffixTooltipLines, itemRatingTooltipLines } from './item_affix_tooltip';
import { instanceBonusStatLines, itemNumber, itemStatName } from './item_instance_tooltip';
import { riftBandTooltipLines, riftGemTooltipLines } from './rift_band_tooltip';
import { riftforgedBandTooltipLines, riftforgedItemTooltipLines } from './riftforged_band_tooltip';

export function itemCombatTooltipLines(
  item: ItemDef,
  instance?: ItemInstancePayload,
  wearerLevel = 1,
): string {
  const personalBow =
    item.id === PERSONAL_HUNTER_BOW_ID ? personalHunterBowBonuses(wearerLevel) : null;
  // A band copy's quality Stamina already rides its rebuilt rolled line.
  const bonuses: Partial<Record<string, number>> =
    instance?.rift || instance?.riftBand ? {} : { ...lootQualityBonuses(item, instance) };
  // A Perfected Crucible collection piece reads at its raised item level on
  // every line. Its frozen primary record already renders as the instance
  // bonus lines below (rolled.stats); the derived rest (armor, ratings, Spell
  // and Healing Power, any primary difference) folds into the base lines here,
  // the loot-quality idiom, so the instance lines never count it twice.
  for (const [key, value] of Object.entries(perfectedCollectionTopUp(item, instance) ?? {})) {
    bonuses[key] = (bonuses[key] ?? 0) + value;
  }
  const stats = { ...item.stats };
  if (personalBow) stats.agi = personalBow.agility;
  for (const key of ['armor', 'str', 'agi', 'sta', 'int', 'spi'] as const) {
    if (bonuses[key]) stats[key] = (stats[key] ?? 0) + bonuses[key];
  }
  const resolved = { ...item, stats };
  // Every lane qualityBonusesAtLevel emits, so the Warfare line (the lower of
  // the two PvP ratings) resolves like combat does in recalcPlayerStats.
  for (const key of [
    'spellPower',
    'healPower',
    'hitRating',
    'critRating',
    'hasteRating',
    'pvpOffenseRating',
    'pvpDefenseRating',
  ] as const) {
    const bonus = bonuses[key === 'healPower' ? 'healingPower' : key];
    if (bonus) resolved[key] = (item[key] ?? 0) + bonus;
  }
  let html = '';
  if (personalBow) {
    const { attackPower, critChance, castHaste, xpMultiplier } = personalBow;
    const ru = getLanguage() === 'ru_RU';
    const auto = PERSONAL_HUNTER_BOW_AUTO_DAMAGE_MULTIPLIER;
    const skills = PERSONAL_HUNTER_BOW_SKILL_DAMAGE_MULTIPLIER;
    const crit = Math.round(critChance * 100);
    const haste = Math.round(castHaste * 100);
    const xp = Math.round((xpMultiplier - 1) * 100);
    for (const bonus of ru
      ? [
          'Дальность автоатаки и стрелковых навыков ×2. Растёт с уровнем.',
          'Время восстановления навыков охотника −50%',
          `Урон автоатаки ×${auto}`,
          `Урон стрелковых навыков ×${skills}`,
          `+${attackPower} к силе атаки`,
          `+${crit}% к шансу критического удара`,
          `+${haste}% к скорости каста`,
          `+${xp}% опыта, пока лук экипирован`,
        ]
      : [
          'Double Auto Shot and ranged skill reach · Scales with your level',
          'Hunter skill cooldowns reduced by 50%',
          `Auto Shot damage ×${auto}`,
          `Ranged skill damage ×${skills}`,
          `+${attackPower} Attack Power`,
          `+${crit}% Critical Strike Chance`,
          `+${haste}% Casting Speed`,
          `+${xp}% Experience while equipped`,
        ]) {
      html += `<div class="tt-green">${esc(bonus)}</div>`;
    }
  }
  const weapon = lootQualityWeapon(item, instance);
  if (weapon) {
    html += `<div class="tt-stat">${esc(
      t('itemUi.tooltip.damageSpeed', {
        min: itemNumber(weapon.min),
        max: itemNumber(weapon.max),
        speed: itemNumber(weapon.speed, 1),
      }),
    )}</div>`;
    html += `<div class="tt-stat">${esc(
      t('itemUi.tooltip.dps', {
        dps: itemNumber((weapon.min + weapon.max) / 2 / weapon.speed, 1),
      }),
    )}</div>`;
  }
  for (const [key, value] of Object.entries(stats)) {
    if (value === undefined) continue;
    html +=
      key === 'armor'
        ? `<div class="tt-stat">${esc(t('itemUi.tooltip.armorStat', { value: itemNumber(value) }))}</div>`
        : `<div class="tt-green">${esc(t('itemUi.tooltip.stat', { value: itemNumber(value), stat: itemStatName(key) }))}</div>`;
  }
  return (
    html +
    instanceBonusStatLines(instance, instance?.rift ? item : undefined) +
    riftBandTooltipLines(instance) +
    riftforgedBandTooltipLines(instance) +
    itemAffixTooltipLines(resolved) +
    riftGemTooltipLines(item) +
    riftforgedItemTooltipLines(item) +
    itemRatingTooltipLines(resolved)
  );
}
