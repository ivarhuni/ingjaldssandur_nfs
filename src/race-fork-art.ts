import { fastNormals } from './fast-normals'
import * as T from 'three'
import { Craft, tau } from './race-festival-kit'
import { forkApproach, forkMedian } from './race-forks'
import { raceStunts, type ForkSection } from './race-stunts'
import { coursePieces } from './set-piece-director'
import { airstrip } from './airstrip'
import { gravelTexture } from './road-gravel'
import { onGravel, roadStations, runwayBlend } from './road-surface'
import { drain, type Steps } from './steps'
import { terrainFor } from './terrain-height'
import type { Track } from './types'

type XY = [number, number]
const ink=0x09172a, steel=0x52667a, silver=0xadc2cd, ice=0xe9fffc
const speed=0x0de3f8, prize=0xffac12
const sides=[-1,1] as const
const accent=(fast:boolean,competitive:boolean)=>fast?speed:competitive?prize:ice
const edge=(track:Track,d:number)=>T.MathUtils.lerp(track.width/2,airstrip.width/2,runwayBlend(track,d))

// Local X points to the driver's right, +Z towards the approaching cars.
// All the metalwork and the luminous faces share one shadow silhouette.
class Hardware extends Craft {
  readonly frame=new T.Matrix4()
  setFrame(track:Track,d:number) {
    const {position,right}=track.at(d)
    this.frame.makeRotationY(Math.atan2(-right.z,right.x)).setPosition(position)
    this.shine()
  }
  override add(hex:number,g:T.BufferGeometry) {
    return super.add(hex,g.applyMatrix4(this.frame))
  }
  face(hex:number,outline:XY[],z:number,lit=0) {
    this.shine(hex,lit)
    const g=new T.ShapeGeometry(new T.Shape(outline.map(([x,y])=>new T.Vector2(x,y)))).translate(0,0,z)
    const light=this.add(hex,g)
    const tint=g.getAttribute('color')
    // A cool sky on the upper enamel, with the lower lip in the shade
    // of the projecting rim. Keep each icon's white edge unbroken.
    const positions=g.getAttribute('position')
    const ys=outline.map(([,y])=>y),lo=Math.min(...ys),hi=Math.max(...ys)
    for(let i=0;i<tint.count;i++) {
      const t=((positions.getY(i)-this.frame.elements[13])/this.frame.elements[5]-lo)/(hi-lo)
      const k=.5+.61*t
      tint.setXYZ(i,tint.getX(i)*k,tint.getY(i)*k,tint.getZ(i)*k)
      const sky=.086*t*t
      light.setXYZ(i,light.getX(i)*k+sky*.36,light.getY(i)*k+sky*.71,light.getZ(i)*k+sky)
    }
    this.shine()
  }
}

function enamel() {
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  material.customProgramCacheKey=()=>'fork-reflectors'
  material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec4 silk; varying vec3 reflector;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n reflector=silk.rgb;')
    shader.fragmentShader='varying vec3 reflector;\n'+shader.fragmentShader
      .replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=reflector;')
  }
  return material
}

// A ten-tooth housing and a fixed white stamp echo the brass pickup.
function cog(p:Hardware,x:number,y:number) {
  const tooth:XY[]=[]
  for(let i=0;i<10;i++)for(const [phase,r] of [[0,1.18],[.14,1.5],[.58,1.5],[.72,1.18]]){
    const a=tau*(i+phase)/10
    tooth.push([x+r*Math.cos(a),y+r*Math.sin(a)])
  }
  p.face(prize,tooth,.395,.81)
  for(const [r,z,hex] of [[1.015,.411,ink],[.955,.427,0xffec98],[.876,.443,ink]]) {
    p.shine(hex,hex===ink?0:.83)
    p.add(hex,new T.CircleGeometry(r,32).translate(x,y,z))
  }
  const hook=new T.Shape()
  hook.moveTo(-.474,.22)
  hook.bezierCurveTo(-.422,.858,.47,.807,.475,.287)
  hook.bezierCurveTo(.48,-.055,.148,-.013,.148,-.255)
  hook.lineTo(-.151,-.255)
  hook.bezierCurveTo(-.158,.09,.15,.051,.15,.28)
  hook.bezierCurveTo(.15,.454,-.152,.469,-.16,.22)
  hook.closePath()
  p.shine(ice,.94)
  p.add(ice,new T.ShapeGeometry(hook,7).translate(x,y,.463))
  p.add(ice,new T.CircleGeometry(.181,8).translate(x,y-.534,.463))
  p.shine()
}

