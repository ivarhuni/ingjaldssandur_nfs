import * as T from 'three'
import { Kit, retain, type ItemModel, type Part } from './item-models'

// The three home specials' models (I9 owns them; item-models holds the
// shared prizes). Metres in the vehicle's frame: +Y up, +Z to the rear.
// Roof parts ride the rails and leave the centre of the roof open, as the
// shared rail mounts do (DESIGN.md: the centre of the screen is the road
// ahead). The crest and the jet wash hang from the root, at road level
// round the car, and show while the item runs (animate with fire 1).

export type HomeModel = 'balebomb' | 'wave' | 'jet'

const hay=0xf2c24a, straw=0xc98f2a, chaff=0xfff0a6
const sea=0x0f74d8, surf=0x17dce9, foam=0xf4ffff

// A hay bale on its side with two red straps, a fuse at the hub of one end
// and nothing else, so it can roll: the axis runs along +Z, fuse end at +Z.
// Scale 1 is today's homing bale, 0.724 m in radius (track-machinery hayRoll).
const baleCuts:[number,number,number?][]=[
  [-.705,0],[-.705,.45,straw],[-.695,.607,hay],[-.646,.695,straw],[-.47,.709,hay],[-.333,.724,0xff3726],
  [-.176,.724,0xfffbe5],[-.098,.709,hay],[.098,.709,straw],[.176,.724,0xfffbe5],[.333,.724,0xff3726],
  [.47,.709,hay],[.646,.695,straw],[.695,.607,hay],[.705,.45,straw],[.705,0,chaff],
]
export const baleSize={radius:.724, half:.705} as const
function bale(k:Kit, scale:number, sides:number) {
  const cuts=baleCuts.map(([d,r,hex])=>hex===undefined ? [d*scale,r*scale] : [d*scale,r*scale,hex]) as
    [[number,number],...[number,number,number][]]
  k.turn([0,0,0],'z',sides,cuts)
  // Wound straw on the end faces: a darker spiral band on each.
  for (const s of [-1,1]) {
    const z=s*(baleSize.half*scale+.004)
    for (let i=0;i<10;i++) {
      const a=i*Math.PI/5, b=a+Math.PI/5, r0=.18*scale, r1=.3*scale
      const p=(r:number,t:number):[number,number,number]=>[r*Math.cos(t),r*Math.sin(t),z]
      if (s>0) k.face(straw,p(r0,a),p(r1,a),p(r1,b),p(r0,b))
      else k.face(straw,p(r0,b),p(r1,b),p(r1,a),p(r0,a))
    }
  }
  // The fuse: a dark cap on the hub and a short cord.
  const end=baleSize.half*scale
  k.turn([0,0,end],'z',6,[[0,.075*scale+.02],[.06,.075*scale+.02,k.ink],[.11,.05,k.ink],[.12,0,k.trim]])
  k.box(k.ink,[0,0,end+.2],[.035,.035,.16])
}
// A four-point spark, crossed so it reads from behind and from the side.
function spark(k:Kit, size:number) {
  const { white, lemon, trim }=k
  const planes=[(u:number,v:number):[number,number,number]=>[u,v,0],(u:number,v:number):[number,number,number]=>[0,v,u]]
  for (let i=0;i<4;i++) {
    const a=i*Math.PI/2+.4, c=Math.cos(a), s=Math.sin(a), w=.22*size
    for (const at of planes) {
      // A diamond spike: from the core, out past a waist, to the tip.
      const core=at(0,0), tip=at(c*size,s*size)
      const l=at(.35*c*size-s*w,.35*s*size+c*w), r=at(.35*c*size+s*w,.35*s*size-c*w)
      const hex=i%2 ? lemon : white
      k.face(hex,core,r,tip,l)
      k.face(hex,core,l,tip,r)
      k.face(trim,core,at(-s*w*.8,c*w*.8),at(.3*c*size,.3*s*size))
      k.face(trim,core,at(.3*c*size,.3*s*size),at(-s*w*.8,c*w*.8))
    }
  }
}

