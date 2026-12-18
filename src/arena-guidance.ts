import { arenaRadius, tedderRadius, wrapHeading, type ArenaDriver, type ArenaLayout, type Trick } from './arena-sim'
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

export function arenaLayoutName(layout:ArenaLayout) {
  return layout==='town' ? tr('Crate Party','Kassaveisla') : tr('The Ring','Hringurinn')
}

export function arenaLayoutCopy(layout:ArenaLayout) {
  return layout==='town'
    ? tr('Smash yellow crates and topple the castle towers. Everything else bounces. Most points in 90 seconds wins.',
      'Brjóttu gula kassa og felldu kastalaturnana. Allt annað skoppar. Flest stig á 90 sekúndum vinna.')
    : tr('Send rivals flying with foam, hay bales and a spinning tedder. Most points in 90 seconds wins.',
      'Þeyttu bílum út úr hringnum með froðu, heyrúllum og heyþyrlu. Flest stig á 90 sekúndum vinna.')
}

/** Hollow tower shapes on the town HUD (G4). */
export const townTowerGoal=5
// Toppled towers that fill each shape. A round on the gas alone tops 29-63
// towers, most of them late, so the first shape lands in the opening burst
// and the last one takes aimed play. The last shape fills only from half
// time (src/arena-sim.ts keepReady): on gas alone the fifth shape is full in
// 78 of 100 probe rounds, never before 45 s.
export const townTowerSteps=[2,6,12,22,34] as const

export function townTowerShapes(towers:number) {
  return townTowerSteps.filter(step=>towers>=step).length
}

// Kassaveisla has one rule: yellow breaks, everything else bounces (A7).
export function townTip(me:ArenaDriver, time:number) {
  if(time<0) return tr('Smash yellow crates · Most points wins','Brjóttu gula kassa · Flest stig vinna')
  if(time<6) return tr('Yellow breaks · Everything else bounces','Gult brotnar · Allt annað skoppar')
  if(me.charge===0) return tr('Release boost to recharge','Slepptu nitróinu til að hlaða')
  if(me.units===0 && time>12) return tr('Drive into anything yellow','Keyrðu á allt sem er gult')
  return ''
}

export function townSummary(units:number) {
  const singular=units%10===1 && units%100!==11
  return units+tr(units===1?' crate smashed':' crates smashed',singular?' kassi brotinn':' kassar brotnir')
}

export function arenaAwardLabel(base:number) {
  if(base===350) return tr('Ring out','Ýtt út')
  if(base===150) return tr('Bump','Árekstur')
  if(base===90) return tr('Foam','Froða')
  if(base===65) return tr('Tedder','Heyþyrla')
  // Town stunts (stuntPoints in src/arena-sim.ts).
  if(base===300) return tr('Big jump','Stórt stökk')
  if(base===400) return tr('Loop','Lykkja')
  if(base===200) return tr('Spring','Gormahopp')
  // A bale and a light bump both earn 100. The snapshot cannot distinguish them.
  return tr('Hit','Högg')
}
