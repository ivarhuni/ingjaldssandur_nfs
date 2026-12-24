import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { baleRadius, foamRadius, reentry, tedderRadius, trickDelay, type ArenaRound, type Burst } from './arena-sim'
import { particleDetail } from './particle-detail'
import type { ArenaSound } from './arena-audio'
import type { PropDeclaration } from './arena-signal'
import { clearTapeYellow } from './soapbox'
import { tr } from './i18n'

const tau = Math.PI * 2
const aqua = 0x2feeff, honey = 0xffc035, poppy = 0xff5328
const straw = [0xffee92, honey, 0xc77525, 0xfffae2]
const cinders = [0xfffbcc, poppy, honey, 0xff922f]
// A cartoon pop: white and pastel puffs that burst out and vanish. No ash,
// no smoke, and nothing near the breakable tape yellow.
export const popColours = [0xffffff, 0x9ff4ff, 0xffa6d2, 0xc3b5ff] as const
const popTint = popColours.map(c => new T.Color(c))
// Overshoot to full size, then shrink to nothing: t runs 0-1.
export const popSize = (t:number) => t <= 0 || t >= 1 ? 0 : t < .22 ? 1.18*ease(t/.22) : 1.18*(1-ease((t-.22)/.78))
const clamp = (n:number) => Math.max(0,Math.min(1,n))
const ease = (t:number) => 1 - (1-t)**3

// Each prop is a single mesh. Bake a little contrast into the enamel so
// the tools remain legible in the blue hour and under the northern lights.
function paint(g:T.BufferGeometry, hex:number) {
  const rgb = new T.Color(hex), n = g.getAttribute('normal')
  const colors = new T.BufferAttribute(new Float32Array(n.count*3),3)
  for(let i=0;i<n.count;i++) {
    const v = .72 + .22*n.getY(i) - .1*n.getX(i) - .08*n.getZ(i)
    colors.setXYZ(i,rgb.r*v,rgb.g*v,rgb.b*v)
  }
  return g.setAttribute('color',colors)
}

function baleShape() {
  const parts = [paint(new T.CylinderGeometry(.86,.86,1.86,24).rotateZ(Math.PI/2),honey)]
  for(const sign of [-1,1]) {
    // Coiled ends, binding twine and stalks along the rolling face.
    for(const r of [.18,.42,.66,.84]) parts.push(paint(
      new T.TorusGeometry(r,.042,5,24).rotateY(Math.PI/2).translate(sign*.93,0,0),0xb66519))
    parts.push(paint(new T.TorusGeometry(.87,.055,6,24).rotateY(Math.PI/2).translate(sign*.51,0,0),0x72372a))
  }
  for(let i=0;i<32;i++) {
    parts.push(paint(new T.BoxGeometry(1.7,.052,.075).translate(0,.854,0).rotateX(i*tau/32),straw[i%4]))
  }
  return mergeGeometries(parts)
}

function tedderShape() {
  const parts = [paint(new T.TorusGeometry(1.68,.11,6,40).rotateX(-Math.PI/2),0x224257)]
  for(let i=0;i<8;i++) {
    const turn=i*tau/8
    parts.push(paint(new T.BoxGeometry(.23,.15,2).translate(0,0,1.96).rotateY(turn),poppy))
    parts.push(paint(new T.BoxGeometry(.78,.25,.39).translate(-.22,0,2.94).rotateY(turn),0xffb228))
    for (const dx of [-.44,0]) {
      parts.push(paint(new T.BoxGeometry(.09,.56,.09).rotateZ(-.4).translate(dx,-.29,2.94).rotateY(turn),0xffedbe))
    }
  }
  return mergeGeometries(parts)
}