// Held: the bale on the left rail, fuse out to the side, and a plunger box
// on the right rail. Nothing above the centre of the roof.
function baleMount(k:Kit) {
  const scale=.42
  const left=k.unit('left'), right=k.unit('right')
  const y=.186+baleSize.radius*scale
  const roll=k.part('Bale bomb roll',left,()=>{
    bale(k,scale,12)
  },0,y,0)
  // Axis across the car, the fuse end outwards.
  roll.rotation.y=-Math.PI/2
  k.part('Bale bomb cradle',left,()=>{
    k.foot()
    for (const z of [-.2,.2]) k.box(k.ink,[0,.2,z],[.5,.06,.08])
  },0,0,0)
  const tip=baleSize.half*scale+.3
  const flicker=k.part('Bale bomb spark',left,()=>spark(k,.14),-tip,y,0)
  k.part('Bale bomb plunger',right,()=>{
    k.foot()
    k.box(k.red,[0,.31,0],[.3,.24,.36])
    k.box(k.ink,[0,.44,0],[.32,.03,.38])
    k.box(k.steel,[0,.52,0],[.04,.14,.04])
    k.box(k.lemon,[0,.6,0],[.3,.05,.06])
  },0,0,0)
  k.animate=(seconds)=>{
    flicker.scale.setScalar(.8+.35*Math.abs(Math.sin(23*seconds)))
    flicker.rotation.x=7*seconds
  }
}

// In flight: today's bale size, drawn from instanced pools by the show.
// The roll is centred on its axis, which runs across the road (+X), with
// the fuse at +X. The spark is centred; the shadow and the straw sit on
// the road under and behind the bale.
let flightParts:{roll:T.BufferGeometry, spark:T.BufferGeometry, shadow:T.BufferGeometry, straw:T.BufferGeometry}|undefined
export const sparkReach=baleSize.half+.36
export function baleFlight() {
  if (flightParts) return flightParts
  const k=new Kit('circuit')
  const roll=k.geometry(()=>bale(k,1,16)).rotateY(Math.PI/2)
  const flame=k.geometry(()=>spark(k,.3))
  const shadow=k.geometry(()=>{
    // A two-tone cartoon shadow, 1.7 m across and 1.5 m along.
    const p=(r:number,t:number):[number,number,number]=>[.85*r*Math.cos(t),0,.75*r*Math.sin(t)]
    for (let i=0;i<16;i++) {
      const a=i*Math.PI/8, b=a+Math.PI/8
      k.face(0x161a28,[0,0,0],p(.72,b),p(.72,a))
      k.face(0x2c3140,p(.72,a),p(.72,b),p(1,b),p(1,a))
    }
  })
  const chips=k.geometry(()=>{
    // Loose straw thrown up behind the bale, both faces drawn.
    for (let i=0;i<9;i++) {
      const x=Math.sin(i*8.3)*.62, y=.18+.5*Math.abs(Math.sin(i*2.7)), z=.95+i*.2
      const t=i*1.9, u=.16*Math.cos(t), v=.16*Math.sin(t)
      const hex=[hay,straw,chaff][i%3]
      const a:[number,number,number]=[x-u,y-v,z], b:[number,number,number]=[x+u,y+v,z]
      const c:[number,number,number]=[x+u,y+v+.035,z+.03], d:[number,number,number]=[x-u,y-v+.035,z+.03]
      k.face(hex,a,b,c,d)
      k.face(hex,d,c,b,a)
    }
  })
  return flightParts={roll,spark:flame,shadow,straw:chips}
}

