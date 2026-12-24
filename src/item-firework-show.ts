import * as T from 'three'
import { grains, onCar } from './flames'
import { build, type ItemModel } from './item-models'
import { amp, heatColors } from './item-core'
import { fireworkAge, fireworkApex, fireworkFlight, fireworkHeight, fireworkWindow } from './item-firework'
import type { FrameView, ItemShow, ShowLayer } from './item-show'
import { threadEnd, type ThreadEnd } from './smoke-thread'
import { Sparks } from './sparks'

// How the Áramótaraketta looks: a candy-striped rocket in a cup on the
// roof while held. Fired, it lifts off the roof slowly enough to follow,
// tips its nose toward the leader and trails gold sparks and smoke up and
// away; over the last 1.5 s a gold ring on the road tightens round the
// leader. The burst is the kit's road boom (the one L boom through the bus)
// under three staggered firework shells, gold, green and aurora, high and
// wide over the road ahead. A rocket stopped by a Hvellur pops high and
// harmless.

const gold = 0xffca44
const flameColor = 0xffd06a
// The rocket is drawn larger than the roof mount so a child sees it in the sky.
export const skyScale = 3
const climb = fireworkFlight-fireworkWindow

// The three shells, in road metres from the burst point (ahead along the
// road, to the right, up). The gold one is lower and further ahead so the
// struck leader's own chase lens holds all of it; green and aurora burst
// higher over the target for everyone behind [design].
export const shells = [
  {name:'gold', delay:0, ahead:66, side:0, up:20, radius:12, colors:[0xffd21f, 0xff9d0a, 0xfff1a8]},
  {name:'green', delay:.15, ahead:14, side:-11, up:30, radius:16, colors:[0x27ff4e, 0x9cff1f, 0xc9ffc4]},
  {name:'aurora', delay:.3, ahead:26, side:11, up:38, radius:18, colors:[0x21f0d0, 0x8a55ff, 0xff4fc6]},
] as const
// Seconds from a shell's burst until its last star is out.
export const shellLife = 1.7
const starsPerShell = 64
// Each star draws its head and this many fading points behind it.
const tail = 3
const tailGap = .045
const starSize = 1.15
// Out fast, then hanging; a slow sag.
export const shellSpread = (t:number) => 1-Math.exp(-t/.22)
const sag = 3.2
// The lift-off trail: one spark and one smoke puff per sample.
const trailCap = 72, trailEvery = 1/45, sparkLife = .55, smokeLife = 1.5
const capacity = shells.length*starsPerShell*(tail+1)+trailCap*2+8
const smokeColor = 0xf1ede4, sparkColors = [0xffd24a, 0xff8a1f]

// On High a shell is a few hundred burning stars, each with a flight of its
// own: a bright outer ball, a slower heart in the second colour and a glitter
// that hangs behind (sparks.ts). They stand for the sprites of the other tiers.
const heads = 120, hearts = 70, glitter = 90
// So high over the road that no star bounces off the sky.
const aloft = 90

interface Burst {id:number; start:number; x:number; y:number; z:number; f:T.Vector3; r:T.Vector3; n:T.Vector3}
// One rocket drawn this frame, for the owner's car hook to place.
interface Flight {owner:number; age:number; speed:number; wide:number; origin:T.Vector3; normal:T.Vector3; forward:T.Vector3}
interface Sky {
  rockets:ItemModel[]; flames:T.Mesh[]; rings:T.Mesh[]; flights:Flight[]; used:number; marked:number; heat:number
  // Where each rocket's smoke has got to, and how old that rocket was then.
  ends:{end:ThreadEnd, age:number}[]
  points:T.Points; position:T.BufferAttribute; tint:T.BufferAttribute; look:T.BufferAttribute; size:T.BufferAttribute; count:number
  layer:ShowLayer; stars?:Sparks
  bursts:Burst[]; seen:number[]; trail:Float32Array; trailHead:number; trailLast:number; clock:number
}
const pitch=new T.Quaternion(), axis=new T.Vector3(1,0,0), nose=new T.Vector3(0,0,-1)
const scratch=new T.Vector3(), heading=new T.Vector3(), lift=new T.Vector3(), viewport=new T.Vector4(), color=new T.Color()
// Up to two rockets in view (one flying, one waiting) and two rings.
const slots=2