function soap() {
  // Iridescent edges and two curved reflections on a transparent shell.
  return new T.ShaderMaterial({
    transparent:true, depthWrite:false, toneMapped:false,
    vertexShader:`
      varying vec3 n,v;
      void main() {
        n=normalMatrix*mat3(instanceMatrix)*normal;
        vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);
        v=-p.xyz;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec3 n,v;
      void main() {
        vec3 m=normalize(n);
        float rim=1.-clamp(dot(m,normalize(v)),0.,1.);
        float gleam=smoothstep(.93,.98,dot(m,vec3(-.46,.60,.65)));
        float band=smoothstep(.82,1.,dot(m,vec3(.29,-.81,.5)));
        vec3 tint=mix(vec3(.02,.78,.93),vec3(.67,.38,1.),band);
        gl_FragColor=vec4(mix(tint,vec3(1.),max(gleam,rim*rim)),min(1.,.17+.92*rim+gleam+.33*band));
        #include <colorspace_fragment>
      }`
  })
}

function ripple() {
  // A broken inner rim and a feathered outer contour. The geometry is
  // flat, so the unused vertical scale carries each ring's own opacity.
  return new T.ShaderMaterial({
    transparent:true, depthWrite:false, toneMapped:false,
    vertexShader:`
      varying vec2 point;
      varying vec4 tint;
      void main() {
        tint=vec4(instanceColor,instanceMatrix[1].y);
        point=position.xz;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 point;
      varying vec4 tint;
      void main() {
        float r=length(point);
        float arc=smoothstep(.68,.83,r)*(1.-smoothstep(.83,.88,r));
        arc*=smoothstep(-.55,-.15,sin(14.*atan(point.y,point.x)));
        float edge=smoothstep(.72,.97,r)*(1.-smoothstep(.97,1.,r));
        gl_FragColor=vec4(mix(tint.rgb,vec3(1.),.34*edge*edge),tint.a*max(.53*arc,edge));
        #include <colorspace_fragment>
      }`
  })
}

