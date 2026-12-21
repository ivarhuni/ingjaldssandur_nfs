import { Circle, CircleDot, Crown, Diamond, Dumbbell, Flame, Gauge, Rocket, Sparkles, Star, type IconNode } from 'lucide'
import { sheetOf, statKeys, type StatKey, type Tier } from './driver-stats'
import type { Handicap } from './handicap'
import { tr } from './i18n'

// Markup only. Strings, so the picker, the Barn and the tests share it
// without a DOM. Every piece is decorative and hidden from screen readers;
// the driver screen speaks the tier once, in its live region.
export const svg = (node: IconNode) =>
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
  'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  node.map(([tag, attrs]) => '<' + tag + Object.entries(attrs).map(([k, v]) => ' ' + k + '="' + v + '"').join('') + '/>').join('') +
  '</svg>'

// Four shapes as well as four colours, so the tier reads without colour.
const medals: Record<Tier, { shape: string, icon: IconNode }> = {
  S: { shape: 'crown', icon: Crown },
  A: { shape: 'star', icon: Star },
  B: { shape: 'diamond', icon: Diamond },
  C: { shape: 'circle', icon: Circle },
}
const rows: Record<StatKey, { icon: IconNode, name: () => string }> = {
  speed: { icon: Gauge, name: () => tr('Speed', 'Hraði') },
  acceleration: { icon: Rocket, name: () => tr('Acceleration', 'Hröðun') },
  grip: { icon: CircleDot, name: () => tr('Grip', 'Grip') },
  nitro: { icon: Flame, name: () => tr('Nitro', 'Nitró') },
  toughness: { icon: Dumbbell, name: () => tr('Toughness', 'Seigla') },
}

export function pipBar(n: number, max = 5, star = false) {
  const on = Math.max(0, Math.min(max, Math.round(n)))
  let pips = ''
  for (let i = 0; i < max; i++) pips += i < on ? '<i class="pip on"></i>' : '<i class="pip"></i>'
  if (star) pips += '<i class="pip-star">' + svg(Sparkles) + '</i>'
  return '<span class="pips" data-pips="' + on + '" aria-hidden="true">' + pips + '</span>'
}

export const tierPhrase = (id?: string) => tr('Tier ', 'Flokkur ') + sheetOf(id).tier

export function tierBadge(id?: string) {
  const { tier } = sheetOf(id)
  const { shape, icon } = medals[tier]
  return '<span class="tier-badge" data-tier="' + tier + '" data-shape="' + shape + '" aria-hidden="true">' +
    svg(icon) + '<span>' + tier + '</span></span>'
}

// The licence card: medallion and tier, then one row per stat. Aron's
// sixth pip is drawn as a gold star on a full bar. A Tailwind step grows a
// gold gust from the tip of every bar, as long as that share of its pips.
export function statCard(id?: string, step: Handicap = 0) {
  const { tier, stats } = sheetOf(id)
  const list = statKeys.map(key => {
    const pip = stats[key]
    return '<li data-stat="' + key + '">' + svg(rows[key].icon) + '<span class="stat-name">' + rows[key].name() + '</span>' +
      pipBar(Math.min(pip, 5), 5, pip > 5).replace(/<\/span>$/, '<i class="pip-gust"></i></span>') + '</li>'
  }).join('')
  return '<div class="stat-card" data-tier="' + tier + '"' + (step ? ' data-wind="' + step + '" style="--wind:' + step / 100 + '"' : '') + ' aria-hidden="true">' +
    '<div class="stat-card-head">' + tierBadge(id) + '<strong>' + tierPhrase(id) + '</strong></div>' +
    '<ul>' + list + '</ul></div>'
}
