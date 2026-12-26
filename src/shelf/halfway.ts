import { readBakery } from '../bakery-save'
import { christmasStops, readChristmas } from '../christmas-drive'
import { fishingAt } from '../fishing'
import { readFlight } from '../flight-play'
import { readKubb } from '../kubb-match'
import { readKept } from '../missions/grafa/kept'
import { readTrip } from '../missions/jolakafbatur/trip'
import { readHut } from '../missions/kastalinn/save'
import { readAt } from '../plough-play'
import { readRoadworks } from '../roadworks-play'
import { shepherdAt } from '../shepherd-play'
import { readTrail } from '../trailride-drive'
import { birdsAt } from '../wildlife-play'

/** What was left in the middle and goes on from there, of the adventures that keep their own place. */
export function halfway():string[] {
  const lummur=readBakery(), road=readRoadworks()
  const flying=(id:'heli'|'plane'|'haywing')=>{const at=readFlight(id).active;return !!at&&(at.target>0||at.queued)}
  const all:Record<string,boolean>={
    bakery:lummur.part!=='mix'||lummur.far>0,christmas:!!readChristmas().active,roadworks:road.active&&road.step>0,shepherd:shepherdAt()>1,
    fishing:fishingAt()>0,birds:birdsAt()>0,kubb:readKubb().round>0,plough:readAt()>0,
    quad:readTrail('quad').target>0,six:readTrail('six').target>0,sled:readTrail('sled').target>0,
    heli:flying('heli'),plane:flying('plane'),haywing:flying('haywing'),
    grafa:readKept().loads>0,kastalinn:readHut().part>0,jolakafbatur:readTrip().part>1,
  }
  return Object.keys(all).filter(id=>all[id])
}
/** The farm the lights go to next. */
export function christmasStop():string|undefined {
  const at=readChristmas().active
  return at?christmasStops[at.leg].name:undefined
}
