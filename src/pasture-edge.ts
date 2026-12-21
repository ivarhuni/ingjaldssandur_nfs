import { fastNormals } from './fast-normals'
import * as T from 'three'
import { isDescent } from './descent'
import { ranged } from './descent-scenery'
import type { Frame } from './farm-kit'
import { onAirfieldRoad } from './airfield-fields'
import { plots } from './hay-plots'
import { roughPasture } from './rough-pasture'
import { drain, type Steps } from './steps'
import type { terrainFor } from './terrain-height'

// Select individual sides of the cuts in docs/hayfields.md. The short runs
// of stock wire and stones cleared from the meadows are artistic placements.
// Leave the farmyards, the old plots east of Brekka and the strand open.
const margins: Record<string, number[]> = {
  'west-windrows':[0], 'west-below-lane':[2], 'church-meadow':[1],
  'south-house':[1,5], 'bench-mid':[1], 'bench-end':[1,3,4],
  'across-624':[1,5], 'east-lower':[0,3], 'west-elbow':[4],
  'west-cross':[0], 'diagonal':[6], 'astun-fan':[1], 'astun-west':[0],
  'astun-south':[2], 'astun-southeast':[3], 'ain-ochre':[5], 'ain-west-bank':[0],
  'brekka-north':[0,2,3], 'brekka-upper':[1], 'west-middle':[1],
  'bend-inner':[1], 'bend-outer':[2], 'opposite-barn':[1],
}

// Broken ribbons of rough pasture in the uncut gaps between the coastal
// plots. Same anchors and field reference as the fences, independent of
// the route. The small scree fans on the valley side are artistic details.
const headlands: Record<string, number[]> = {
  'west-cross':[1], 'west-elbow':[3,4],
  'across-624':[0,2,6], 'east-upper':[2,3], 'east-lower':[0,5],
  'diagonal':[5], 'south-house':[2], 'bench-east':[2],
}
const heath = [
  [1150,1380,1096,1158], [1162,1338,1215,1370], [1214,1419,1198,1232],
  [1269,1408,1228,1181], [1232,1320,1308,1273], [1340,1254,1298,1139],
]

// One opaque batch for the circuit. At these distances wire spans need
// only two triangles. The earth bank and leaning posts have solid relief.
export function pastureEdges(land: ReturnType<typeof terrainFor>, world: Frame,
                             clear: (p: Frame, radius: number) => boolean) {
  return drain(pastureEdgeSteps(land,world,clear))
}

