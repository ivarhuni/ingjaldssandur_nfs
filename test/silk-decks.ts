import * as T from 'three'
import { courseCard } from '../src/course-cards'
import { FlightChain, silkJump } from '../src/flight-prizes'
import { airKind } from '../src/piece-air'
import { jumpLip } from '../src/race-jumps'
import type { Track } from '../src/types'

// Each ramp or big-jump deck the race builds for a full race: how many
// of its top vertices carry the silk apron mark, whether it is the silk
// game's deck, and whether driving over its lip at -3 m wins a colour.
export function silkDecks(track: Track) {
  const specs = (courseCard(track)?.pieces ?? []).filter(p => p.kind === 'air')
  const art = airKind.build(track, specs, {light: 'day', winter: false, prizes: 'all'})
  const ramps: T.Mesh[] = []
  art.root.getObjectByName('Festival jump ramps')?.traverse(n => { if ((n as T.Mesh).isMesh) ramps.push(n as T.Mesh) })
  const decks = specs.filter(p => p.profile === 'ramp' || p.profile === 'big')
  assert(ramps.length === decks.length, track.id)
  const silk = silkJump(track)
  return decks.map((spec, i) => {
    const mark = ramps[i].geometry.attributes.silk as T.BufferAttribute
    let apron = 0
    for (let v = 0; v < mark.count; v++) if (mark.getW(v) === 1) apron++
    const chain = new FlightChain(track), lip = spec.start + jumpLip * spec.span
    for (let d = lip - 12; d < lip + 1; d += .5) chain.step(d, -3, 40)
    return {start: spec.start, apron, silk: !!silk && silk.start === spec.start, awards: chain.silkLane !== undefined}
  })
}

function assert(ok: boolean, message: string): asserts ok {
  if (!ok) throw new Error(message)
}
