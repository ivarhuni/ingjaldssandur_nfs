import { amp, blastRadius, exposedSeat, reactionFor } from './item-core'
import { carHalf, flames, keepShot, spendShot, type ItemBehaviour, type ItemHost } from './item-seam'
import type { ItemShot } from './race-items'

// Heyrúllubomba, Brekka's special (decision §2.2, Opus card 10): a hay
// bale with a lit fuse bowled down the lane. It keeps its offset from the
// road centre and bursts on the first car, on another projectile, on the
// road edge or when the fuse burns down after six seconds. No second press.
export const baleBomb = {
  fuse:6,
  // The shot outlives its fuse by this much, so the burst lands in a step
  // hook before the race retires the spent shot. Guests read the fuse
  // left from life minus this.
  tail:.25,
  // Forward speed is max(v + lead, least); Back rolls it at back m/s.
  lead:25, least:60, back:-25,
  // Bale against another projectile, centre to centre, in metres.
  projectile:1.2,
} as const
export const baleShot = 'balebomb.bale'
// A bot bowls at an assisted human ahead on this share of its draws (Opus §5.5).
const assistedShare = .35
// Per race: whether each bot drew the share that may bowl at an assisted human.
const newShares = () => new Map<number,boolean>()

const wrap = (delta:number, length:number) => delta-Math.round(delta/length)*length
// Shots that fly over the pack, not along the road: the New Year rocket
// (I8, named by the <kind>.<name> rule). The bale rolls under them.
const aloft = (shot:Pick<ItemShot,'kind'>) => shot.kind.startsWith('firework.')
export const fuseLeft = (shot:Pick<ItemShot,'life'>) => Math.max(0,shot.life-baleBomb.tail)
const speedFor = (speed:number, back:boolean, reach=1) =>
  back ? baleBomb.back : Math.max(speed+baleBomb.lead*reach,baleBomb.least*reach)

// Today's straight-shot forecast (the spare tyre's range and horizon, Opus
// §5.5) run at the bale's speed in its own lane: the next car ahead within
// 180 m, reached within 4.8 s. guarded asks about a car that would block it.
const reach = {range:180, horizon:4.8} as const
function forecast(host:ItemHost, index:number, guarded:boolean) {
  const target=host.next(index,reach.range)
  if(target<0)return -1
  const s=host.states[target]
  if((s.immune>0 || s.shield>0)!==guarded)return -1
  const d=host.racers[index], rival=host.racers[target]
  const gap=wrap(rival.distance-d.distance,host.length)-2.4
  const closing=speedFor(d.speed,false)-rival.speed
  if(closing<=0)return -1
  const t=Math.max(0,gap)/closing
  const lane=rival.lateral+Math.max(-2,Math.min(2,(rival.sideSpeed ?? 0)*Math.min(.45,t)))
  return t<=reach.horizon && Math.abs(lane-d.lateral)<=carHalf.width ? target : -1
}

// The burst: one blast event, then each car in reach takes its class from
// the distance to the bale (flip in the core, bounce to the edge). The car
// that set it off earns the thrower's pass boost; the rest do not.
function burst(host:ItemHost, shot:ItemShot, struck=-1) {
  const blast=host.event('blast',shot.owner,'balebomb',shot.distance,shot.lateral,shot.owner)
  const scale=shot.level===2?1.35:1
  blast.radius=blastRadius('balebomb',amp(shot.heat)*scale)
  Object.assign(blast,flames(shot.heat))
  for(let j=0;j<host.racers.length;j++){
    if(j===shot.owner || !host.live(j))continue
    const d=host.racers[j]
    const offset=Math.hypot(wrap(d.distance-shot.distance,host.length),d.lateral-shot.lateral)
    const {reaction}=reactionFor('balebomb',offset/scale,host.helps(j),exposedSeat(d.car?.id ?? ''),{heat:shot.heat})
    if(reaction)host.strike(j,shot,reaction,{reward:j===struck})
  }
  return spendShot
}

export const balebomb:ItemBehaviour = {
  kind:'balebomb', replaces:['wool'], shots:[baleShot], aimBack:true, guard:false,
  use(host,index,{back,heat,level=1}){
    const d=host.racers[index], distance=d.distance+(back?-3:2.4)
    // From a car on the verge it starts just inside the edge, not on it.
    for(const offset of level===3 ? [-1.8,1.8] : [0]){
      const edge=host.edgeAt(distance,d.lateral+offset)-.05
      const lateral=Math.max(-edge,Math.min(edge,d.lateral+offset))
      host.launch({kind:baleShot,owner:index,target:-1,distance,lateral,speed:speedFor(d.speed,back,amp(heat)),
        sideSpeed:0,life:baleBomb.fuse+baleBomb.tail,...flames(heat),...level===1?{}:{level}})
    }
  },
  step(host,shot,dt){
    if(shot.life<=baleBomb.tail+1e-9)return burst(host,shot)
    host.warnPath(shot,0)
    if(host.move(shot,dt))return burst(host,shot)
    for(const other of host.shots){
      if(other===shot || aloft(other) || other.owner===shot.owner && other.kind===baleShot)continue
      if(Math.abs(other.lateral-shot.lateral)>baleBomb.projectile)continue
      if(Math.abs(wrap(other.distance-shot.distance,host.length))>baleBomb.projectile)continue
      host.remove(other)
      if(shot.level===2 && !shot.pierced){shot.pierced=true;continue}
      return burst(host,shot)
    }
    const j=host.contact(shot,carHalf.width)
    return j<0 ? keepShot : burst(host,shot,j)
  },
  collide(host,shot,racer){burst(host,shot,racer)},
  forecast,
  // The shared gates already hold fire on a just-hit assisted child.
  bot(host,index){
    const target=forecast(host,index,false)
    if(target<0)return false
    return !host.helps(target) || host.memory('balebomb',newShares).get(index)===true
  },
  drawn(host,index){
    host.memory('balebomb',newShares).set(index,host.roll()<assistedShare)
  },
  validShot:shot=>shot.kind===baleShot && shot.sideSpeed===0 && shot.life<=baleBomb.fuse+baleBomb.tail &&
    (shot.speed<0 ? shot.speed>=baleBomb.back-.01 : shot.speed>=baleBomb.least-.01),
}