function wing(p:Hardware,track:Track,d:number,side:number,fast:boolean,competitive:boolean) {
  p.setFrame(track,d)
  const colour=accent(fast,competitive)
  const x=side*4.8,y=8.18
  const mast=side*(edge(track,d)+2.72)
  const foot=new T.Vector3(mast,0,0).applyMatrix4(p.frame)
  const base=Math.min(-.49,terrainFor(track).height(foot.x,foot.z)-foot.y-.33)
  // Open centre and independent cantilevers, with over six metres of
  // clearance under either sign for the high tractor chase camera.
  p.box(ink,[1.05,1.29-base,1.41],[mast,(base+1.29)/2,0])
  for(const dz of [-.43,.43]) {
    p.box(steel,[.48,8.21,.24],[mast,5.33,dz])
    const back=dz*.47-.71
    p.bar(silver,.11,[mast,5.16,dz],[mast-side*2.86,8.07,back],6)
    p.bar(ink,.16,[mast,9.39,dz],[x,8.97,back],6)
    p.bar(steel,.155,[mast,7.95,dz],[x,7.86,back],6)
  }
  for(let i=0;i<8;i++)p.bar(silver,.063,[mast,1.24+i*.99,i%2?.43:-.43],
    [mast,2.23+i*.99,i%2?-.43:.43],5)
  p.shine(colour,.64)
  p.box(colour,[.21,7.98,.045],[mast,5.34,.57])
  p.box(colour,[1.07,.25,1.43],[mast,.87,0])
  p.shine()
  const panel:XY[]=[[-3.84,-.69],[-3.24,1.03],[-1.75,1.14],[-1.22,1.79],
    [1.19,1.79],[1.82,1.12],[4.31,1.12],[3.72,-.97],[1.83,-.97],
    [1.14,-1.77],[-1.17,-1.77],[-1.8,-.91]]
  const border=(scale:number):XY[]=>panel.map(([u,v])=>[x+side*u*scale,y+v*scale])
  p.cut(ink,border(1),0,.49,.055)
  p.face(colour,border(.974),.321,.67)
  p.face(ink,border(.88),.342)
  for(const axis of sides)for(let i=0;i<3;i++) {
    const s=x+axis*(1.95+.476*i)
    p.face(i===0?ice:colour,[[s-.24*axis,y-.59],[s+.069*axis,y-.59],
      [s+.47*axis,y+.62],[s+.146*axis,y+.62]],.374,i===0?.83:.67)
  }
  glyph(p,x,y,fast,competitive)
}

function glyph(p:Hardware,x:number,y:number,fast:boolean,competitive:boolean) {
  if(fast) {
    for(const v of [-.59,.35]) {
      const chevron=(dy:number):XY[]=>[[-1.23,0],[0,.68],[1.23,0],[1.23,-dy],[0,.68-dy],[-1.23,-dy]]
        .map(([a,b])=>[x+a,y+v+b])
      p.face(speed,chevron(.577),.397,.9)
      p.face(ice,chevron(.217),.417,1)
    }
  } else if(competitive)cog(p,x,y)
  else {
    // Alternating timed laps have no item draw. Show the free line.
    p.face(ice,[[x-.304,y-1.09],[x+.304,y-1.09],[x+.304,y+.25],[x+1.01,y+.25],
      [x,y+1.32],[x-1.01,y+.25],[x-.304,y+.25]],.395,.85)
  }
}