// A curling water wall either side of the car and a bow wave in front:
// the 6 m crest. The profile is x across, y up, from the foot outwards.
const curl:[number,number,number][]=[
  [1.55,0,sea],[2.15,.34,sea],[2.6,.78,surf],[2.92,1.12,surf],[2.98,1.3,foam],[2.7,1.4,foam],[2.4,1.22,surf],
]
// A surfboard lying flat on low chocks, nose forward. It stays below the
// centre notch of the roof, and its nose starts behind the point where the
// sight line to a rival 20 m ahead dips nearest the roof.
const board:[number,number][]=[
  [0,-.55],[.12,-.48],[.2,-.36],[.26,-.16],[.285,.08],[.28,.4],[.25,.65],[.2,.82],[.12,.93],[0,.95],
]
function waveMount(k:Kit) {
  const bridge=k.unit('bridge')
  const { ink, white, red }=k
  k.part('Wave surfboard',bridge,()=>{
    for (const z of [-.1,.6]) k.box(ink,[0,.03,z],[.5,.06,.08])
    const top=.12, low=.07
    const outline=[...board,...board.slice(1,-1).reverse().map(([x,z]):[number,number]=>[-x,z])]
    for (let i=0;i<outline.length;i++) {
      const [x0,z0]=outline[i], [x1,z1]=outline[(i+1)%outline.length]
      // The deck: cyan with a white rail along the edge.
      k.face(surf,[0,top,0],[x1*.8,top,z1*.8],[x0*.8,top,z0*.8])
      k.face(white,[x0*.8,top,z0*.8],[x1*.8,top,z1*.8],[x1,top-.01,z1],[x0,top-.01,z0])
      k.face(sea,[x0,top-.01,z0],[x1,top-.01,z1],[x1,low,z1],[x0,low,z0])
      k.face(sea,[x0,low,z0],[x1,low,z1],[x1,top-.01,z1],[x0,top-.01,z0])
    }
    // A red stripe down the deck and a blue nose.
    k.face(red,[-.035,top+.003,.85],[.035,top+.003,.85],[.035,top+.003,-.42],[-.035,top+.003,-.42])
    k.face(sea,[0,top+.004,-.54],[.1,top+.004,-.42],[-.1,top+.004,-.42])
  },0,0,0)
  const crest=k.part('Wave crest',k.root,()=>{
    const stations=[-4.2,-3.2,-2.2,-1.1,0,1.1,2.2]
    for (const s of [-1,1]) for (let i=1;i<stations.length;i++) for (let j=1;j<curl.length;j++) {
      // Taper the wall towards the bow and the tail.
      const height=(z:number)=>.55+.45*Math.min(1,(z+4.4)/2,(2.6-z)/1.6)
      const point=(z:number,c:number):[number,number,number]=>[s*curl[c][0],curl[c][1]*height(z),z]
      const a=stations[i-1], b=stations[i]
      const [p,q,r,t]=s>0 ? [point(a,j-1),point(b,j-1),point(b,j),point(a,j)] : [point(b,j-1),point(a,j-1),point(a,j),point(b,j)]
      k.face(curl[j][2],p,q,r,t)
      k.face(curl[j][2],t,r,q,p)
    }
    // The bow: a low foam arc joining the walls ahead of the nose.
    for (let i=0;i<8;i++) {
      const arc=(n:number,r:number,y:number):[number,number,number]=>{
        const a=Math.PI*(n/8)
        return [-Math.cos(a)*r,y,-4.2-Math.sin(a)*.9*r/1.6]
      }
      k.face(surf,arc(i,1.55,0),arc(i+1,1.55,0),arc(i+1,1.2,.55),arc(i,1.2,.55))
      k.face(foam,arc(i,1.2,.55),arc(i+1,1.2,.55),arc(i+1,.9,.62),arc(i,.9,.62))
    }
  },0,0,0)
  crest.visible=false
  k.animate=(seconds,fire=0,level=1)=>{
    crest.visible=fire>0
    // fire is 1 while it runs, more for a hot one: a wider crest, further ahead.
    crest.scale.set(fire*(1+.5*(level-1)),fire*(1+.08*Math.sin(9*seconds)),fire)
  }
}

