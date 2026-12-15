import { isRacingTrack } from './tracks'
import { Festival } from './race-festival-kit'
import { airshow, balloons, sheep, terns, whale, windsocks } from './race-festival-flight'
import { waterfallStars, farmer, lanterns, pinwheels, tractor } from './race-festival-meadow'
import type { Track } from './types'
import type { SkyLight } from './sky'

// Fictional, temporary village celebrations on the short family circuits.
// A time trial, tour, story or free drive may share the same farm ID.
const makers:Record<string,(fair:Festival)=>void>={
  brekka:sheep, astun:pinwheels, saebol:whale, hraun:farmer, vonarland:lanterns,
  'saebol-1':windsocks, alfadalur:waterfallStars, 'saebol-3':tractor,
  villingadalur:terns, hals:balloons, airport:airshow,
}

export function raceFestival(track:Track,light:SkyLight,ground:(x:number,z:number)=>number) {
  if(!isRacingTrack(track))return
  const fair=new Festival(track,light,ground)
  makers[track.id](fair)
  fair.update(0)
  return fair
}