// Every point is a round sprite sized in metres: stars with a white-hot
// core, smoke soft all through. Built in attach, so the warm-up links it.
function sparkleMaterial() {
  const material=new T.ShaderMaterial({
    name:'New Year sparkles',
    uniforms:{halfHeight:{value:360}, least:{value:3}},
    vertexShader:`
      attribute vec3 tint;
      attribute vec2 look;
      attribute float size;
      uniform float halfHeight;
      uniform float least;
      varying vec3 vTint;
      varying vec2 vLook;
      void main(){
        vec4 eye=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(size*projectionMatrix[1][1]*halfHeight/max(.1,-eye.z),least,180.);
        vTint=tint;
        vLook=look;
      }`,
    fragmentShader:`
      varying vec3 vTint;
      varying vec2 vLook;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float d=dot(p,p);
        if(d>1.)discard;
        float star=vLook.y;
        float edge=mix((1.-d)*(1.-d),smoothstep(1.,.2,d),star);
        float core=star*smoothstep(.4,0.,d);
        gl_FragColor=vec4(mix(vTint,vec3(1.),core*.7),edge*vLook.x);
        #include <colorspace_fragment>
      }`,
    transparent:true, depthWrite:false, toneMapped:false, fog:false,
  })
  return material
}

function sky(layer:ShowLayer) {
  return layer.memory<Sky>('firework',()=>{
    const flameGeometry=new T.ConeGeometry(.3,1.8,10,1,true).rotateX(Math.PI/2).translate(0,0,.9)
    const flameMaterial=new T.MeshBasicMaterial({color:flameColor,transparent:true,opacity:.9,blending:T.AdditiveBlending,
      depthWrite:false,side:T.DoubleSide,toneMapped:false})
    const ringGeometry=new T.RingGeometry(.82,1,48).rotateX(-Math.PI/2)
    const ringMaterial=new T.MeshBasicMaterial({color:gold,transparent:true,opacity:.8,blending:T.AdditiveBlending,
      depthWrite:false,side:T.DoubleSide,toneMapped:false})
    const rockets:ItemModel[]=[], flames:T.Mesh[]=[], rings:T.Mesh[]=[], flights:Flight[]=[]
    for(let i=0;i<slots;i++){
      const rocket=build('fireworkRocket')
      rocket.root.name='New Year rocket in flight'
      rocket.root.visible=false
      const flame=new T.Mesh(flameGeometry,flameMaterial)
      flame.name='New Year rocket flame'
      flame.visible=!layer.flames
      ;(rocket.anchors.exhaust ?? rocket.root).add(flame)
      const ring=new T.Mesh(ringGeometry,ringMaterial)
      ring.name='New Year rocket target'
      ring.visible=false
      ring.renderOrder=3
      layer.root.add(rocket.root,ring)
      rockets.push(rocket)
      flames.push(flame)
      rings.push(ring)
      flights.push({owner:-1,age:0,speed:0,wide:1,origin:new T.Vector3(),normal:new T.Vector3(),forward:new T.Vector3()})
    }
    const geometry=new T.BufferGeometry()
    const attribute=(name:string,width:number)=>{
      const a=new T.BufferAttribute(new Float32Array(capacity*width),width)
      a.setUsage(T.DynamicDrawUsage)
      geometry.setAttribute(name,a)
      return a
    }
    const position=attribute('position',3), tint=attribute('tint',3), look=attribute('look',2), size=attribute('size',1)
    geometry.setDrawRange(0,0)
    const points=new T.Points(geometry,sparkleMaterial())
    points.name='New Year sparkles'
    points.frustumCulled=false
    points.visible=false
    points.renderOrder=5
    points.onBeforeRender=(renderer)=>{
      const u=(points.material as T.ShaderMaterial).uniforms
      renderer.getCurrentViewport(viewport)
      u.halfHeight.value=Math.max(1,viewport.w/2)
      u.least.value=2.5*renderer.getPixelRatio()
    }
    layer.root.add(points)
    const stars=layer.flames && layer.sparks ? new Sparks(1792,'New Year stars','firework stars',layer.sparks.seconds) : undefined
    if(stars){
      // By day they burn against the sky itself.
      stars.mesh.material.uniforms.power.value=26
      layer.root.add(stars.mesh)
    }
    return {layer,stars,rockets,flames,rings,flights,ends:Array.from({length:slots},()=>({end:threadEnd(),age:Infinity})),used:0,marked:0,heat:0,points,position,tint,look,size,count:0,
      bursts:[],seen:[],trail:new Float32Array(trailCap*4).fill(-Infinity),trailHead:0,trailLast:-Infinity,clock:0}
  })
}

