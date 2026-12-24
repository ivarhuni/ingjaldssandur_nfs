import { ear } from './ear'
import { arrival, type Studio } from './sound-studio'
import type { ValleyClip } from './valley-strips'

// The show at the line, heard from where the lens stands. A shell opens a few
// hundred metres off, so its picture comes first and its blow a moment later,
// duller the further away it is, and then the mountains have it.
export type Festive = 'mortar' | 'paper' | 'spray' | 'peony' | 'willow' | 'ring' | 'heart' | 'crackle' | 'star'
interface Place { readonly x:number, readonly y:number, readonly z:number }

const clips:Record<Festive, ValleyClip> = {
  mortar:'mortar', paper:'paper', spray:'spray', peony:'peony', willow:'willow', crackle:'crackle', ring:'peony', heart:'peony', star:'crackle',
}

/** Where a burst stands for the listener: its lateness, its strength, its side and what the air leaves of it. */
export function heard(at:Place, from:Pick<typeof ear, 'x'|'y'|'z'|'rightX'|'rightZ'> = ear) {
  const dx = at.x - from.x, dy = at.y - from.y, dz = at.z - from.z, metres = Math.hypot(dx, dy, dz)
  return {late:arrival(metres), gain:1.25 / (1 + (metres / 240) ** 1.3), pan:.8 * (dx * from.rightX + dz * from.rightZ) / Math.max(30, metres), cut:18000 / (1 + metres / 70)}
}

/** Returns the seconds from now until it has gone, for the mountain that answers. */
export function festive(s:Pick<Studio, 'valley'|'duckMusic'>, out:AudioNode, t:number, what:Festive, at?:Place, pan = 0) {
  const there = at ? heard(at) : {late:0, gain:what === 'mortar' ? .5 : .9, pan, cut:undefined}
  s.valley.play(out, t + there.late, clips[what], there.gain, there.pan, .94 + .14 * Math.random(), there.cut)
  if (what !== 'mortar' && what !== 'spray') s.duckMusic(t + there.late, 3.5, .12, .7)
  return there.late + .6
}
