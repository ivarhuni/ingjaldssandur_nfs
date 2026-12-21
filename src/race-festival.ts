import { neonDress } from './neon-dress'
import { featureReady, type CourseFeature } from './course-cards'
import { isRacingTrack } from './tracks'
import { Festival } from './race-festival-kit'
import { bellFlight } from './race-festival-bell'
import { fenceGulls } from './race-festival-gulls'
import { skippingShell } from './scallop-kite'
import { airshow, balloons, sheep, terns, whale, windsocks } from './race-festival-flight'
import { waterfallStars, farmer, lanterns, pinwheels, tractor } from './race-festival-meadow'
import type { Track } from './types'
import type { SkyLight } from './sky'
import { drain, type Steps } from './steps'

// Fictional, temporary village celebrations on the short family circuits.
// A time trial, tour, story or free drive may share the same farm ID.
// Each installation is built in this order when the raced card holds the
// stations it reads.
const makers:Record<string,readonly (readonly [CourseFeature,(fair:Festival)=>void])[]>={
  brekka:[['brekka.kites',sheep],['brekka.bell',bellFlight]],
  astun:[['astun.garden',pinwheels]],
  saebol:[['saebol.whales',whale],['saebol.shell',skippingShell]],
  hraun:[['hraun.mitten',farmer]],
  vonarland:[['vonarland.lanterns',lanterns]],
  'saebol-1':[['saebol-1.windsocks',windsocks],['saebol-1.gulls',fenceGulls]],
  alfadalur:[['alfadalur.mobile',waterfallStars]],
  'saebol-3':[['saebol-3.parade',tractor]],
  villingadalur:[['villingadalur.mobiles',terns]],
  hals:[['hals.balloons',balloons]],
  airport:[['airport.airshow',airshow]],
}

type Ground=(x:number,z:number)=>number
export const raceFestival=(track:Track,light:SkyLight,ground:Ground,neon=false)=>drain(festivalSteps(track,light,ground,neon))
export function* festivalSteps(track:Track,light:SkyLight,ground:Ground,neon=false):Steps<Festival|undefined> {
  if(!isRacingTrack(track))return
  const fair=new Festival(track,light,ground)
  for(const [feature,make] of makers[track.id])if(featureReady(feature)) {
    yield
    make(fair)
  }
  if(neon)neonDress(fair,ground)
  fair.update(0)
  return fair
}
