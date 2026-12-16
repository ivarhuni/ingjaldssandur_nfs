import { db } from './mix-bus'

// Every song plays at one reference loudness, so a boom tuned against one song
// is not lost against another. At the default faders a song at the reference
// leaves the game near -16 LUFS, under the headroom impacts live in.
export const songReferenceLufs = -10.5
// Until an imported song is measured, assume a loud commercial master, so an
// unknown song is never pushed over the effects.
export const unmeasuredLufs = -8

export function songTrimDb(track?:{lufs?:number}) {
  const lufs = track?.lufs
  const measured = typeof lufs === 'number' && Number.isFinite(lufs) ? lufs : unmeasuredLufs
  return Math.max(-12, Math.min(6, songReferenceLufs - measured))
}

export const songTrim = (track?:{lufs?:number}) => db(songTrimDb(track))