function add(s:Sky, x:number, y:number, z:number, hex:number, alpha:number, glow:number, metres:number) {
  if(s.count>=capacity || alpha<=.01)return
  const i=s.count++
  color.setHex(hex)
  s.position.setXYZ(i,x,y,z)
  s.tint.setXYZ(i,color.r,color.g,color.b)
  s.look.setXY(i,Math.min(1,alpha),glow)
  s.size.setX(i,metres)
}
function flush(s:Sky, show:boolean) {
  s.points.visible=show && s.count>0
  s.points.geometry.setDrawRange(0,s.count)
  for(const a of [s.position,s.tint,s.look,s.size])a.needsUpdate=true
}

// A fixed spread of directions over the sphere, one per star.
const directions=Array.from({length:starsPerShell},(_,i)=>{
  const y=1-2*(i+.5)/starsPerShell, r=Math.sqrt(1-y*y), a=i*2.39996323
  return new T.Vector3(Math.cos(a)*r,y,Math.sin(a)*r)
})
const jitter=(i:number,k:number)=>{const v=Math.sin(i*12.9898+k*78.233)*43758.5453;return v-Math.floor(v)}

// The stars of one shell leave together and fly on by themselves.
function throwShell(stars:Sparks, start:number, burst:Burst, shell:typeof shells[number]) {
  const {x,y,z}=middle(burst,shell), R=shell.radius
  // The air stops them after four fifths of a second, just short of R.
  const throwOne=(i:number, n:number, speed:number, hex:number, life:number, size:number, white:number)=>{
    const h=1-2*(i+.5)/n, r=Math.sqrt(1-h*h), a=i*2.39996323+shell.delay*40, own=speed*(.92+.12*jitter(i,shell.delay+n))
    color.setHex(hex)
    stars.add(x,y,z,start+.02*jitter(i,3),Math.cos(a)*r*own,h*own,Math.sin(a)*r*own,life*(.8+.35*jitter(i,7)),size,2.6,aloft,6.283*jitter(i,5),
      color.r,color.g,color.b,white)
  }
  // The longest of them is out with its shell.
  const [first,second,third]=shell.colors, fast=R*1.42, burn=shellLife/1.15
  for(let i=0;i<heads;i++)throwOne(i,heads,fast,i%5 ? first : third,burn,.46,.25)
  for(let i=0;i<hearts;i++)throwOne(i,hearts,fast*.52,second,burn*.9,.34,.2)
  for(let i=0;i<glitter;i++)throwOne(i,glitter,fast*(.3+.75*jitter(i,11)),0xffd98a,burn,.14,.7)
}
const heart=new T.Vector3()
const middle=({x,y,z,f,r,n}:Burst, {ahead,side,up}:typeof shells[number])=>heart.set(x,y,z).addScaledVector(f,ahead).addScaledVector(r,side).addScaledVector(n,up)

