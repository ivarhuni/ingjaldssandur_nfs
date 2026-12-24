import * as T from 'three'
import { activeGraphics } from './graphics'
import { airstrip } from './airstrip'
import { flightPrizes, silkJump, type FlightPrize } from './flight-prizes'
import { ahead, taken } from './made-ahead'
import { jumpLip, rampArcs } from './race-jumps'
import { trickPlaces } from './race-tricks'
import type { SkyLight } from './sky'
import type { Steps } from './steps'
import type { Track } from './types'
import { yardMesh } from './yard-kit'
import { carrySkins, yardMaterial } from './yard-material'
import { buildRamp, chevronSpan, deckHead, deckPaint, rampSteps, rampStyles, type RampPlan } from './yard-ramp'

export function rampHalf(track:Track, start:number) {
  const runway = track.id==='airport' && start < airstrip.length-airstrip.start
  return runway ? airstrip.width/2+.35 : track.width/2+1.53
}

export interface JumpLook {
  readonly light?:SkyLight, readonly winter?:boolean
  readonly ground?:(x:number,z:number)=>number
  /** False: every deck keeps its own paint, none wears the lanes of the silk game. */
  readonly silk?:boolean
}

// A deck with no pins on a course whose silk game rides another piece:
// its gleam starts past the far rail and it never wears the silk apron,
// which only the silk game's deck marks 1. Without a silk game every
// deck keeps 1; the lane uniform paints nothing there.
const plainDeck = -1

function rampPlan(track:Track, start:number, length:number, look:JumpLook, seed:number, prize?:FlightPrize, size=1, silk?:boolean):RampPlan {
  // Cover the full legal wheel path including both gravel shoulders.
  const half = rampHalf(track,start)
  // silk.w is zero off the deck, otherwise the signed start of the
  // gleam in deck coordinates. Ordinary ramps start beyond the paint;
  // only the silk game's deck carries the silk apron (w 1).
  // Aim 30 cm inside the actual award boundary to allow for steering.
  const pinSide = Math.sign(prize?.lateral ?? 0)
  const onset = prize ? Math.abs(prize.lateral)-prize.reach+.3 : 0
  const mark = pinSide ? pinSide*onset/half : silk===false ? plainDeck : 1
  return {
    track,start,length,size,half,mark,seed,ground:look.ground,style:rampStyles[(seed>>1)%3],
    gilded:x=>pinSide!==0 && pinSide*x>=onset && pinSide*x<=half*chevronSpan,
  }
}
const rampName = ({start,mark}:RampPlan) => 'ramp '+start+' '+mark+' '+activeGraphics().model
const fine = () => activeGraphics().model!=='low'

// A ramp deck over a lap span. `size` scales its rise as src/race-jumps.ts
// scales the arc; today's ramps leave it out.
export interface JumpDeck { readonly start: number, readonly end: number, readonly size?: number }

/** Every ramp of the lap. The leap through the great cod builds its own way up (src/yard-cod.ts). */
export const rampDecks = (track:Track) => rampArcs(track).filter(({start})=>trickPlaces(track).every(({spec})=>Math.abs(spec.start-start)>1e-6))

function rampPlans(track:Track, showFlightLane:boolean, jumps:readonly JumpDeck[], look:JumpLook) {
  const plain = look.silk===false, silk = showFlightLane && !plain ? silkJump(track) : undefined
  const first = showFlightLane ? flightPrizes(track)[0] : undefined
  return jumps.map(({start,end,size},i)=>{
    const length = jumpLip*(end-start)
    const prize = first && first.distance>start+length && first.distance<end ? first : undefined
    return rampPlan(track,start,length,look,paletteSeed(track,i),prize,size,plain ? false : silk && Math.abs(silk.start-start)<1e-6)
  })
}

/** Builds the ramps a step at a time, for makeJumpArt to take: the same course, decks and look. */
export function* jumpsAhead(track:Track, showFlightLane:boolean, jumps:readonly JumpDeck[], look:JumpLook):Steps<void> {
  for(const plan of rampPlans(track,showFlightLane,jumps,look)) yield* ahead(track,rampName(plan),rampSteps(plan,fine()))
}

export function makeJumpArt(track:Track, showFlightLane=false, jumps:readonly JumpDeck[]=rampDecks(track), look:JumpLook={}) {
  const root = new T.Group()
  root.name = 'Festival jump ramps'
  const plain = look.silk===false, silk = showFlightLane && !plain ? silkJump(track) : undefined
  const lane = new T.Vector2(silk ? silk.split/rampHalf(track,silk.start) : 0,-1)
  if (jumps.length) {
    const paint = yardMaterial({light:look.light ?? 'day',winter:look.winter ?? false,
      deck:{head:deckHead,body:deckPaint,uniforms:{silkLane:{value:lane}},key:'jump-deck'}})
    for (const plan of rampPlans(track,showFlightLane,jumps,look)) {
      const yard = taken(track,rampName(plan),()=>buildRamp(plan,fine())), mesh = carrySkins(yardMesh(yard.geometry(),paint))
      mesh.name = 'Festival jump ramp'
      root.add(mesh)
    }
  }
  function setSilk(mask:number|undefined) {
    lane.y = silk && mask!==undefined ? mask : -1
  }
  return Object.assign(root,{setSilk})
}

// Every course has its own paint, and its two ramps never the same.
function paletteSeed(track:Track, i:number) {
  let sum = 0
  for (const letter of track.id) sum = sum*31+letter.charCodeAt(0)>>>0
  return sum%97+i*2+1
}
