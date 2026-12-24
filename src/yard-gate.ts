import * as T from 'three'
import { fastNormals } from './fast-normals'
import { activeGraphics } from './graphics'
import { gateLift } from './grid-signals'
import type { SkyLight } from './sky'
import { terrainFor } from './terrain-height'
import { isRacingTrack } from './tracks'
import type { Track } from './types'
import { bar, standing, Yard, yardMesh, type P3 } from './yard-kit'
import { bulb, flood, guy, lights, mast } from './yard-parts'
import { girder } from './yard-fork'
import { carrySkins, yardMaterial } from './yard-material'

// The arch over the start: two lattice masts on blocks of concrete, a girder
// between them, and the name on cloth laced into it. The countdown burns in
// deep black cans below the cloth and on both masts.

const sides = [-1,1] as const
const vermilion = 0xe5452a, ink = 0x1a2331

/** Where the cloth hangs: metres over the road, and how far before and behind the middle of the girder. */
export const gateCloth = { middle:5.96+gateLift, high:1.50, out:.50 }

// The upper half of a can over a lamp, so that low sun cannot wash it out.
function visor(y:Yard, x:number, h:number, s:number, r:number, deep:number) {
  const n = 9, at = (i:number,o:number):P3 => { const a = Math.PI*(1.06-1.12*i/n); return [x+r*Math.cos(a),h+r*Math.sin(a),s-o*(deep*(.45+.55*Math.sin(Math.max(0,Math.min(Math.PI,a)))))] }
  y.skin('oxide',{paint:ink,wear:.08})
  y.net([0,1].map(o=>Array.from({length:n+1},(_,i)=>at(i,o))),(i,j)=>[j*.1,i*deep],{both:true})
}