// Twin jet pods on the rails pointing back, glowing nozzles, afterburners
// with shock diamonds, and the wash: chevrons that stream back over the
// 12 m behind the car.
function jetMount(k:Kit) {
  const { ink, steel, ice, white, red, cyan, lemon, trim }=k
  const y=.5
  const flames:Part[]=[]
  for (const side of ['left','right'] as const) {
    const rail=k.unit(side)
    k.part('Jet pod',rail,()=>{
      k.foot()
      k.box(steel,[0,.24,.05],[.1,.12,.42])
      k.turn([0,y,0],'z',12,[
        [-.62,0],[-.62,.15,cyan],[-.64,.2,ink],[-.6,.235,white],[-.47,.25,ice],[-.3,.25,red],[-.16,.25,ice],
        [.3,.23,steel],[.42,.2,ink],[.52,.165,steel],[.55,.13,trim],[.55,0,lemon],
      ])
      k.fin([0,y,.05],Math.PI/2,.22,.46,.42,.05,red)
      for (const a of [-Math.PI/6,-5*Math.PI/6]) k.fin([0,y,.15],a,.2,.36,.3,.04,ink,red)
    },0,0,0)
    flames.push(k.part('Jet afterburner',rail,()=>{
      const ring=(i:number,z:number,r:number):[number,number,number]=>{
        const a=i*Math.PI/5
        return [Math.cos(a)*r,y+Math.sin(a)*r,z]
      }
      const cuts:[number,number,number][]=[[.55,.12,white],[.72,.16,white],[.9,.08,lemon],[1.1,.14,lemon],[1.3,.06,trim],
        [1.5,.11,trim],[1.7,.05,red],[2,0,red]]
      for (let j=1;j<cuts.length;j++) for (let i=0;i<10;i++) {
        const [z0,r0]=cuts[j-1], [z1,r1,hex]=cuts[j]
        if (r1) k.face(hex,ring(i,z0,r0),ring(i+1,z0,r0),ring(i+1,z1,r1),ring(i,z1,r1))
        else k.face(hex,ring(i,z0,r0),ring(i+1,z0,r0),ring(0,z1,0))
      }
    },0,0,0))
  }
  for (const flame of flames) flame.visible=false
  const wash=k.part('Jet wash chevrons',k.root,()=>{
    // Four chevrons 3 m apart, each 3 m across, pointing back.
    for (let n=0;n<4;n++) for (const s of [-1,1]) {
      const z=n*3
      for (const [h,hex] of [[.25,white],[.55,cyan]] as const) {
        k.face(hex,[0,h,z+.9],[s*1.5,h,z],[s*1.5,h+.12,z],[0,h+.12,z+.9])
        k.face(hex,[0,h+.12,z+.9],[s*1.5,h+.12,z],[s*1.5,h,z],[0,h,z+.9])
      }
    }
  },0,0,0)
  wash.visible=false
  k.animate=(seconds,fire=0,level=1)=>{
    wash.visible=fire>0
    for (let i=0;i<2;i++) {
      flames[i].visible=fire>0
      flames[i].scale.set(1,1,fire*(1+.12*Math.sin(47*seconds+2*i)))
    }
    // Behind the rear bumper, streaming back and repeating every 3 m.
    // fire is 1 while it burns, more for a hot one: a longer, wider wash.
    const length=fire*(1+.5*(level-1))
    wash.scale.set(fire,fire,length)
    wash.position.z=2.4+length*((seconds*18)%3)
  }
}

const draw:Record<HomeModel,(k:Kit)=>void> = {balebomb:baleMount, wave:waveMount, jet:jetMount}

// As item-models build(): geometry is shared per name, each part leased.
export function homeModel(kind:HomeModel):ItemModel {
  const kit=new Kit('circuit')
  kit.root.name=kind
  draw[kind](kit)
  const { root, anchors, animate, parts }=kit
  root.updateMatrixWorld()
  const releases=parts.flatMap((p:Part)=>[retain(p.geometry),retain(p.material)])
  return { root, anchors, animate, parts, dispose() {
    root.removeFromParent()
    for (const release of releases) release()
    releases.length=parts.length=0
    root.clear()
  } }
}
