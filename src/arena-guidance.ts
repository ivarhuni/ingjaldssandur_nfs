import { arenaRadius, tedderRadius, wrapHeading, type ArenaDriver, type Trick } from './arena-sim'
import { tr } from './i18n'

export function arenaEdgeTip(me:ArenaDriver, brake:string, active=false) {
  if(me.outUntil) return ''
  const near=me.radial>arenaRadius-10
  const outward=me.x*me.vx+me.z*me.vz
  if(outward<0) return ''
  if(Math.hypot(me.vx,me.vz)<1) {
    const nose=me.x*Math.sin(me.yaw)-me.z*Math.cos(me.yaw)
    return near && nose>me.radial*.5 ? tr('Hold '+brake+' to reverse','Haltu '+brake+' inni til að bakka') : ''
  }
  // Project the velocity across the circular deck, including sideways slides.
  // Give an active warning a wider exit threshold to avoid flicker as the
  // car turns. Motion back towards the centre always clears it immediately.
  const lead=active?1.8:1.25
  if(!near && Math.hypot(me.x+me.vx*lead,me.z+me.vz*lead)<arenaRadius) return ''
  if(me.speed<-.5) return tr('Accelerate back into the ring','Gefðu í til að komast inn í hringinn')
  const inward=wrapHeading(Math.atan2(-me.x,me.z)-me.yaw)
  return inward<0 ? tr('← Turn left to stay in','← Beygðu til vinstri inn í hringinn') :
    tr('Turn right to stay in →','Beygðu til hægri inn í hringinn →')
}

export function arenaPowerTip(kind:Trick) {
  if(kind===0) return tr('Foam · Aim at one car within 48 m','Froða · Miðaðu á bíl innan 48 m')
  if(kind===1) return tr('Bale · Aim at a group within 36 m','Rúlla · Miðaðu á hóp innan 36 m')
  return tr('Tedder · '+tedderRadius+' m in all directions','Heyþyrla · '+tedderRadius+' m í allar áttir')
}

export function arenaAwardLabel(base:number) {
  if(base===350) return tr('Ring out','Ýtt út')
  if(base===150) return tr('Bump','Árekstur')
  if(base===90) return tr('Foam','Froða')
  if(base===65) return tr('Tedder','Heyþyrla')
  // A bale and a light bump both earn 100. The snapshot cannot distinguish them.
  return tr('Hit','Högg')
}