export function buildGate(track:Track, station:number, span:number, seed:number, {signals = true, detail = true} = {}) {
  const y = new Yard(seed,detail), {position,right} = track.at(station), space = y.space = standing(position,right), land = terrainFor(track)
  const foot = (x:number,s:number) => { const p = space.point(x,0,s,new T.Vector3()); return land.height(p.x,p.z)-position.y }
  const low = 5.94+gateLift-.83, high = low+1.66, top = high+.55
  girder(y,-span-.62,span+.62,low,high,0,.80,{paint:ink,wear:.05})
  for(const side of sides) {
    const x = side*span
    y.skin('concrete')
    y.box([x,-.12,0],[1.06,1.0,1.9],'b')
    y.near(()=>{ y.skin('zinc'); for(const e of [-1,1]) y.pipe(Array.from({length:7},(_,i)=>[x+e*.32,.38+.16*Math.sin(Math.PI*i/6),-.13+.26*i/6] as P3),.016,5) })
    mast(y,x,0,.38,top,{w:.72,taper:1,first:vermilion,second:ink})
    // Old tyres before the foot, for whoever comes in too wide.
    for(const [dx,s] of [[-.30,-1.38],[.34,-1.44]]) for(let i=0;i<3;i++) {
      y.skin('tyre',{paint:(i+(dx>0 ? 1 : 0))%2 ? 0xf2eee5 : vermilion,wear:.15})
      const h = .13+i*.235
      y.near(()=>y.lathe([x+dx*1.08,h,s],[[.17,-.04],[.15,-.09],[.24,-.118],[.30,-.09],[.315,-.05],[.315,.05],[.30,.09],[.24,.118],[.15,.09],[.17,.04]],15,{axis:'y'}))
      y.far(()=>y.lathe([x+dx*1.08,h,s],[[.315,-.11],[.315,.11],[.15,.10]],6,{axis:'y'}))
    }
    if(isRacingTrack(track)) for(const e of [-1,1]) guy(y,[x+side*.3,top-.2,e*.3],[x+side*2.5,foot(x+side*2.5,e*3.6)+.12,e*3.6])
    bulb(y,[x,top+.16,0],.13,lights.red,3)
    // A horn for the loudspeaker, high up and turned towards the grid.
    y.near(()=>{
      y.skin('oxide',{paint:0xb9bfc0,wear:.06})
      y.lathe([x-side*.62,low-.42,-.42],[[.06,.24],[.09,.02],[.15,-.12],[.27,-.24],[.29,-.25],[.25,-.22],[.10,-.05],[.01,.05]].map(([r,s])=>[r,s] as const),14,{axis:'s'})
      y.skin('zinc')
      y.tube([x-side*.62,low-.42,-.2],[x-side*.30,low-.36,-.2],.022,5)
      // The cable of the lamps runs down the mast into its box.
      y.skin('tyre',{paint:ink})
      y.pipe([[x+side*.20,low-.1,-.42],[x+side*.24,3.9,-.43],[x+side*.21,1.5,-.42],[x+side*.24,.9,-.44]],.018,5)
      y.skin('zinc',{tone:.6})
      y.box([x+side*.22,.98,-.45],[.26,.34,.16])
    })
  }
  // Laces from the hem of the cloth to the chords, on both faces.
  const {middle,high:tall,out} = gateCloth, wide = span-.50, n = Math.round(2*wide/.62)
  y.near(()=>{
    y.skin('rope',{paint:0xf2eee5})
    for(const e of [-1,1]) for(let i=0;i<=n;i++) {
      const x = -wide+2*wide*i/n
      for(const v of [-1,1]) y.tube([x,middle+v*(tall/2-.03),e*out],[x+.10*(i%2 ? 1 : -1),v>0 ? high+.03 : low-.03,e*.42],.009,4)
    }
  })
  // Lamps on arms that light the cloth from below, and a warm row along the crown.
  for(const e of [-1,1]) for(const x of [-.62*span,.62*span]) {
    y.near(()=>{ y.skin('zinc'); y.tube([x,low+.02,e*.40],[x,low-.10,e*.98],.020,5) })
    flood(y,[x,low-.02,e*1.05],-e,lights.white,1.6)
  }
  const bulbs = Math.round(2*span/.9)
  for(let i=0;i<=bulbs;i++) bulb(y,[-span+2*span*i/bulbs,high+.13,-.40],.062,lights.bulb,2.4)
  y.near(()=>{ y.skin('tyre',{paint:ink}); y.tube([-span,high+.07,-.40],[span,high+.07,-.40],.014,4) })
  if(signals) {
    const m = 4.92+gateLift
    // The bank below the cloth hangs in a frame from the lower chord.
    y.skin('zinc')
    for(const x of [-1.45,1.45]) for(const s of [-.15,-.42]) y.member([x,m+.2,s],[x,low+.04,s],bar(.05,.05))
    for(let i=-2;i<=2;i++) visor(y,i*.635,m,-.56,.268,.30)
    for(const side of sides) for(let j=0;j<3;j++) visor(y,side*span,1.82+.83*j,-.70,.352,.34)
  }
  return y
}

export function gateMesh(track:Track, station:number, span:number, light:SkyLight, winter:boolean, signals = true) {
  const yard = buildGate(track,station,span,signals ? 7 : 8,{signals,detail:activeGraphics().model!=='low'})
  const mesh = carrySkins(yardMesh(yard.geometry(),yardMaterial({light,winter}),70))
  mesh.name = signals ? 'Start arch' : 'Finish arch'
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

/** Pictures printed on cloth that hangs in the arch, a little full between its laces. */
export function lacedCloth(map:T.Texture, light:SkyLight) {
  const g = new T.PlaneGeometry(1,1,40,5), p = g.attributes.position
  for(let i=0;i<p.count;i++) {
    const u = p.getX(i)+.5, v = p.getY(i)+.5, hem = Math.sin(Math.PI*v)
    p.setZ(i,.07*hem*(.55+.45*Math.sin(u*23)*Math.sin(u*9.1+1.7))+.012*Math.cos(u*2*Math.PI*20)*(1-hem))
  }
  fastNormals(g)
  // Cloth lets a little light through; after dark the lamps below are on it.
  const lit = light==='aurora' ? .62 : light==='rain' ? .30 : light==='sunset' ? .26 : .20
  const material = new T.MeshStandardMaterial({map,emissiveMap:map,emissive:new T.Color(lit,lit*.97,lit*.90),roughness:.82,metalness:0})
  return {geometry:g,material}
}