// The powder burns out in a ball and leaves its smoke hanging.
function drawPowder({smoke}:ShowLayer, burst:Burst, now:number) {
  for(const [k,shell] of shells.entries()){
    const t=now-burst.start-shell.delay, R=shell.radius
    if(!smoke || t<0 || t>=shellLife)continue
    const {x,y,z}=middle(burst,shell)
    if(t<.8)smoke.fire(x,y,z,R*(.20+.26*Math.sqrt(t)),.02+.98*t/.8,k*2.1,0xd9dde6,2.8,shell.colors[0],.9)
    // Dyed powder, thrown out with the stars and left behind by them.
    const u=t/shellLife
    for(let i=0;i<16;i++){
      const h=1-2*(i+.5)/16, flat=Math.sqrt(1-h*h), a=i*2.39996+k, out=R*(.10+.62*(1-Math.exp(-3.4*t)))*(.72+.4*jitter(i,k))
      smoke.puff(x+Math.cos(a)*flat*out+1.4*t,y+h*out-.6*t*t,z+Math.sin(a)*flat*out,R*(.13+.25*Math.sqrt(u)),i*5+k*3,a+.2*t,
        .86*T.MathUtils.smoothstep(t,.02,.22)*(1-u)**1.5,color.setHex(shell.colors[i%3]).lerp(tone.setHex(0xf2f3f7),.18+.6*u).getHex())
    }
  }
}
const tone=new T.Color()

function drawShells(s:Sky, burst:Burst, now:number) {
  if(s.stars)return drawPowder(s.layer,burst,now)
  for(const shell of shells){
    const t0=now-burst.start-shell.delay
    if(t0<0 || t0>=shellLife)continue
    const cx=burst.x+burst.f.x*shell.ahead+burst.r.x*shell.side+burst.n.x*shell.up
    const cy=burst.y+burst.f.y*shell.ahead+burst.r.y*shell.side+burst.n.y*shell.up
    const cz=burst.z+burst.f.z*shell.ahead+burst.r.z*shell.side+burst.n.z*shell.up
    const metres=starSize*Math.sqrt(shell.radius/15)
    for(let i=0;i<starsPerShell;i++){
      const d=directions[i], reach=shell.radius*(.86+.14*jitter(i,shell.delay))
      const hex=shell.colors[i%shell.colors.length]
      for(let k=0;k<=tail;k++){
        const t=t0-k*tailGap
        if(t<0)break
        const fade=t<1 ? 1 : Math.max(0,1-(t-1)/(shellLife-1))
        const twinkle=t<1 ? 1 : .6+.4*Math.sin(37*t+i*2.3)
        const out=reach*shellSpread(t)
        add(s,cx+d.x*out,cy+d.y*out-.5*sag*t*t,cz+d.z*out,hex,fade*twinkle*(1-k/(tail+1)),k ? .4 : 1,metres*(1-.18*k))
      }
    }
  }
}

function drawTrail(s:Sky, now:number) {
  const {smoke:haze}=s.layer
  if(s.layer.threads)return
  if(haze && s.stars){
    // Fire in the rocket's own colour, then white smoke that hangs over the road.
    for(let j=0;j<trailCap;j++){
      const age=now-s.trail[j*4+3], u=age/smokeLife
      if(!(age>=0) || u>=1)continue
      const a=jitter(j,1), b=jitter(j,2)
      haze.fire(s.trail[j*4]+(a-.5)*1.6*u,s.trail[j*4+1]+.8*age,s.trail[j*4+2]+(b-.5)*1.6*u,.42+(1.2+.7*b)*Math.sqrt(u),.26+.74*u**.6,6.283*a+u,
        smokeColor,1.2,s.heat ? heatColors[s.heat] : gold,.85)
    }
    return
  }
  // Smoke first so the sparks sit on top of it.
  for(let pass=0;pass<2;pass++){
    for(let j=0;j<trailCap;j++){
      const born=s.trail[j*4+3], age=now-born
      if(!(age>=0))continue
      const x=s.trail[j*4], y=s.trail[j*4+1], z=s.trail[j*4+2]
      if(pass===0 && age<smokeLife){
        const u=age/smokeLife
        add(s,x,y+.7*age,z,smokeColor,.6*(1-u)*(1-u),0,1+2.6*u)
      } else if(pass===1 && age<sparkLife){
        const u=age/sparkLife
        // A hot rocket trails its flames' colour, and more of it.
        add(s,x,y-1.6*age*age,z,s.heat ? heatColors[s.heat] : sparkColors[j%2],1-u,1,(.2+.45*(1-u))*(s.heat ? 1.6 : 1))
      }
    }
  }
}