// All effects are sampled from the same host clock as the hit. Snapshot
// repeats never spawn a second burst. Leaving the field disposes the pools.
export function arenaFx(root:T.Group, game:ArenaRound) {
  const {density,width}=particleDetail()
  const pools:T.InstancedMesh[]=[]
  const pose=new T.Object3D(), tint=new T.Color()
  const enamel=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
  const bright=new T.MeshBasicMaterial({toneMapped:false})
  function pool(name:string,g:T.BufferGeometry,m:T.Material,n:number,colors=false) {
    const mesh=new T.InstancedMesh(g,m,n*game.field.length)
    mesh.name=name
    mesh.frustumCulled=false
    mesh.count=0
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    if(colors) {
      mesh.setColorAt(0,tint)
      mesh.instanceColor!.setUsage(T.DynamicDrawUsage)
    }
    pools.push(mesh)
    root.add(mesh)
    return mesh
  }
  // A driver can ring out during their own trick. Budget for both.
  const bales=pool('Twine-bound bales',baleShape(),enamel,1)
  const tedders=pool('Hay tedder wheels',tedderShape(),enamel,1)
  const wand=pool('Bubble wand',new T.TorusGeometry(.62,.105,8,28),bright,2,true)
  const bubbles=pool('Soap film',new T.SphereGeometry(1,12,8),soap(),1+22*density)
  const rings=pool('Ripple',new T.RingGeometry(.66,1,72).rotateX(-Math.PI/2),ripple(),2,true)
  const clouds=pool('Knockout bloom',paint(new T.IcosahedronGeometry(1,1),0xffffff),enamel,12,true)
  const flecks=pool('Stalks and streamers',new T.OctahedronGeometry(),bright,42*density,true)
  function place(mesh:T.InstancedMesh, x:number,y:number,z:number, w:number,h=w,d=w,
    pitch=0, yaw=0, roll=0, color?:number|T.Color) {
    pose.position.set(x,y,z)
    pose.scale.set(w,h,d)
    pose.rotation.set(pitch,yaw,roll,'YXZ')
    pose.updateMatrix()
    mesh.setMatrixAt(mesh.count,pose.matrix)
    if(color!==undefined) mesh.setColorAt(mesh.count,typeof color==='number'?tint.setHex(color):color)
    mesh.count++
  }
  function spray(x:number,z:number,age:number,seed:number,radius:number,out:boolean) {
    const palette=out?cinders:straw
    for(let i=0;i<(out?24:18)*density;i++) {
      const t=age/(.42+(i%7)*.043)
      if(t>=1) continue
      const a=i*2.39996+seed, reach=(.42+.12*(i%6))*radius*t*(2-t)
      const y=(1-t)*(.9+t*(6+i%9)*(out?1.6:1))
      const w=width*(out?.16:.1)*(1-t*t)
      const length=out?1.1*(1-t):.4
      place(flecks,x+Math.sin(a)*reach,y,z+Math.cos(a)*reach,w,w,length,
        out?t*1.8-1.1:13*t+i,a,0,palette[i%4])
    }
  }
  function foam(b:Burst,age:number,travel:number,yaw:number) {
    const dx=b.tx-b.x, dz=b.tz-b.z
    const start=Math.min(.8,2.55/Math.max(.1,Math.hypot(dx,dz)))
    if(age<.34) {
      const s=1-clamp((age-.1)/.24)**2
      const x=b.x+dx*start, z=b.z+dz*start
      place(wand,x,1.59,z,s,s,s,0,yaw,0,aqua)
      place(wand,x,1.59,z,.7*s,.7*s,.7*s,0,yaw,0,0xfff5e0)
    }
    const n=10*density
    for(let i=0;i<=n;i++) {
      const t=(age-i*.014/density)/travel
      if(t<0 || t>=1) continue
      const f=start+(1-start)*t, a=i*2.4
      const r=i===0?.72:(.13+.065*(i%4))*width
      const drift=i===0?0:.38*Math.sin(a)
      place(bubbles,b.x+dx*f+drift*Math.cos(yaw),1.56+.64*Math.sin(t*Math.PI)+drift,
        b.z+dz*f-drift*Math.sin(yaw),r)
    }
    if(age<travel) return
    for(let i=0;i<12*density;i++) {
      const t=(age-travel)/(.42+.06*(i%6))
      if(t>=1) continue
      const a=i*2.4+b.id, r=(1.7+i%4)*ease(t)
      place(bubbles,b.tx+Math.sin(a)*r,1.14+t*(2+i%5)-t*t*2,b.tz+Math.cos(a)*r,
        width*(.21+.11*(i%5))*(1-t*t))
    }
  }
  function trick(b:Burst,age:number,motion:boolean) {
    const delay=trickDelay[b.kind], impact=age-delay
    const radius=b.kind===0 ? foamRadius : b.kind===1 ? baleRadius : tedderRadius
    const color=b.kind===0 ? aqua : b.kind===1 ? honey : poppy
    if(impact>=0 && impact<.62) {
      const r=radius*(motion?.22+.78*ease(clamp(impact/.39)):1)
      const fade=(motion?.86:.46)*(1-clamp(impact/.62)**2)
      place(rings,b.tx,.055,b.tz,r,fade,r,0,motion?impact*1.7:0,0,color)
    }
    if(!motion) return
    if(impact>=0 && b.kind!==0) spray(b.tx,b.tz,impact,b.id,radius,false)
    const dx=b.tx-b.x, dz=b.tz-b.z, yaw=Math.atan2(dx,dz)
    if(b.kind===0) foam(b,age,delay,yaw)
    else if(b.kind===1 && impact<.12) {
      const t=clamp(age/delay), s=1-clamp(impact/.12)
      const start=Math.min(.8,2.85/Math.max(.1,Math.hypot(dx,dz))), f=start+(1-start)*t
      const bounce=Math.abs(Math.sin(t*Math.PI*2))*(2.2-1.4*t)
      place(bales,b.x+dx*f,.91+bounce,b.z+dz*f,s,s,s,t*tau*1.6,yaw)
      // A few escaping stalks trace both hops even at low frame rates.
      if(impact<0) for(let i=0;i<10*density;i++) {
        const u=t-i*.043/density
        if(u<0) break
        const p=start+(1-start)*u, drift=Math.sin(i*5)*1.1
        const y=.67+Math.abs(Math.sin(u*tau))*(2.2-1.4*u)
        place(flecks,b.x+dx*p+drift*Math.cos(yaw),y,b.z+dz*p-drift*Math.sin(yaw),
          .07*width,.07*width,.32,t*8+i,yaw,0,straw[i%4])
      }
    } else if(b.kind===2 && age<.56) {
      const s=(.78+.36*ease(clamp(age/.18)))*(1-clamp((age-.4)/.16)**2)
      place(tedders,b.x,.74,b.z,s,s,s,0,age*7,0)
    }
  }
  let now=game.time
  return (dt:number,motion:boolean)=>{
    // Smooth the 24 Hz guest clock between packets, but stop immediately
    // after a missed update instead of running ahead through a disconnect.
    now=Math.max(game.time,Math.min(game.time+.045,now+dt))
    for(const mesh of pools) mesh.count=0
    for(const b of game.bursts) trick(b,Math.max(0,now-b.at),motion)
    if(motion) for(const d of game.field) if(d.outUntil) {
      const age=Math.max(0,now+reentry-d.outUntil), t=age/.92
      if(t>=1) continue
      const x=d.x,z=d.z
      place(rings,x,.06,z,1+6*ease(t),.81*(1-t),1+6*ease(t),0,t,0,honey)
      spray(x,z,age,d.slot,6,true)
      for(let i=0;i<12;i++) {
        const a=i*2.4, r=(.75+i%4)*ease(t)
        const y=.55+t*(3+(i%5)*.78)
        const s=(.72+.24*(i%3))*popSize(t)
        place(clouds,x+Math.sin(a)*r,y,z+Math.cos(a)*r,s,s,s,0,a+t,0,popTint[i%4])
      }
    }
    for(const mesh of pools) {
      mesh.visible=mesh.count>0
      if(mesh.visible) {
        mesh.instanceMatrix.needsUpdate=true
        if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Kassaveisla juice: comic words and pops at the event, a camera kick and a
// short hit-stop. Render only: nothing here reads or changes the round.

/** Comic word per event, in the profile language. */
export function comicWord(event:ArenaSound) {
  switch (event) {
    case 'break': return tr('CRACK!','Brak!')
    case 'topple': return tr('BOOM!','Búmm!')
    case 'blast': return tr('KABOOM!','Kabúmm!')
    case 'solid': return tr('DONG!','Dong!')
    case 'tyre': return tr('BOING!','Boing!')
    case 'bump': return tr('BAM!','Bamm!')
  }
}
const wordInk = 0x0b1a2b
export const wordAccent:Readonly<Record<ArenaSound,number>> = {
  break:0x39e6ff, topple:0xff3d8b, blast:0xff5328, solid:0x8fb7ff, tyre:0xff4d5a, bump:0x6bf8ff,
}
const wordEvents = Object.keys(wordAccent) as ArenaSound[]
const wordLife = .9

/** What the town's juice draws, for the A5 lint: never the tape yellow. */
export function townJuiceColours():PropDeclaration[] {
  return [
    {id:'Comic words', class:'car', colours:[0xffffff, wordInk, ...Object.values(wordAccent)]},
    {id:'Pop puffs', class:'car', colours:[...popColours, wordInk]},
  ]
}

const wordFont = 'italic 800 118px "Barlow Condensed", "Arial Black", sans-serif'
function wordTexture(event:ArenaSound) {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 160
  const c = canvas.getContext('2d', { willReadFrequently:true })
  if (!c) return null
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const paint = () => {
    const text = comicWord(event), hex = (n:number) => '#'+n.toString(16).padStart(6,'0')
    c.clearRect(0, 0, 512, 160)
    c.save()
    c.translate(256, 86)
    c.rotate(-.06)
    c.font = wordFont
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.lineJoin = 'round'
    c.lineWidth = 22
    c.strokeStyle = hex(wordInk)
    c.strokeText(text, 8, 8, 480)
    c.fillStyle = hex(wordAccent[event])
    c.fillText(text, 8, 8, 480)
    c.strokeText(text, 0, 0, 480)
    c.fillStyle = '#ffffff'
    c.fillText(text, 0, 0, 480)
    c.restore()
    const image = c.getImageData(0, 0, 512, 160)
    clearTapeYellow(image.data)
    c.putImageData(image, 0, 0)
    map.needsUpdate = true
  }
  // Repaint once the display face has loaded, only if it had not yet: a
  // repaint re-uploads the texture after the warm draw.
  const loaded = document.fonts?.check(wordFont) ?? true
  paint()
  let live = true
  map.addEventListener('dispose', () => { live = false })
  if (!loaded) document.fonts.ready.then(() => { if (live) paint() }, () => {})
  return map
}

export type TownFx = {
  /** own: the player's own event, whose topple or blast word wins ties; y: the height it happened at, above the deck. */
  pop:(event:ArenaSound, x:number, z:number, strength?:number, own?:boolean, y?:number) => void
  /** The lens (local eye and flat forward), so new words never cover live ones. */
  view:(x:number, y:number, z:number, fx:number, fz:number) => void
  /** The player's car: while it flies, words rise above it on screen and pops near it stay low and small. */
  rider:(x:number, y:number, z:number, air:boolean) => void
  update:(dt:number, motion:boolean) => void
  /** Live words, for tests and captures. */
  live:() => readonly { event:ArenaSound, x:number, y:number, z:number, size:number }[]
  dispose:() => void
}

// Which word wins where two would overlap on screen.
const wordRank:Readonly<Record<ArenaSound,number>> = { blast:5, topple:4, bump:3, solid:2, tyre:2, break:1 }
const wordBase = 2.8, wordRise = 1.4, wordAspect = 160/512

type Lens = { x:number, y:number, z:number, fx:number, fz:number }
/**
 * Angular box of a word standing at height y, seen from the lens, over its
 * whole rise: across, up, half sizes. A word at or behind the lens (under
 * 1 m ahead) has no box.
 */
export function wordBox(lens:Lens, x:number, y:number, z:number, size:number) {
  const dx = x-lens.x, dz = z-lens.z
  const depth = dx*lens.fx + dz*lens.fz
  if (!(depth >= 1)) return undefined
  const across = (dx*-lens.fz + dz*lens.fx)/depth
  const up = (y + wordBase + wordRise/2 - lens.y)/depth
  return { across, up, depth, w:size*1.25/2/depth, h:(size*1.25*wordAspect + wordRise)/2/depth }
}
// The flying car a word must not cover: half its reach across, its roof
// height, and the clear gap kept above it on screen, in radians.
const riderReach = 1.7, riderRoof = 1.9, riderGap = .03
// A pop within this flat distance of the flying car stays low and small.
const lowReach = 12, lowSize = .5

// Words are sprites with the rival tags' material setup, so they need no
// program of their own; pops are toon-shaded puffs with an ink outline.
export function townFx(root:T.Group):TownFx {
  const words = new Map<ArenaSound,T.Texture|null>()
  for (const event of wordEvents) words.set(event, wordTexture(event))
  // Each sign owns its material, so it fades on its own clock, and starts on
  // its own word, so the warm draw uploads every word texture.
  const signs = Array.from({ length:6 }, (_, i) => {
    const sprite = new T.Sprite(new T.SpriteMaterial({
      map:words.get(wordEvents[i % wordEvents.length]), transparent:true, depthWrite:false, depthTest:false, toneMapped:false,
    }))
    sprite.name = 'Comic word'
    // Drawn over the flying planks, so the word always reads.
    sprite.renderOrder = 10
    sprite.visible = false
    root.add(sprite)
    return { sprite, event:'break' as ArenaSound, x:0, y:0, z:0, size:1, age:wordLife }
  })
  const lens = { x:0, y:5, z:10, fx:0, fz:-1 }
  const box = (x:number, y:number, z:number, size:number) => wordBox(lens, x, y, z, size)
  // Two words clash when their boxes overlap on screen. A word at or behind
  // the lens is on no screen spot, so it blocks no word in view; it clashes
  // only with a word on its own spot, which it would cover once the camera
  // turns to them.
  const clash = (x:number, y:number, z:number, size:number, s:{ x:number, y:number, z:number, size:number }) => {
    const a = box(x, y, z, size), b = box(s.x, s.y, s.z, s.size)
    if (a && b) return Math.abs(a.across-b.across) < a.w+b.w && Math.abs(a.up-b.up) < a.h+b.h
    return Math.hypot(x-s.x, z-s.z) < (size+s.size)*1.25/2
  }
  const puffs = 10, pops = 5
  const puffShape = new T.IcosahedronGeometry(1, 3)
  const batch = new T.InstancedMesh(puffShape, new T.MeshToonMaterial({ color:0xffffff }), puffs*pops)
  batch.name = 'Pop puffs'
  batch.frustumCulled = false
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
  batch.setColorAt(0, popTint[0])
  batch.instanceColor!.setUsage(T.DynamicDrawUsage)
  batch.count = 0
  // A comic ink line: the same puffs, a little larger, back faces only.
  const ink = new T.InstancedMesh(new T.IcosahedronGeometry(1.13, 2), new T.MeshBasicMaterial({ color:wordInk, side:T.BackSide }), puffs*pops)
  ink.name = 'Pop outline'
  ink.frustumCulled = false
  ink.instanceMatrix = batch.instanceMatrix
  ink.count = 0
  root.add(batch, ink)
  const bursts = Array.from({ length:pops }, () => ({ x:0, y:0, z:0, size:1, age:1, seed:0, low:false }))
  const rider = { x:0, y:0, z:0, air:false }
  const pose = new T.Object3D()
  let nextPop = 0, serial = 0
  const pop = (event:ArenaSound, x:number, z:number, strength = 1, own = false, y = 0) => {
    const big = event === 'topple' || event === 'blast'
    // The cartoon pop needs no word slot: every topple and blast bursts.
    if (big) {
      const b = bursts[nextPop]
      nextPop = (nextPop+1) % pops
      b.x = x; b.y = y; b.z = z; b.age = 0; b.seed = ++serial; b.low = false
      b.size = event === 'blast' ? 1.6 : .8 + .6*clamp(strength)
    }
    const size = (big ? 5.2 : 3.6) * (.8 + .2*clamp(strength))
    // A word never covers another: the higher-ranked one keeps the spot. The
    // player's own topple or blast also takes it from a word of equal rank.
    const rank = wordRank[event] + (own && big ? .5 : 0)
    let slot = -1
    for (let i = 0; i < signs.length; i++) {
      const s = signs[i]
      if (s.age >= wordLife || !clash(x, y, z, size, s)) continue
      if (wordRank[s.event] >= rank) return
    }
    for (let i = 0; i < signs.length; i++) {
      const s = signs[i]
      if (s.age < wordLife && clash(x, y, z, size, s)) { s.age = wordLife; s.sprite.visible = false; if (slot < 0) slot = i }
    }
    if (slot < 0) {
      // A free sign, else the oldest.
      slot = 0
      for (let i = 1; i < signs.length; i++) if (signs[i].age > signs[slot].age) slot = i
    }
    const sign = signs[slot]
    sign.event = event
    ;(sign.sprite.material as T.SpriteMaterial).map = words.get(event)!
    sign.x = x
    sign.y = y
    sign.z = z
    sign.size = size
    sign.age = 0
  }
  const view = (x:number, y:number, z:number, fx:number, fz:number) => {
    lens.x = x; lens.y = y; lens.z = z; lens.fx = fx; lens.fz = fz
  }
  const riding = (x:number, y:number, z:number, air:boolean) => {
    rider.x = x; rider.y = y; rider.z = z; rider.air = air
  }
  // Raise a word until its box clears the flying car's on screen. It never
  // drops back while it lives, so it does not bob with the car.
  const clearRider = (s:{ x:number, y:number, z:number, size:number }) => {
    const b = box(s.x, s.y, s.z, s.size)
    const dx = rider.x-lens.x, dz = rider.z-lens.z, depth = dx*lens.fx + dz*lens.fz
    if (!b || !(depth >= 1)) return
    const across = (dx*-lens.fz + dz*lens.fx)/depth
    const roof = (rider.y + riderRoof - lens.y)/depth, floor = (rider.y - lens.y)/depth
    if (Math.abs(b.across-across) >= b.w + riderReach/depth || b.up + b.h <= floor) return
    const short = roof + riderGap - (b.up - b.h)
    if (short > 0) s.y += short*b.depth
  }
  const update = (dt:number, motion:boolean) => {
    for (const s of signs) {
      s.age += dt
      const t = s.age / wordLife
      s.sprite.visible = t < 1
      if (t >= 1) continue
      if (rider.air) clearRider(s)
      // Motion off: the word stands still at full size and fades.
      const grow = motion ? (t < .14 ? 1.25*ease(t/.14) : 1.25-.25*ease(clamp((t-.14)/.2))) : 1
      s.sprite.position.set(s.x, s.y + wordBase + (motion ? wordRise*t : 0), s.z)
      s.sprite.scale.set(s.size*grow, s.size*grow*wordAspect, 1)
      ;(s.sprite.material as T.SpriteMaterial).opacity = 1 - clamp((t-.7)/.3)
    }
    batch.count = 0
    for (const b of bursts) {
      b.age += dt
      const t = b.age / .6
      if (t >= 1 || !motion) continue
      // Under the flying car the pop spreads on the ground it burst on,
      // half sunk and small, so it never hides the car.
      if (rider.air && Math.hypot(rider.x-b.x, rider.z-b.z) < lowReach) b.low = true
      for (let i = 0; i < puffs; i++) {
        const a = i*2.39996 + b.seed, r = (1 + i%3*.7)*b.size*ease(t)
        const s = (.55 + .2*(i%3))*b.size*popSize(t)*(b.low ? lowSize : 1)
        pose.position.set(b.x + Math.sin(a)*r, b.low ? b.y : b.y + .6 + (i%4)*.45*b.size + 1.6*t, b.z + Math.cos(a)*r)
        pose.scale.setScalar(s)
        pose.rotation.set(0, a, 0)
        pose.updateMatrix()
        batch.setMatrixAt(batch.count, pose.matrix)
        batch.setColorAt(batch.count, popTint[i%4])
        batch.count++
      }
    }
    ink.count = batch.count
    if (batch.count) {
      batch.instanceMatrix.needsUpdate = true
      batch.instanceColor!.needsUpdate = true
    }
  }
  const live = () => signs.filter(s => s.age < wordLife)
  const dispose = () => {
    for (const s of signs) s.sprite.removeFromParent()
    batch.removeFromParent()
    ink.removeFromParent()
    for (const map of words.values()) map?.dispose()
    for (const s of signs) s.sprite.material.dispose()
    for (const mesh of [batch, ink]) {
      mesh.geometry.dispose()
      ;(mesh.material as T.Material).dispose()
    }
    batch.dispose()
  }
  return { pop, view, rider:riding, update, live, dispose }
}

/** Longest render freeze a hit may cause, in seconds. */
export const hitStopLimit = .06
const hitStopRest = .8

/**
 * Camera kick and hit-stop for big moments. Render only: the round keeps
 * its own clock. With the Motion setting off it does nothing at all.
 */
export class ArenaJuice {
  private hold = 0
  private rest = 0
  private shake = 0
  private phase = 0
  /** stop: also freeze the frame (the player's own big moments only). */
  kick(strength:number, motion:boolean, stop = true) {
    if (!motion) return
    const s = clamp(Number.isFinite(strength) ? strength : 0)
    this.shake = Math.max(this.shake, .32*s)
    if (stop && s >= .5 && this.hold <= 0 && this.rest <= 0) {
      this.hold = Math.min(hitStopLimit, .03 + .03*s)
      this.rest = this.hold + hitStopRest
    }
  }
  /** Advances the kick; fills offset and says whether the frame holds. */
  update(dt:number, motion:boolean, offset:T.Vector3) {
    if (!motion || !(dt >= 0)) {
      this.hold = this.shake = this.rest = 0
      offset.set(0, 0, 0)
      return false
    }
    // Only whole frames inside the hold freeze, so the stop never runs long.
    const holding = this.hold >= dt && dt > 0
    this.hold = Math.max(0, this.hold - dt)
    this.rest = Math.max(0, this.rest - dt)
    this.phase += dt
    this.shake *= Math.exp(-9*dt)
    if (this.shake < .004) this.shake = 0
    const k = this.shake
    offset.set(Math.sin(this.phase*61)*k, Math.sin(this.phase*47+1)*k*.6, Math.sin(this.phase*53+2)*k)
    return holding
  }
}
