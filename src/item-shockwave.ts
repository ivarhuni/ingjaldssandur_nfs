import { amp, blastRadius, exposedSeat, reactionFor, shockwaveClear, type Heat } from './item-core'
import { carHalf, flames, spendShot, type ItemBehaviour, type ItemHost } from './item-seam'
import type { ItemShot } from './race-items'

// Hvellur, the shockwave (decision §2.1, §2.2; Opus card 5). A 0.25 s
// wind-up that the field can see (the seat's active item), then a 9 m blast
// round the car: a spin within 5 m, a bounce to 9 m and a wobble to 12 m.
// It pops every projectile within 12 m and clears the driver's mud and
// slick. Its strikes come from a shot that never travels.
export const windUp=.25
export const blastShot='shockwave.blast'
// Pops drawn and heard per blast; the rest of the projectiles just vanish.
export const shownPops=4

const wrap=(delta:number,length:number)=>delta-Math.round(delta/length)*length
// Centre to centre, in road metres.
export function apart(host:Pick<ItemHost,'length'>, a:{distance:number,lateral:number}, b:{distance:number,lateral:number}) {
  return Math.hypot(wrap(a.distance-b.distance,host.length),a.lateral-b.lateral)
}

// Projectiles on the road. Not the gatling's burst or the rocket ride,
// which ride on their cars, and not the New Year rocket in the sky, which
// only a Hvellur under its gold ring pops. Shots are named <kind>.<name>.
const projectile=(shot:ItemShot)=>
  !shot.kind.startsWith('gatling.') && !shot.kind.startsWith('ride.') && !shot.kind.startsWith('firework.')
// The New Year rocket (I8's firework.*) once its gold ring is on its target:
// a Hvellur set off under the ring pops it (reviews/t3-items-i8.md); before
// the ring it is out of reach in the sky. Bots never time it (they answer it
// with Vörn), since incoming() skips it.
const diving=(host:ItemHost, shot:ItemShot)=>shot.kind.startsWith('firework.') && host.warned(shot)!==undefined

function burst(host:ItemHost, index:number, heat:Heat, scale=1) {
  const d=host.racers[index], s=host.states[index]
  const blast=host.event('blast',index,'shockwave',d.distance,d.lateral,index)
  blast.radius=blastRadius('shockwave',amp(heat)*scale)
  Object.assign(blast,flames(heat))
  const radius=Math.min(20,shockwaveClear*amp(heat)*scale)
  let pops=0
  for(const shot of [...host.shots]){
    if(!(projectile(shot) || diving(host,shot)) || apart(host,shot,d)>radius)continue
    host.remove(shot)
    if(pops++<shownPops)host.event('block',index,'shockwave',shot.distance,shot.lateral,shot.owner)
  }
  const wave:ItemShot={kind:blastShot,owner:index,target:-1,distance:d.distance,lateral:d.lateral,speed:d.speed,sideSpeed:0,life:0,...flames(heat)}
  for(let j=0;j<host.racers.length;j++){
    if(j===index || !host.live(j))continue
    const distance=apart(host,host.racers[j],d)
    if(distance>radius)continue
    host.popTrail?.(j,index)
    const {reaction}=reactionFor('shockwave',distance/scale,host.helps(j),exposedSeat(host.racers[j].car?.id ?? ''),{heat})
    if(reaction)host.strike(j,wave,reaction,{reward:reaction!=='wobble'})
  }
  s.slow=s.slip=0
}

// Seconds until a shot aimed at this seat reaches it, and the metres it
// will still be away when the wind-up ends.
function incoming(host:ItemHost, index:number) {
  const d=host.racers[index]
  let nearest=Infinity
  for(const shot of host.shots){
    if(shot.target!==index || !projectile(shot))continue
    const gap=wrap(d.distance-shot.distance,host.length)
    const closing=Math.sign(gap)*(shot.speed-d.speed)
    const left=Math.abs(gap)-Math.max(0,closing)*windUp
    if(Math.abs(gap)<=shockwaveClear || (closing>0 && left<=shockwaveClear-carHalf.length))nearest=Math.min(nearest,left)
  }
  return nearest
}

export const shockwave:ItemBehaviour={
  kind:'shockwave', replaces:['parcel','spring'], shots:[blastShot], aimBack:false, guard:false, duration:windUp,
  use(host,index) {
    const s=host.states[index]
    s.slow=s.slip=0
  },
  // The blast goes off on the last tick of the wind-up.
  tick(host,index,_dt,run) {
    if(run.left<=0){
      burst(host,index,run.heat,run.level>1?1.35:1)
      if(run.level===3 && !run.pulse && _dt>0){run.pulse=true;run.left=.5}
    }
  },
  // The wave never travels: a stray one leaves the road.
  step:()=>spendShot,
  collide() {},
  forecast:()=>-1,
  answers:(host,index)=>incoming(host,index)<Infinity,
  // A projectile aimed at this car will be inside 12 m when the wind-up
  // ends, or two rivals are within 6 m and none of them is an assisted
  // child. Never hoarded past 700 m.
  bot(host,index) {
    if(incoming(host,index)<Infinity)return true
    const d=host.racers[index]
    let close=0, child=false
    for(let j=0;j<host.racers.length;j++)if(j!==index && host.live(j) && apart(host,host.racers[j],d)<=6){
      close++
      child||=host.helps(j)
    }
    if(close>=2 && !child)return true
    return d.distance-(host.states[index].rack[0]?.drawnAt ?? d.distance)>700
  },
  validShot:()=>false,
}