// Carry the two choices through the dust before the lanes lock. Use one
// pair of enamel signs on the verge. Keep clear of landings, drop-offs
// and existing reflector posts. On a narrow shelf, prefer no sign at all.
function approach(p:Hardware,track:Track,fork:ForkSection,competitive:boolean) {
  // Every piece's end, whatever its kind.
  const ends=coursePieces(track).map(p=>p.start+p.span)
  const last=Math.max(...ends.map(end=>end<=fork.start?end:end-track.length))
  // Reflective pairs glint along the centre of each route even on wet
  // gravel. Leave the tyre paths open and follow the grade of the road.
  for(const offset of [32,24,16,8]) {
    const d=fork.start-offset
    if(d<last+3)continue
    p.setFrame(track,d)
    const slope=track.at(d).forward.y
    p.frame.multiply(new T.Matrix4().makeRotationX(Math.asin(slope)))
    for(const side of sides) {
      const colour=accent(side===fork.fastSide,competitive)
      p.shine(colour,.91)
      for(const dx of [-.27,.27])p.box(colour,[.38,.075,.26],[side*4.8+dx,.029,0])
    }
  }
  p.shine()
  const land=terrainFor(track)
  // Use the same station pitch as the barriers in road.ts. Halfway
  // between two posts leaves both sides of the road free for the pair.
  const pitch=track.length/Math.ceil(track.length/4),period=onGravel(track)?10:5
  const y=2.25,scale=.61
  let best=Infinity,station=0
  for(let i=Math.ceil((fork.start-30)/pitch);(i+.5)*pitch<=fork.start-11;i++) {
    const d=(i+.5)*pitch,diff=Math.abs(fork.start-20-d)
    if(diff>=best || i%period===0 || (i+1)%period===0)continue
    if(d<last+8)continue
    const {position,right}=track.at(d)
    if(sides.some(side=>{
      const foot=position.clone().addScaledVector(right,side*(edge(track,d)+2.72))
      return Math.abs(land.height(foot.x,foot.z)-foot.y)>.62
    }))continue
    best=diff
    station=d
  }
  if(!station)return
  for(const side of sides) {
    p.setFrame(track,station)
    const fast=side===fork.fastSide,colour=accent(fast,competitive)
    const x=side*(edge(track,station)+2.72)
    const foot=new T.Vector3(x,0,0).applyMatrix4(p.frame)
    const base=Math.min(-.36,land.height(foot.x,foot.z)-foot.y-.17)
    p.box(ink,[.16,y-base,.16],[x,(y+base)/2,0])
    p.box(silver,[.09,y-base,.025],[x,(y+base)/2,.083])
    // Turn the compact enamel head towards the approach. The same
    // stamp as the overhead sign keeps the timed free line legible.
    p.frame.multiply(new T.Matrix4().makeTranslation(x,y,0))
      .multiply(new T.Matrix4().makeRotationY(-side*.27))
      .scale(new T.Vector3(scale,scale,scale))
    const rim:XY[]=[[-1.83,-.9],[-.95,-1.81],[.95,-1.81],[1.83,-.9],
      [1.83,.9],[.95,1.81],[-.95,1.81],[-1.83,.9]]
    const inset=(k:number):XY[]=>rim.map(([u,v])=>[k*u,k*v])
    p.cut(ink,rim,0,.54)
    p.face(colour,inset(.93),.283,.76)
    p.face(ink,inset(.83),.31)
    glyph(p,0,0,fast,competitive)
  }
}

// Stone-filled shoes with pressed steel lips follow both curves and grades.
// Follow the collision footprint right through the tapered nose and tail.
function* island(p:Hardware,track:Track,fork:ForkSection,competitive:boolean):Steps<void> {
  const from=fork.start+forkApproach,to=fork.end-forkApproach
  const n=Math.ceil(to-from)
  const row=Array.from({length:n+1},(_,i)=>{
    const d=from+(to-from)*i/n
    const {position,right}=track.at(d)
    const width=forkMedian(fork,d)
    return {position,right,width,lift:Math.min(1,width*2.4)}
  })
  p.frame.identity()
  for(const side of sides) {
    const colour=accent(side===fork.fastSide,competitive)
    const edge:XY[]=[[0,.22],[.65,.202],[.65,.302],[.83,.302],[.97,.253],[1,.19],[1,.066],[.9,-.05]]
    const finish=[0x444447,ink,silver,colour,ink,colour,ink]
    yield
    for(let j=0;j<edge.length-1;j++){
      const pos:number[]=[],index:number[]=[]
      for(let i=0;i<=n;i++) {
        const {position:v,right:r,width,lift}=row[i]
        for(let k=j;k<=j+1;k++){
          const [x,y]=edge[k],offset=side*width*x
          pos.push(v.x+offset*r.x,v.y+lift*y,v.z+offset*r.z)
        }
        const h=i*2
        if(i>1)index.push(h-2,h-1,h)
        if(i>0 && i<n)index.push(h,h-1,h+1)
      }
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
      g.setAttribute('uv',new T.BufferAttribute(new Float32Array(pos.length/3*2),2))
      g.setIndex(index)
      if(side<0)g.index!.array.reverse()
      fastNormals(g)
      const hex=finish[j]
      p.shine(hex,hex===colour?.54:0)
      p.add(hex,g)
    }
  }
  // Broken basalt in the middle of the tray and alternate reflector
  // brackets give the island scale and make its taper visible at night.
  let chips=0
  for(let d=from+8;d<to-8;d+=.56) {
    if(chips++%40===0)yield
    p.setFrame(track,d)
    const tilt=Math.sin(d*6.41),size=Math.sin(5.27*d)
    const chip=new T.IcosahedronGeometry(1,0).scale(.217+.046*size,.118+.034*size,.39+.075*tilt)
      .rotateY(.54*tilt).translate(.25*tilt,.204,0)
    p.add(size>.38?0x796f60:tilt>0?0x58595b:0x434447,chip)
  }
  for(let d=from+10;d<to-8;d+=11.4) {
    yield
    p.setFrame(track,d)
    const nose=d===from+10
    const w=nose?.63:.36,h=nose?1.16:.807
    p.cut(ink,[[-w,.19],[-w,h-.14],[.14-w,h],[w-.14,h],[w,h-.14],[w,.19]],0,.26,.022)
    for(const side of sides) {
      const hex=accent(side===fork.fastSide,competitive)
      const chevron:XY[]=[[.08,.211],[.43,.211],[.878,.529],[.43,.843],[.08,.843],[.51,.529]]
      p.face(hex,chevron.map(([x,y])=>[side*x*w,.19+y*(h-.19)]),.17,.93)
    }
    p.shine(ice,.66)
    p.box(ice,[2*w-.28,.056,.25],[0,h+.022,0])
  }
}