export function* pastureEdgeSteps(land: ReturnType<typeof terrainFor>, world: Frame,
                                  clear: (p: Frame, radius: number) => boolean): Steps<T.Object3D | undefined> {
  const east=(-23.7049-land.track.lon)*45400, south=(land.track.lat-66.0572)*111500
  const positions:number[]=[], colors:number[]=[], index:number[]=[]
  const color=new T.Color()
  function vertex(site:Frame,x:number,y:number,z:number,tint:number,gain=1) {
    const p=site.point(x,y,z)
    positions.push(p.x,p.y,p.z)
    color.setHex(tint).multiplyScalar(gain)
    colors.push(color.r,color.g,color.b)
  }
  function quad(a:number,b:number,c:number,d:number) {
    index.push(a,b,c,a,c,d)
  }
  // Reuse a tapered footprint for pale split posts and the rough darker
  // stones at the foot of the bank. Bury the open base below the grade.
  function block(p:Frame,w:number,h:number,d:number,rake:number,tint:number,stone=false) {
    const base=positions.length/3, vary=Math.sin(rake*30)
    for (const top of [false,true]) {
      const taper=top ? (stone ? .56 + .17*vary : .91) : 1
      for (const [u,v] of [[-1,-1],[-1,1],[1,1],[1,-1]]) {
        const cut = stone ? (.21*v + .18*u*vary)*w : 0
        vertex(p,u*w*taper + (top ? rake : 0),top ? h+cut : -.28,v*d*taper,tint,top ? 1.22 : .16)
      }
    }
    for (let i=0;i<4;i++) {
      const a=base+i,b=base+(i+1)%4
      quad(a,b,b+4,a+4)
    }
    quad(base+4,base+5,base+6,base+7)
  }
  function build(run:Frame[],seed:number,spacing:number) {
    if (run.length<5) return
    // Fixed geographic phase keeps patches in place across race routes.
    for (let j=0;j<run.length;j++) {
      const p=run[j], k=j+seed
      const lean=Math.sin(k*3.23), wear=Math.cos(k*5.74)
      const strong = j===0 || j===run.length-1
      const width=strong ? .106 : .078
      block(p,width,1.29+.07*wear,width,.07*lean,wear>.34 ? 0xdfdbc5 : 0xb3b09c)
      if (j) for (const h of [.58,1.06]) {
        const a=positions.length/3
        for (const q of [run[j-1],p]) {
          vertex(q,0,h-.017,0,0x57594b)
          vertex(q,0,h+.017,0,0x979b8b)
        }
        quad(a,a+1,a+3,a+2)
      }
      if (strong || Math.sin(k*7.82)*Math.cos(k*2.39)<.28) continue
      const amount=1+Math.floor((1+lean)*2)
      for (let i=0;i<amount;i++) {
        const slant=Math.cos(7.8*k+2.9*i)
        const size=.52+.26*Math.sin(k*2.15+i*1.9)
        const q=p.ground(i*.84-1.28,.82+.43*slant,slant)
        block(q,size,size*.93,.8*size,.34*slant,slant>.13 ? 0x75715b : 0x60665e,true)
      }
    }
    // Uncut sod over a shaded lip. Roll it into the terrain at both ends.
    for (let i=0;i<=2*(run.length-1);i++) {
      const k=i+2*seed
      const p=run[i>>1]
      const along=i%2 ? spacing*.5 : 0
      const height=.31+.19*Math.sin(k*.51)+.14*Math.cos(k*1.87)
      const radius=.92+.27*Math.cos(k*1.84)
      const top=i===0 || i===2*(run.length-1) ? -.15 : height
      const first=positions.length/3
      for (const u of [-1,-.36,.24,1]) {
        const q=p.ground(along,radius*u)
        const edge=Math.abs(u)===1
        vertex(q,0,edge ? -.17 : top+.12*u,0,edge ? 0x312a23 : 0x8e9148,.91+.18*Math.sin(k+u))
      }
      if (i) for (let a=first;a<first+3;a++) quad(a-4,a-3,a+1,a)
      if (top<.15 || Math.sin(k*6.9)<.35) continue
      // Sparse straw catches the low sun where the mower missed the wire.
      for (let j=0;j<3;j++) {
        const x=along+(j-1)*.4, z=.27*Math.cos(k+j)
        const a=positions.length/3
        vertex(p,x-.2,top-.18,z-.17,0x484631)
        vertex(p,x+.14,top+.29+.13*Math.cos(k+j),z,0xcdba74)
        vertex(p,x+.2,top-.17,z+.16,0x666230)
        index.push(a,a+1,a+2)
      }
    }
  }
  for (const [name,,,,ring] of plots) for (const side of margins[name]??[]) {
    const [ax,az]=ring[side], [bx,bz]=ring[(side+1)%ring.length]
    const dx=bx-ax,dz=bz-az, length=Math.hypot(dx,dz)
    // The midpoint test rejects whole sides before sampling the DEM.
    if (land.distance(east+ax+dx/2,south+az+dz/2)>260+length/2) continue
    yield
    const heading=Math.atan2(-dz,dx), n=Math.ceil(length/4.3)
    const run:Frame[]=[]
    for (let i=1;i<n;i++) {
      const p=world.ground(east+ax+dx*i/n,south+az+dz*i/n,heading)
      const {x,z,y}=p.origin
      // Split rather than bridge steep drops, vehicle paths or water.
      const valid=clear(p,7) && !land.inYard(x,z) && land.nearbyRiver(x,z)>14 &&
        land.roadEdge(x,z)>12 && land.stripOffset(x,z)>52
      if (!valid || (run.length && Math.abs(y-run[run.length-1].origin.y)>.93)) {
        build(run,ax+az+i-run.length,length/n)
        run.length=0
      }
      if (valid) run.push(p)
    }
    build(run,ax+az+n-run.length,length/n)
  }
  if (!index.length) return
  // Bury the six irregular feet on the slope. The broken upper face is
  // flatter than the ground so light catches a rim of exposed basalt.
  function outcrop(q:Frame,size:number,width:number,cover:number,k:number) {
    const a=positions.length/3
    for (let j=0;j<6;j++) {
      const theta=j*Math.PI/3, u=Math.cos(theta), v=Math.sin(theta)
      const r=size*(1+.18*Math.sin(k+j*3.5))
      const foot=q.ground(u*r,v*r*.81)
      vertex(foot,0,-.36,0,0x362d2d)
      vertex(q,u*r*.55+width*.23,size*(.64+.15*u+.11*v),v*r*.46,
        cover>.2 ? 0x777866 : 0x4b5853,1.3-.48*v+.26*u)
    }
    for (let j=0;j<6;j++) {
      const b=a+j*2,c=a+(j+1)%6*2
      quad(b,b+1,c+1,c)
      if (j>0 && j<5) index.push(a+1,c+1,b+1)
    }
  }
  // Keep the broken skyline of the ground beyond the individual blades.
  // Drape each foot independently, including on the flank of Villingadalur.
  function fringe(ax:number,az:number,bx:number,bz:number,scree=false) {
    const dx=bx-ax, dz=bz-az, length=Math.hypot(dx,dz)
    if (land.distance(east+ax+dx/2,south+az+dz/2)>300+length/2) return
    const yaw=Math.atan2(-dz,dx), n=Math.ceil(length/(scree ? 7.8 : 9.6))
    for (let i=0;i<n;i++) {
      // At most 16 faces for sod, 6 for straw and 16 for exposed rock.
      if (index.length/3+38>=20_000) return
      const k=i*2.31+ax+az
      const width=Math.sin(k*1.19), warmth=Math.cos(k*4.1), cover=Math.sin(k*.51)+.58*width
      if (cover<-.64) continue
      const t=(i+.5+.22*warmth)/n
      const sway=(scree ? 12 : 3.3)*(Math.cos(k*.21)+.39*width)
      const p=world.ground(east+ax+dx*t-dz*sway/length,south+az+dz*t+dx*sway/length,yaw+.28*width)
      const {x,y,z}=p.origin
      if (y<4 || y>50 || !clear(p,6) || land.inYard(x,z) || land.roadEdge(x,z)<18 ||
          land.stripOffset(x,z)<56 || land.nearbyRiver(x,z)<19) continue
      const span=2.03+1.11*width, rise=(.46+.13*cover+.09*warmth)*(scree ? .81 : .71)
      // The farm spur crosses the field boundary at a shallow angle.
      // Check the ends of the full crown as well as the centre.
      const left=p.point(-span,0,0), right=p.point(span,0,0)
      if (onAirfieldRoad(land.runway,left.x,left.z) || onAirfieldRoad(land.runway,right.x,right.z)) continue
      const shade=scree ? (warmth>.27 ? 0x596d4c : 0x425c4a)
        : warmth>.57 ? 0x9b914f : warmth<-.23 ? 0x515f39 : 0x787b42
      // Two folds, dark on the underside with a few bright, ragged tips.
      for (let j=-2;j<=2;j++) {
        const u=j*span*.5, v=.39*Math.sin(k+j*1.3), r=.94+.43*Math.cos(k*1.7+j)
        const edge=Math.abs(j)===2
        const a=positions.length/3
        const q=p.ground(u,v)
        const h=edge ? -.18 : rise*(1+.35*Math.sin(k*3.47+j*1.83))
        vertex(p.ground(u,v-r),0,-.19,0,0x252519)
        vertex(q,0,h,0,shade,.97+.38*Math.sin(k+j))
        vertex(p.ground(u,v+r),0,-.19,0,0x35321b)
        if (j>-2) {
          quad(a-3,a-2,a+1,a)
          quad(a-2,a-1,a+2,a+1)
        }
      }
      // Let a broken fringe of seed heads rise above the shaded turf.
      for (let j=0;j<6;j++) {
        const u=span*(j-2.5)*.19, v=Math.cos(k*1.1+j)*.48
        const q=p.ground(u,v)
        const a=positions.length/3
        vertex(q,-.22,-.05,-.14,0x303a24)
        vertex(q,.08+.09*v,rise*(1.43+.51*Math.sin(k+j*1.72)),.05,scree ? 0x637c53 : 0xa3955d)
        vertex(q,.26,.04,.13,0x474d26)
        index.push(a,a+1,a+2)
      }
      if (scree ? width>.01 : warmth>.75) {
        const q=p.ground(span*.38,1.51+.95*width,.39*warmth)
        const size=(scree ? 1.18 : .50)*(.83+.36*warmth)
        if (scree) outcrop(q,size,width,cover,k)
        else block(q,size,size*(.89+.17*width),.76*size,.24*width,0x77735f,true)
      }
    }
  }
  if (!isDescent(land.track)) {
    // Broken strips of taller sedge above Áin beyond the runway and
    // across the two sloping coastal fields between Sæból and the strip.
    fringe(446,819,404,581)
    fringe(285,227,337,286)
    fringe(217,289,230,365)
    yield
    for (const [ax,az,bx,bz] of heath) fringe(ax,az,bx,bz,true)
    for (const [name,,,,ring] of plots) for (const side of headlands[name]??[]) {
      yield
      fringe(...ring[side],...ring[(side+1)%ring.length])
    }
    yield
    roughPasture(land,world,clear,east,south,positions,colors,index)
  }
  yield
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setIndex(index)
  fastNormals(geometry)
  const edges=new T.Mesh(geometry,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
  edges.name='Pasture · field banks'
  return ranged(edges,380)
}
