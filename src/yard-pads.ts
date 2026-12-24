import * as T from 'three'
import { airstrip } from './airstrip'
import { forkAt } from './race-forks'
import { raceStunts } from './race-stunts'
import type { ItemGate } from './race-items'
import { roadStations, runwayBlend } from './road-surface'
import { coursePieces } from './set-piece-director'
import { isRacingTrack } from './tracks'
import type { Track } from './types'
import { Yard, bar, rowSpace, standing, type P3, type Row } from './yard-kit'
import { board, guy, lights, mast, pennants } from './yard-parts'

// A boost lane: plates of ship's steel bolted down on the gravel between two
// kerbs, with arrows of light let into them that run the way you go. Over its
// start a board of climbing arrows hangs from a wire between two masts, so a
// driver knows from far off which lane pushes him.

/** Height of the plates over the road. The road itself keeps its shape. */
export const padLift = .027
/** Metres from one arrow to the next, and how wide the kerbs are. */
export const padStep = 3, padKerb = .34
/** Cycles of light along a lane at this moment. */
export const padFlow = (seconds:number) => seconds*1.18

export const padHead = /* glsl */`
  uniform float padRun;
  uniform vec3 padSize;
`
// deckUV is metres across from the middle and metres along. padSize holds the
// half width inside the kerbs, the length and the pitch of the arrows.
export const padPaint = /* glsl */`
  if (lamps.a != 0.) {
    float side = abs(deckUV.x), along = deckUV.y, half_ = lamps.a, long_ = padSize.y;
    float pixel = max(fwidth(deckUV.x),fwidth(along)), aa = clamp(.55 * pixel,.003,.5);
    float fine = 1. - smoothstep(.010,.05,pixel);
    float wave = .5 + .5 * cos(6.2832 * (2. * along / long_ - padRun));
    float power = wave * wave * wave;
    // Diodes under a thick pane: dots up close, a band of light from afar.
    vec2 spot = fract(deckUV / .075) - .5;
    float dots = mix(.62,1.5 * smoothstep(.44,.22,length(spot)) + .10,fine);
    vec3 cyan = vec3(.10,.80,.90), hot = mix(cyan * 1.35,vec3(.62,1.12,1.16) * 2.9,power) * dots * mix(1.,1.35,yardNight);
    if (side > half_) {
      // The line of light along the kerb.
      base.rgb = vec3(.02);
      coated = 0.;
      yardMetal = 0.;
      yardRough = .16;
      yardTilt = vec2(0.);
      totalEmissiveRadiance += hot;
      snowOnDeck = 0.;
    } else {
      float grit = yardNoise(vec2(deckUV.x * 1.1 + 3.,along * .16)), smear = yardNoise(vec2(deckUV.x * 5.3,along * .19));
      float wheels = (exp(-pow((side - .9) / .5,2.)) + .5 * exp(-pow((side - 2.6) / .6,2.))) * (.5 + .5 * grit);
      coated = 1.;
      paint = vec3(.0105,.0290,.0760) * (1. + .6 * (grit - .5));
      base.rgb = mix(base.rgb,vec3(.36,.37,.38),.6);
      gloss = .5 * (1. - clamp(wheels,0.,1.));
      // Plates of a metre and a half, a row of bolts on either side of a joint.
      vec2 off = vec2(mod(deckUV.x + .75,1.5) - .75,mod(along + .75,1.5) - .75);
      float joint = min(abs(off.x),abs(off.y));
      yardShade *= 1. - .75 * (1. - smoothstep(.006,.012 + aa,joint));
      vec2 bolt = vec2(mod(deckUV.x + .125,.25) - .125,abs(off.y) - .06);
      float head = fine * (1. - smoothstep(.017,.021 + .3 * aa,length(bolt)));
      yardTilt += head * vec2(bolt.x,bolt.y * sign(off.y)) / .02 * .6;
      wear = .02 + .34 * clamp(wheels,0.,1.) + .16 * exp(-pow(joint / .04,2.)) + .3 * head;

      // The arrow: a channel with a steel lip, and a pane with light under it.
      float lead = mod(along + side * .62 - .4,padSize.z) - .5 * padSize.z;
      float reach = half_ - .42;
      float out_ = max(abs(lead) - .36,side - reach);
      float frame = 1. - smoothstep(.075 - aa,.075 + aa,out_), glass = 1. - smoothstep(-aa,aa,out_);
      // Short of the ends the last arrow stops, whole.
      float inside = step(.5,along - .2) * step(along,long_ - .6);
      frame *= inside; glass *= inside;
      coated *= 1. - frame;
      base.rgb = mix(base.rgb,mix(vec3(.46,.48,.50),vec3(.010,.016,.022),glass),frame);
      yardMetal = mix(yardMetal,.85 * (1. - glass),frame);
      yardRough = mix(yardRough,mix(.34,.13,glass),frame);
      yardTilt *= 1. - glass;
      totalEmissiveRadiance += hot * glass * (1. - .45 * clamp(wheels,0.,1.) * smoothstep(.3,.8,smear));
      // A bar of light at the way in.
      float sill = 1. - smoothstep(.09 - aa,.09 + aa,abs(along - .22));
      coated *= 1. - sill;
      totalEmissiveRadiance += vec3(.62,1.12,1.16) * 2.4 * dots * sill;
      // What the light throws on the steel beside it.
      totalEmissiveRadiance += (paint * 3. + .012) * cyan * (.5 + power) * exp(-max(out_,0.) * 3.2) * (1. - glass) * mix(.35,2.,yardNight) * inside;
      dirt = max((1. - smoothstep(0.,3.,along + 3. * (grit - .5))) * .6 * smoothstep(.3,.8,patchy),.30 * smoothstep(.5,.95,grit) * smoothstep(.4,.8,smear)) * (1. - glass);
      snowOnDeck = clamp(.55 - 1.6 * wheels - .3 * smear - .9 * max(frame,sill),0.,1.);
    }
  }
`

