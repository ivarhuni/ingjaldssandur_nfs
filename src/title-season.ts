import { tr } from './i18n'
import type { Profile } from './profile'

// The season of the title scene at Brekka (owner ruling, 18 Dec 00:31 UTC).
// Settings chooses it; the live title scene reads it through titleSeasonNow.
export const titleSeasons = ['auto', 'spring', 'summer', 'autumn', 'winter'] as const
export type TitleSeason = typeof titleSeasons[number]
export type Season = Exclude<TitleSeason, 'auto'>

// Iceland keeps UTC all year (Atlantic/Reykjavik has no daylight saving), so
// the UTC month is the month in Iceland. Spring is April and May, summer June
// to August, autumn September and October, winter November to March.
const byMonth: readonly Season[] = ['winter', 'winter', 'winter', 'spring', 'spring', 'summer',
  'summer', 'summer', 'autumn', 'autumn', 'winter', 'winter']

export function seasonInIceland(date: Date): Season {
  return byMonth[date.getUTCMonth()] ?? 'winter'
}

// The season the title shows now: the chosen one, or the date's on Auto.
export function titleSeasonNow(profile: Pick<Profile, 'titleSeason'>, date: Date = new Date()): Season {
  const chosen = profile.titleSeason
  return chosen !== 'auto' && (titleSeasons as readonly string[]).includes(chosen) ? chosen : seasonInIceland(date)
}

export const titleSeasonName = (value: TitleSeason) => ({
  auto: tr('Auto', 'Sjálfvirkt'), spring: tr('Spring', 'Vor'), summer: tr('Summer', 'Sumar'),
  autumn: tr('Autumn', 'Haust'), winter: tr('Winter', 'Vetur'),
})[value]