// Where the rocket's tail was last frame becomes a trail sample.
function sample(s:Sky, now:number) {
  if(now-s.trailLast<trailEvery-1e-6)return
  let sampled=false
  for(let i=0;i<slots;i++){
    const rocket=s.rockets[i].root
    if(!rocket.visible || s.flights[i].age<=0)continue
    scratch.set(0,0,.55).applyQuaternion(rocket.quaternion).multiplyScalar(rocket.scale.x).add(rocket.position)
    const j=s.trailHead
    s.trail[j*4]=scratch.x;s.trail[j*4+1]=scratch.y;s.trail[j*4+2]=scratch.z;s.trail[j*4+3]=now
    if(s.layer.threads){
      const {age}=s.flights[i]
      if(!(age>=s.ends[i].age))s.ends[i].end.at=-Infinity
      s.ends[i].age=age
      s.layer.threads.to(s.ends[i].end,scratch.x,scratch.y,scratch.z,{width:.16,grow:.8,life:2.4,color:smokeColor,heat:1,lot:i*.31},.6)
    }
    if(s.stars && s.layer.sparks){
      heading.set(0,0,1).applyQuaternion(rocket.quaternion)
      grains(s.layer.sparks,trailEvery,420,scratch,heading,6,20,5,.8,s.heat ? heatColors[s.heat] : gold,Math.max(.5,fireworkHeight(s.flights[i].age)),1.7)
    }
    s.trailHead=(j+1)%trailCap
    sampled=true
  }
  if(sampled)s.trailLast=now
}

// The gold ring and the rocket at a shot's road point; the owner's car
// hook moves a climbing rocket onto its lift-off path.
function placeRocket(s:Sky, i:number, height:number, age:number, speed:number, basis:T.Quaternion) {
  const rocket=s.rockets[i]
  rocket.root.position.copy(s.flights[i].origin).addScaledVector(s.flights[i].normal,height)
  // Nose along the flight: up the climb, down the dive.
  const rise=(fireworkHeight(Math.min(fireworkFlight,age+.05))-fireworkHeight(age))/.05
  const angle=age>0 ? Math.atan2(rise,Math.max(6,Math.abs(speed))) : Math.PI/2
  rocket.root.quaternion.copy(basis).multiply(pitch.setFromAxisAngle(axis,angle))
  rocket.root.scale.setScalar((age>0 ? 1+(skyScale-1)*T.MathUtils.smoothstep(age,0,.6) : 1)*s.flights[i].wide)
}

// The two paper stars at the fuse of a mounted rocket.
const lit=new WeakMap<ItemModel,T.Object3D[]>()
function fuses(model:ItemModel) {
  let found=lit.get(model)
  if(!found){
    lit.set(model,found=[])
    model.root.traverse(node=>{if(node.name==='Sparkler')found!.push(node)})
  }
  return found
}

// Its flame on High: small while it waits, as long as the rocket once it flies.
function burn(s:Sky, i:number) {
  const {flames}=s.layer, {root}=s.rockets[i], flight=s.flights[i], size=root.scale.x
  if(!flames)return
  scratch.set(0,0,.5).applyQuaternion(root.quaternion).multiplyScalar(size).add(root.position)
  heading.set(0,0,1).applyQuaternion(root.quaternion)
  flames.burn(scratch,heading,(flight.age>0 ? 1.9 : .45)*size,.13*size,s.heat && flight.age>0 ? heatColors[s.heat] : flameColor,flight.age>0 ? 1 : .6,{lot:flight.owner*5.3})
}

export function targetRing(age:number) {
  if(age<climb) return 0
  const u=Math.min(1,(age-climb)/fireworkWindow)
  return 7-4.5*u*u
}