/** Where masts may stand: not beside a ramp, a loop or a ford, and not where a fork has signs of its own. */
export function boardOver(track:Track, gate:ItemGate) {
  if(!isRacingTrack(track) || gate.kind!=='pad') return false
  const at = gate.distance-gate.length*.5
  if(forkAt(raceStunts(track).forks,gate.distance)) return false
  if(coursePieces(track).some(p=>at>p.start-22 && at<p.start+p.span+30)) return false
  // The start gate stands alone.
  return at>45 && at<track.length-45
}

/** A road sign on the verge ahead of the wet ruts: here you slide. */
export function buildRutSign(track:Track, gate:ItemGate, ground:(x:number,z:number)=>number, seed:number, detail = true) {
  const y = new Yard(seed,detail), at = gate.distance-gate.length*.5-9, side = Math.sign(gate.lateral) || 1
  const {position,right} = track.at(at), x = side*(track.width/2+1.9)
  y.space = standing(position,right)
  const p = y.space.point(x,0,0,new T.Vector3()), foot = ground(p.x,p.z)-position.y, r = .92, mid = foot+2.05
  y.skin('concrete')
  y.box([x,foot+.02,0],[.42,.3,.42],'b')
  y.skin('zinc')
  y.tube([x,foot,0],[x,mid+r*.8,0],.045,8)
  y.near(()=>{ for(const h of [-.35,.35]) y.box([x,mid+h,-.05],[.5,.05,.03]) })
  y.skin('zinc',{tone:.4})
  y.quad([x,mid-r,-.085],[x-r,mid,-.085],[x,mid+r,-.085],[x+r,mid,-.085])
  y.film(0xffa51c,1)
  y.quad([x,mid-r,-.09],[x+r,mid,-.09],[x,mid+r,-.09],[x-r,mid,-.09],[[0,-1],[1,0],[0,1],[-1,0]])
  return y
}