// Multiply the existing surface instead of covering the aggregate, tyre
// tracks, slush, rain or headlight reflections with a flat strip of colour.
function routes(track:Track,fork:ForkSection,aggregate:T.Texture,competitive:boolean) {
  const stride=track.length/roadStations(track).segments
  // The shortest gap after a landing is 36 m. Start the wash on flat
  // road and give it full colour by the gantry, before the choice locks.
  const lead=35
  const pos:number[]=[],lane:number[]=[],index:number[]=[]
  for(const side of sides) {
    const start=Math.floor((fork.start-lead)/stride),end=Math.ceil(fork.end/stride)
    for(let row=start;row<=end;row++){
      const d=row*stride,{position:v,right:r}=track.at(d)
      const width=forkMedian(fork,d),half=edge(track,d)
      const h=pos.length/3
      // Match the two diagonals of roadSurface, even on the inside bend.
      for(const x of side<0?[-half,-half/2,0]:[0,half/2,half]){
        pos.push(v.x+x*r.x,v.y+.013,v.z+x*r.z)
        lane.push(x*fork.fastSide,d-fork.start,width,half)
      }
      if(row!==start)for(let i=h;i<h+2;i++) index.push(i-3,i-2,i,i,i-2,i+1)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geometry.setAttribute('lane',new T.Float32BufferAttribute(lane,4))
  geometry.setIndex(index)
  const surface=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.MultiplyBlending,premultipliedAlpha:true,
    polygonOffset:true,polygonOffsetFactor:-.4,polygonOffsetUnits:-1,
    uniforms:{
      prize:{value:competitive?new T.Vector3(1,.70,.40):new T.Vector3(.94,.96,1)},
      lead:{value:lead},aggregate:{value:aggregate},
      span:{value:fork.end-fork.start},gravel:{value:+onGravel(track)},
    },
    vertexShader:/* glsl */`
      attribute vec4 lane;
      varying vec4 path;
      void main(){
        path=lane;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:/* glsl */`
      uniform sampler2D aggregate;
      uniform float span,gravel,lead;
      uniform vec3 prize;
      varying vec4 path;
      void main(){
        vec4 chips=texture2D(aggregate,path.xy*.13);
        float x=abs(path.x);
        float grit=gravel*(chips.b-.477);
        float rim=x-path.z;
        float opening=path.y+lead-1.4*abs(x-4.8)+min(0.,3.2*grit);
        float approach=smoothstep(0.,22.,opening)*smoothstep(0.,31.,span-path.y+2.1*grit);
        float apron=smoothstep(0.,.82,path.w-x+.52*grit)*smoothstep(0.,1.,x+.55*grit+path.z);
        float rut=abs(abs(x-4.85)-.87+.19*grit);
        float furrow=1.-smoothstep(.057,.37,rut);
        vec3 mineral=mix(prize,vec3(.405,.85,1.),step(0.,path.x));
        float ribbon=1.-smoothstep(1.72,4.13,abs(x-4.8)+.86*grit);
        float floorTint=smoothstep(-3.,4.,path.y);
        float wash=clamp((.19+.47*grit)*mix(ribbon,1.,floorTint)+.75*ribbon-.36*furrow,0.,1.);
        vec3 stone=mix(vec3(1.),mineral,wash);
        float contact=1.-smoothstep(.0,.51,rim+.16*grit);
        stone*=1.-.49*contact*smoothstep(0.,.46,path.z);
        gl_FragColor=vec4(mix(vec3(1.),stone,approach*apron),1.);
        #include <colorspace_fragment>
      }`
  })
  const mesh=new T.Mesh(geometry,surface)
  mesh.name='Fork · two wheel paths'
  mesh.renderOrder=-2
  return mesh
}

export function makeForkArt(track:Track,competitive=true):T.Group {
  return drain(forkSteps(track,competitive))
}

export function* forkSteps(track:Track,competitive:boolean):Steps<T.Group> {
  const group=new T.Group()
  group.name='Race forks'
  const {forks}=raceStunts(track)
  if(!forks.length)return group
  const paint=enamel(),aggregate=gravelTexture()
  for(const fork of forks) {
    const p=new Hardware()
    for(const side of sides) {
      yield
      wing(p,track,fork.start+3,side,side===fork.fastSide,competitive)
    }
    yield
    approach(p,track,fork,competitive)
    yield* island(p,track,fork,competitive)
    yield
    p.finish(group,'Fork · signs and island',paint)
    group.add(routes(track,fork,aggregate,competitive))
  }
  return group
}
