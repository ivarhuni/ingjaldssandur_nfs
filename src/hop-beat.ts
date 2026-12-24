import type { ItemGate } from './race-items'
import type { Race } from './race'
import type { TrickRun } from './race-tricks'
import { isRacingTrack } from './tracks'
import type { Track } from './types'

// Flugvöllur has no tunnel to turn over in. Its trick is the hop off the cyan
// lane, before the big loop and after the first ramp: the same key at the top
// of the glass, the same three dots and the same three knocks on wood as at the
// great places. This only reads the race; what a hop gives is PadHop's.

/** What the sign and the knocks read, of a great place or of a hop. */
export type TrickBeat = Pick<TrickRun,'phase'|'bars'|'side'|'until'|'grade'|'count'|'more'|'extra'>

// Which of a lap's hop strips are called out, counted from the line.
const called:Readonly<Record<string,readonly number[]>> = {airport:[0,1]}
export const callsHops = (track:Track) => track.id in called && isRacingTrack(track)

/** The small tag at the dial for every other hop: never for a beginner, never beside the great key. */
export const tagsHops = (race:Pick<Race,'difficulty'|'track'>) => race.difficulty!=='rookie' && !callsHops(race.track)

/** Seconds between two knocks: a second and a half from the first to the press. */
export const hopBeatTime = .5

type HopRace = Pick<Race,'padHop'|'player'|'track'|'assisted'|'difficulty'|'countdown'>

class HopBeat implements TrickBeat {
  phase:TrickBeat['phase'] = 'away'
  bars = 0
  until = Infinity
  readonly side = 1
  readonly grade = undefined
  readonly count = 0
  readonly more = false
  readonly extra = 0
  private gate?:ItemGate

  read({padHop:hop,player:p,track,assisted,difficulty,countdown}:HopRace):this {
    const gate = hop?.target
    if(gate!==this.gate) {
      this.gate = gate
      this.bars = 0
    }
    const cue = hop?.cue, on = !!gate && countdown<=0 && p.finished===null && (cue==='hop' || cue==='flags') &&
      called[track.id].includes(hop!.next) && Math.abs(p.lateral-gate.lateral)<gate.width*.5+(assisted ? .7 : .22)
    if(!on) {
      // Pressed, thrown, braking or beside the lane: nothing is asked.
      this.phase = 'away'
      this.until = Infinity
      return this
    }
    const gap = gate.distance-gate.length*.5-(p.distance-Math.floor(p.distance/track.length)*track.length)
    // The middle of the time in which a tap counts before the lane.
    this.until = gap/Math.max(1,p.speed)-(assisted && difficulty==='rookie' ? .3 : .25)
    this.bars = Math.max(this.bars,Math.min(3,Math.floor(4-Math.max(0,this.until)/hopBeatTime)))
    this.phase = cue==='hop' ? 'now' : this.bars ? 'bars' : 'call'
    return this
  }
}

const beats = new WeakMap<object,HopBeat>()
/** The beat of the strip ahead, or nothing on a circuit that has a place of its own. */
export function hopBeat(race:HopRace):TrickBeat|undefined {
  if(!race.padHop || !callsHops(race.track))return
  let beat = beats.get(race.padHop)
  if(!beat)beats.set(race.padHop,beat = new HopBeat())
  return beat.read(race)
}