export function buildPad(track:Track, gate:ItemGate, ground:((x:number,z:number)=>number)|undefined, seed:number, detail = true) {
  const y = new Yard(seed,detail), stride = track.length/roadStations(track).segments
  const from = gate.distance-gate.length*.5, long = gate.length, half = gate.width/2, inner = half-padKerb
  // The plates follow the road's own stations, so they lie on it over every crest.
  const first = Math.floor(from/stride)-1, last = Math.ceil((from+long)/stride)+1, rows:Row[] = []
  for(let i=first;i<=last;i++) {
    const {position,right,forward} = track.at(i*stride), flat = Math.hypot(forward.x,forward.z)
    rows.push({position:position.clone(),right:right.clone(),up:new T.Vector3(0,1,0),forward:new T.Vector3(forward.x/flat,0,forward.z/flat)})
  }
  const road = rowSpace(rows,first*stride-from,stride)
  y.space = road
  const cuts = [0]
  for(let i=first;i<=last;i++) { const s = i*stride-from; if(s>.02 && s<long-.02) cuts.push(s) }
  cuts.push(long)
  const mark = inner, x0 = gate.lateral
  const flat = (a:number,b:number,ha:number,hb:number,s0:number,s1:number) => {
    const at = [[a,ha,s0],[b,hb,s0],[b,hb,s1],[a,ha,s1]] as const
    const i = y.quad(...at.map(([x,h,s]):P3=>[x0+x,h,s]) as [P3,P3,P3,P3],[[a,s0],[b,s0],[b,s1],[a,s1]])
    if(i!==undefined) at.forEach(([x,,s],k)=>y.deckAt(i+k,x,s))
  }
  y.skin('chequer',{shift:[0,0],tone:.5})
  y.deck(mark)
  for(let i=0;i<cuts.length-1;i++) for(const [a,b] of [[-inner,0],[0,inner]]) flat(a,b,padLift,padLift,cuts[i],cuts[i+1])
  y.deck(0)
  // Down to the gravel at both ends.
  y.skin('chequer',{paint:0x14233b,wear:.3,tone:.5})
  for(const [s0,s1,h0,h1] of [[-.5,0,-.01,padLift],[long,long+.5,padLift,-.01]]) y.quad([x0-half,h0,s0],[x0+half,h0,s0],[x0+half,h1,s1],[x0-half,h1,s1])
  const high = .118, blocks = Math.round(long/1.5)
  for(const e of [-1,1]) {
    const run:P3[] = [], top0 = e*(half-.09), top1 = e*(half-.24)
    for(let b=0;b<blocks;b++) {
      const s0 = long*b/blocks, s1 = long*(b+1)/blocks
      y.skin('oxide',{paint:b%2 ? 0xf2eee5 : 0x14233b,wear:.10})
      const face = (a:number,ha:number,c:number,hc:number) => {
        const p:P3 = [x0+a,ha,s0], q:P3 = [x0+c,hc,s0], r:P3 = [x0+c,hc,s1], t:P3 = [x0+a,ha,s1]
        if(e>0) y.quad(q,p,t,r); else y.quad(p,q,r,t)
      }
      // From the road up, over, and down to the plates.
      face(e*half,-.02,top0,high)
      face(top1,high,e*inner,padLift)
      if(!b) y.quad(...(e>0 ? [[x0+e*inner,-.02,s0],[x0+e*half,-.02,s0],[x0+top0,high,s0],[x0+top1,high,s0]] : [[x0+e*half,-.02,s0],[x0+e*inner,-.02,s0],[x0+top1,high,s0],[x0+top0,high,s0]]) as [P3,P3,P3,P3])
      if(b%2===0) y.near(()=>{ y.skin('zinc'); y.bolt([x0+e*(half-.05),high*.5,s0+.12],'y',1,.026,.022) })
      run.push([0,0,s0])
    }
    y.skin('zinc',{shift:[0,0]})
    y.deck(mark)
    for(let i=0;i<cuts.length-1;i++) if(e>0) flat(top1,top0,high,high,cuts[i],cuts[i+1]); else flat(top0,top1,high,high,cuts[i],cuts[i+1])
    y.deck(0)
  }
  if(!ground || !boardOver(track,gate)) return y

  // Two masts on the verges with a wire between them, and the board on it.
  const s = 1.2, {position,right} = track.at(from+s), edge = T.MathUtils.lerp(track.width/2,airstrip.width/2,runwayBlend(track,from+s))
  y.space = standing(position,right)
  const reach = edge+2.6, foot = (x:number,d = 0) => {
    const p = y.space.point(x,0,d,new T.Vector3())
    return ground(p.x,p.z)-position.y
  }
  const top = 8.7, tops:P3[] = []
  for(const e of [-1,1]) {
    const x = e*reach, low = Math.min(foot(x),foot(x+e*.4))-.25
    y.skin('concrete')
    y.box([x,low+.28,0],[.95,.62,.95],'b')
    mast(y,x,0,low+.55,top,{w:.50,first:0x14233b,second:0xf2eee5,taper:.62})
    tops.push([x-e*.10,top-.15,0])
    for(const d of [-1,1]) { const a = x+e*2.6, b = d*2.3; guy(y,[x,top-.25,0],[a,foot(a,b)+.12,b]) }
  }
  const [l,r] = tops, sag = .55, wide = Math.min(3.1,gate.width-.6), tall = 1.75
  const wire = (x:number) => { const f = (x-l[0])/(r[0]-l[0]); return l[1]-sag*4*f*(1-f) }
  y.skin('zinc')
  y.near(()=>{
    y.pipe(Array.from({length:13},(_,i)=>{ const x = l[0]+(r[0]-l[0])*i/12; return [x,wire(x),0] as P3 }),.017,4)
    for(const e of [-1,1]) y.tube([x0+e*wide*.42,wire(x0+e*wide*.42),0],[x0+e*wide*.42,wire(x0)-.30,0],.014,4)
  })
  const under = wire(x0)-.32-tall
  board(y,[x0,under,-.05],wide,tall,lights.cyan,1)
  y.near(()=>{ y.skin('oxide',{paint:0x14233b,wear:.1}); y.member([x0-wide/2-.1,under+tall+.10,.02],[x0+wide/2+.1,under+tall+.10,.02],bar(.08,.08)) })
  for(const [p,q] of [[l,[x0-wide/2-.25,wire(x0-wide/2-.25)-.02,0]],[[x0+wide/2+.25,wire(x0+wide/2+.25)-.02,0],r]] as [P3,P3][])
    pennants(y,p,q,.12,Math.max(3,Math.round((q[0]-p[0])/.85)),[0x39c6e0,0xf2eee5])
  return y
}