// The lift-off path: from over the owner's car to the shot's road point by
// the window, eased so the shooter's chase lens keeps it for the first
// half second or more [design].
export const liftOff = (age:number) => Math.pow(T.MathUtils.clamp(age/climb,0,1),1.5)

export const fireworkShow:ItemShow = {
  kind:'firework',
  icon:`<g stroke-linejoin="round" stroke-linecap="round">
    <path d="M76 2 80 16 94 12 85 23 96 33 81 31 76 45 71 31 56 33 67 23 58 12 72 16Z" fill="#ffcb24" stroke="#fff8c6" stroke-width="3"/>
    <circle cx="76" cy="23" r="5" fill="#fffbe5"/>
    <circle cx="52" cy="9" r="4.5" fill="#ff5fd0" stroke="#fff" stroke-width="2"/>
    <circle cx="94" cy="50" r="4.5" fill="#c4ff6a" stroke="#fff" stroke-width="2"/>
    <circle cx="96" cy="4" r="3" fill="#5de8ee"/>
    <g transform="rotate(45 38 64)">
      <path d="M38 80V100" stroke="#9b573c" stroke-width="6"/>
      <path d="M31 81Q38 98 45 81Z" fill="#fff38e" stroke="#ff8a22" stroke-width="3"/>
      <path d="M27 42H49V80H27Z" fill="#ff3726" stroke="#fff0ce" stroke-width="4"/>
      <path d="M27 52 49 44V54L27 62ZM27 70 49 62V72L27 80Z" fill="#fffbe5"/>
      <path d="M27 61 49 53V58L27 66Z" fill="#1262d5"/>
      <path d="M24 42 38 16 52 42Z" fill="#ffb21a" stroke="#fff59f" stroke-width="4"/>
      <path d="M38 20 30 40H38Z" fill="#fff59f"/>
    </g>
  </g>`,
  color:gold,
  mount:'firework',
  launch:true,
  attach(layer) {sky(layer)},
  car(state, view) {
    // One rocket held: it stands in the cup until it is fired. On High its fuse
    // throws real sparks where the other tiers turn two paper stars.
    if(state.held==='firework' && view.model){
      view.model.animate(view.time,0,1)
      const {sparks}=view.layer, {model}=view
      if(sparks && view.layer.flames)for(const star of fuses(model)){
        star.visible=false
        if(view.dt && !view.prime && !view.hidden && !view.seat)grains(sparks,view.dt,150,onCar(star,model.root,view.root,scratch),
          heading.set(0,0,-1).applyQuaternion(view.root.quaternion),(view.speed ?? 0)*.82,(view.speed ?? 0)*1.02,2.6,.34,gold,1.8,1.25)
      }
    }
    const s=sky(view.layer)
    for(let i=0;i<s.used;i++){
      const flight=s.flights[i]
      if(flight.owner!==view.index || flight.age<=0 || flight.age>=climb)continue
      const e=liftOff(flight.age)
      const rocket=s.rockets[i].root
      const height=fireworkHeight(flight.age)
      // Over the owner's car at first, the road point by the window.
      rocket.position.copy(view.root.position).lerp(flight.origin,e).addScaledVector(flight.normal,height)
      // Upright on the roof, the nose tipping toward the leader.
      const de=(liftOff(flight.age+.05)-e)/.05, rise=(fireworkHeight(flight.age+.05)-height)/.05
      heading.copy(flight.origin).sub(view.root.position).multiplyScalar(de)
        .addScaledVector(flight.forward,flight.speed*e+30*(1-e)).addScaledVector(flight.normal,rise)
      if(heading.lengthSq()<1e-6)heading.copy(flight.normal)
      heading.normalize()
      lift.copy(flight.normal).lerp(heading,T.MathUtils.smoothstep(flight.age,0,.5)).normalize()
      rocket.quaternion.setFromUnitVectors(nose,lift)
      burn(s,i)
    }
  },
  frame(view:FrameView) {
    const s=sky(view.layer)
    // The kit's clock runs with Motion off too; a Retry winds it back.
    const now=view.layer.blasts.time
    if(now<s.clock-.25){
      // Event ids start again from one in a new race.
      s.bursts.length=s.seen.length=0
      s.stars?.reset()
      s.trail.fill(-Infinity)
      s.trailLast=-Infinity
    }
    s.clock=now
    if(!view.prime)sample(s,now)
    for(let i=0;i<slots;i++){s.rockets[i].root.visible=false;s.rings[i].visible=false;s.flights[i].owner=-1;s.flights[i].age=0}
    s.used=s.marked=0
    s.count=0
    for(let b=s.bursts.length-1;b>=0;b--)if(now-s.bursts[b].start>shells[shells.length-1].delay+shellLife)s.bursts.splice(b,1)
    drawTrail(s,now)
    for(const burst of s.bursts)drawShells(s,burst,now)
    // Hidden when empty and on the warm-up frame, like the other item
    // batches: the stage's scene compile links the hidden program too.
    flush(s,!view.prime)
    s.stars?.flush(view.prime)
  },
  projectile(shot, view) {
    const s=sky(view.layer)
    if(s.used>=slots)return
    const age=fireworkAge(shot)
    const i=s.used++
    const rocket=s.rockets[i], flame=s.flames[i], flight=s.flights[i]
    flight.owner=shot.owner
    flight.age=age
    flight.speed=Math.abs(shot.speed)
    flight.wide=amp(shot.heat)
    if(age>0)s.heat=shot.heat ?? 0
    flight.origin.copy(view.origin)
    flight.normal.copy(view.normal)
    flight.forward.set(0,0,-1).applyQuaternion(view.basis)
    // Waiting on its car, fuse lit: small, upright, over the roof.
    placeRocket(s,i,fireworkHeight(age),age,shot.speed,view.basis)
    rocket.root.visible=true
    if(!(age>0 && age<climb))burn(s,i)
    const flicker=view.motion ? .8+.2*Math.sin(view.time*53+shot.owner) : 1
    flame.scale.set(1,1,age>0 ? flicker*(age<climb ? 1.8 : 1.4) : .4)
    // The tightening ring round the target over the last 1.5 s.
    const radius=targetRing(age)
    if(radius>0 && s.marked<slots){
      const ring=s.rings[s.marked++]
      ring.position.copy(view.origin).addScaledVector(view.normal,.06)
      ring.quaternion.copy(view.basis)
      ring.scale.setScalar(radius*flight.wide)
      ring.visible=true
      const material=ring.material as T.MeshBasicMaterial
      material.opacity=view.motion ? .55+.35*Math.abs(Math.sin(view.time*9)) : .8
    }
  },
  // The road boom is the kit's L blast (returning false keeps it); the
  // three shells burst over it. A rocket a Hvellur stopped pops high and
  // harmless instead.
  blast(event, view) {
    const o=view.origin
    if(event.kind==='block'){
      scratch.copy(o).addScaledVector(view.normal,fireworkApex*.5)
      heading.set(0,0,1).applyQuaternion(view.basis)
      view.layer.blasts.blast(-event.id,'L','firework',scratch.x,scratch.y,scratch.z,6,'circuit',true,event.age,view.surface,false,heading)
      return true
    }
    if(event.kind!=='blast' || view.prime)return false
    const s=sky(view.layer)
    // Each burst once, however long its event stays in the list.
    if(s.seen.includes(event.id))return false
    s.seen.push(event.id)
    if(s.seen.length>8)s.seen.shift()
    if(s.bursts.length>=4)s.bursts.shift()
    const burst:Burst={id:event.id,start:view.time-event.age,x:o.x,y:o.y,z:o.z,
      f:new T.Vector3(0,0,-1).applyQuaternion(view.basis),r:new T.Vector3(1,0,0).applyQuaternion(view.basis),n:view.normal.clone()}
    s.bursts.push(burst)
    if(s.stars && view.motion)for(const shell of shells)throwShell(s.stars,s.stars.seconds.value-event.age+shell.delay,burst,shell)
    return false
  },
}
