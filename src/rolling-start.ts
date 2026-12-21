import type { Race } from './race'

/** Launch an already constructed race on the last film frame. Distances
 * stay absolute on the circuit. A normal grid keeps its qualifying order. */
export function rollingStart(race:Race,speed=12,lead=false) {
  race.countdown=0
  const line=Math.max(...race.racers.map(r=>r.distance))
  for(const racer of race.racers){
    racer.speed=speed
    racer.distance-=line
    if(lead){
      if(racer===race.player)racer.distance=racer.lateral=0
      else racer.distance-=7
    }
  }
  race.throttle=1
  return race
}
