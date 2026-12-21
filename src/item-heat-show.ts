import * as T from 'three'
import { styleTag } from './item-style'
import { amp, heatColors } from './item-core'
import type { ItemBlasts } from './item-blasts'
import type { MountFit } from './item-models'
import type { ItemEvent, ItemShot } from './race-items'

// What a hot shot wears, whichever item it is: a glow in the colour of its
// flames, tongues of the same fire behind it, and at the launch two crescents
// of tyre smoke that whip from the rear wheels into the muzzle, with the word
// beside the car. Each item's own show draws its projectile that much larger.
// Every piece is a pure function of the shot or of the event's age.

// Soft puffs: lit from above in two bands, gone at the rim, so a row of them
// runs together into one ribbon.
const puffMaterial = () => new T.ShaderMaterial({
  name:'Hot shot fire and tyre smoke', transparent:true, depthWrite:false, toneMapped:false,
  vertexShader:/* glsl */`
    varying vec3 n, eye, tint;
    varying float lit;
    void main(){
      tint=instanceColor;
      vec4 view=modelViewMatrix*instanceMatrix*vec4(position,1.);
      vec3 up=normalize(mat3(instanceMatrix)*normal);
      n=normalize(normalMatrix*up);
      lit=up.y;
      eye=-view.xyz;
      gl_Position=projectionMatrix*view;
    }`,
  fragmentShader:/* glsl */`
    varying vec3 n, eye, tint;
    varying float lit;
    void main(){
      float facing=abs(dot(normalize(n),normalize(eye)));
      float a=smoothstep(.12,.62,facing);
      gl_FragColor=vec4(tint*mix(.78,1.,smoothstep(-.25,.1,lit)),a*.94);
      #include <colorspace_fragment>
    }`,
})

// How wide the fire sits on a shot: half a rocket's length unless named here.
const reach:Readonly<Record<string,number>> = {'mine.mine':.8, 'balebomb.bale':1.2}
export const heatCaps = {glow:24, puffs:420, rings:8} as const
// Seconds: the smoke reaches the muzzle, the launch is over, the mount has
// swung back, and one seat may shout again.
export const heatTime = {whip:.25, launch:.62, recoil:.25, word:1} as const
// The mount swings this many metres against the slide.
export const recoilReach = .08
// Where the word rides: out to the side of the car, clear of the road ahead.
// Half a screen is narrow: there it stands at the tail, under the panels, and
// behind a tall cab that would hide it.
export const wordSpot = {x:2.9, y:1.5, z:.5, size:4.4, roof:.5} as const
export const splitSpot = {x:1.5, y:2.1, z:.8, size:4.4, roof:0} as const
export const cabSpot = {x:.35, y:2.1, z:2.5, size:4.4, roof:0} as const
const tallCab = 2
// The kit's slot ids for words, away from event ids and the shows' own pops.
const wordBase = -3_000_000
const smoke = 0xf4efe6, tongues = 7, wisps = 12

// A teardrop along z: a round head at the origin, its tail 3.6 heads back.
function comet() {
  const profile:readonly [number,number,number][] = [[0,-1,1],[.38,-.93,1],[.71,-.71,1],[.93,-.38,1],[1,0,1],[.93,.5,.9],
    [.74,1.2,.62],[.48,2.1,.34],[.22,3,.12],[0,3.6,0]]
  const around = 14, position:number[] = [], normal:number[] = [], fade:number[] = [], index:number[] = []
  profile.forEach(([r,z,f], i) => {
    const before = profile[Math.max(0,i-1)], after = profile[Math.min(profile.length-1,i+1)]
    const dr = after[0]-before[0], dz = after[1]-before[1], length = Math.hypot(dr,dz)
    for(let k = 0; k <= around; k++) {
      const a = k/around*Math.PI*2
      position.push(Math.cos(a)*r,Math.sin(a)*r,z)
      normal.push(Math.cos(a)*dz/length,Math.sin(a)*dz/length,-dr/length)
      fade.push(f)
      if(i && k < around) {
        const at = i*(around+1)+k, back = at-around-1
        index.push(back,at+1,at,back,back+1,at+1)
      }
    }
  })
  const g = new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(normal,3))
  g.setAttribute('fade',new T.Float32BufferAttribute(fade,1))
  g.setIndex(index)
  return g
}

// Brightest where the surface faces the lens, gone at the rim: a soft glow.
const glowMaterial = () => new T.ShaderMaterial({
  name:'Hot shot glow', transparent:true, depthWrite:false, toneMapped:false, blending:T.AdditiveBlending,
  side:T.DoubleSide,
  vertexShader:/* glsl */`
    attribute float fade;
    varying vec3 n, eye, tint;
    varying float f;
    void main(){
      tint=instanceColor;
      f=fade;
      vec4 view=modelViewMatrix*instanceMatrix*vec4(position,1.);
      n=normalize(mat3(modelViewMatrix)*mat3(instanceMatrix)*normal);
      eye=-view.xyz;
      gl_Position=projectionMatrix*view;
    }`,
  fragmentShader:/* glsl */`
    varying vec3 n, eye, tint;
    varying float f;
    void main(){
      float core=pow(abs(dot(normalize(n),normalize(eye))),1.7);
      gl_FragColor=vec4(mix(tint,vec3(1.),.55*core*f*f),.62*core*f);
      #include <colorspace_fragment>
    }`,
})

const hash = (n:number) => {const x = Math.sin(n*12.9898)*43758.5453; return x-Math.floor(x)}
const smooth = (v:number, a:number, b:number) => {const t = Math.min(1,Math.max(0,(v-a)/(b-a))); return t*t*(3-2*t)}

interface Launch {racer:number; age:number; heat:number; id:number; air:boolean; word:boolean; side:number}

export class HeatFx {
  readonly root = new T.Group()
  private readonly glow:T.InstancedMesh
  private readonly puffs:T.InstancedMesh
  private readonly rings:T.InstancedMesh
  private readonly launches:Launch[] = []
  // Per host seat: the launch that last earned a word, and when.
  private readonly words = new Map<number,{id:number, at:number}>()
  private readonly eye = new T.Vector3()
  private clock = 0
  private time = 0
  private split = false
  private readonly at = new T.Vector3()
  private readonly forward = new T.Vector3()
  private readonly right = new T.Vector3()
  private readonly up = new T.Vector3()
  private readonly turn = new T.Quaternion()
  private readonly rise = new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2)
  private readonly level = new T.Quaternion()
  private readonly size = new T.Vector3()
  private readonly matrix = new T.Matrix4()
  private readonly pose = new T.Matrix4()
  private readonly tint = new T.Color()
  private readonly other = new T.Color()

  constructor() {
    const pool = (name:string, geometry:T.BufferGeometry, material:T.Material, count:number) => {
      const mesh = new T.InstancedMesh(geometry,material,count)
      mesh.name = name
      mesh.frustumCulled = false
      mesh.count = 0
      mesh.visible = false
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.setColorAt(0,this.tint)
      mesh.instanceColor!.setUsage(T.DynamicDrawUsage)
      this.root.add(mesh)
      return mesh
    }
    this.root.name = 'Hot shots'
    this.root.visible = false
    this.glow = pool('Hot shot glow',comet(),glowMaterial(),heatCaps.glow)
    this.puffs = pool('Hot shot fire and tyre smoke',new T.IcosahedronGeometry(1,3),puffMaterial(),heatCaps.puffs)
    this.rings = pool('Hot launch rings',new T.TorusGeometry(1,.055,6,28),
      new T.MeshBasicMaterial({toneMapped:false,transparent:true,depthWrite:false,blending:T.AdditiveBlending}),heatCaps.rings)
  }

  // Before this view's shots and cars. seatOf maps the view's racers to the
  // host's, so both halves of a split screen agree on who may shout.
  begin(events:readonly ItemEvent[], steer:(racer:number)=>number, seatOf:(racer:number)=>number, time:number, eye:T.Vector3, split = false) {
    this.glow.count = this.puffs.count = this.rings.count = this.launches.length = 0
    this.eye.copy(eye)
    this.split = split
    this.time = time
    if(time < this.clock-.25) this.words.clear()
    this.clock = Math.max(time,time < this.clock-.25 ? 0 : this.clock)
    for(const e of events) {
      if((e.kind !== 'use' && e.kind !== 'style') || !e.heat) continue
      const seat = seatOf(e.racer), began = time-e.age
      let word = this.words.get(seat)
      if(!word || (e.id > word.id && began-word.at >= heatTime.word)) this.words.set(seat,word = {id:e.id,at:began})
      // A release just after Fire promotes the same burst in place.
      if(e.kind === 'style') {
        const earlier=this.launches.findLast(launch=>launch.racer===e.racer && launch.age-e.age<=.081)
        if(earlier){earlier.heat=e.heat;continue}
      }
      const air=!!((e.tags ?? 0)&styleTag.air)
      const say=air || !e.tags || !!(e.tags&(styleTag.slide|styleTag.release)) || e.heat>1
      this.launches.push({racer:e.racer,age:e.age,heat:e.heat,id:e.id,air,word:say && word.id === e.id,side:Math.sign(steer(e.racer)) || 1})
    }
  }

  // The mount on this car swings out against the slide and back: metres right.
  recoil(racer:number) {
    let metres = 0
    for(const {racer:who,age,side,heat} of this.launches) {
      if(who !== racer || age >= heatTime.recoil) continue
      const u = age/heatTime.recoil
      metres -= side*recoilReach*amp(heat)*Math.sin(Math.PI*Math.sqrt(u))
    }
    return metres
  }

  private put(mesh:T.InstancedMesh, at:T.Vector3, turn:T.Quaternion, x:number, y:number, z:number, color:T.Color) {
    if(mesh.count >= mesh.instanceMatrix.count) return
    mesh.setMatrixAt(mesh.count,this.matrix.compose(at,turn,this.size.set(x,y,z)))
    mesh.setColorAt(mesh.count++,color)
  }

  // A shot on the road or in the air, at the point its own show drew it. One
  // that lies still burns upwards; one in flight trails its fire. Nothing
  // comes near the lens.
  shot(shot:ItemShot, at:T.Vector3, basis:T.Quaternion) {
    const heat = shot.heat ?? 0
    if(!heat) return
    const near = smooth(this.eye.distanceTo(at),4,9)
    if(near < .02) return
    const moving = Math.abs(shot.speed) > 1, k = (reach[shot.kind] ?? .62)*amp(heat)
    const beat = 1+.12*Math.sin(this.time*31+(shot.id ?? 0))
    this.turn.copy(basis)
    if(!moving) this.turn.multiply(this.rise)
    else if(shot.speed < 0) this.turn.multiply(this.level.setFromAxisAngle(this.up.set(0,1,0),Math.PI))
    this.tint.setHex(heatColors[heat])
    this.put(this.glow,at,this.turn,k*beat*near,k*beat*near,k*near*(moving ? 1.15 : .8),this.tint)
    // The tongues: puffs on a tight spiral down the tail, white to the colour.
    this.forward.set(0,0,-1).applyQuaternion(this.turn)
    this.right.set(1,0,0).applyQuaternion(this.turn)
    this.up.set(0,1,0).applyQuaternion(this.turn)
    this.level.identity()
    const from = this.pose.setPosition(at)
    for(let i = 0; i < tongues; i++) {
      const u = (i+(this.time*9)%1)/tongues, a = i*2.4+this.time*14
      const r = k*.62*(1-.55*u), back = k*(.3+3.2*u)*(moving ? 1 : .62)
      const size = k*.34*(1-u)*(.8+.2*Math.sin(a*1.7))*near
      if(size < .01) continue
      const e = from.elements
      this.at.set(e[12],e[13],e[14]).addScaledVector(this.forward,-back)
        .addScaledVector(this.right,Math.cos(a)*r).addScaledVector(this.up,Math.sin(a)*r)
      this.tint.setHex(0xffffff).lerp(this.other.setHex(heatColors[heat]),Math.min(1,.25+u*2))
      this.put(this.puffs,this.at,this.level,size,size,size,this.tint)
    }
  }

  // The airborne shooter's target is picked by the host. Show where the
  // shot is headed, in the road plane, without suggesting a guaranteed hit.
  landing(position:T.Vector3,basis:T.Quaternion) {
    this.at.set(0,.11,0).applyQuaternion(basis).add(position)
    this.turn.copy(basis).multiply(this.rise)
    this.put(this.rings,this.at,this.turn,2.1,2.1,2.1,this.tint.setHex(0xffffff))
  }

  // This car's launches: smoke from both rear wheels round into the muzzle, a
  // ring as the shot leaves, and the word at its side.
  car(racer:number, root:T.Object3D, fit:MountFit, blasts:ItemBlasts, hidden:boolean) {
    for(const launch of this.launches) {
      const {age,heat,side} = launch
      if(launch.racer !== racer || age >= heatTime.launch) continue
      this.pose.compose(root.position,root.quaternion,root.scale)
      if(launch.word) {
        const spot = !this.split ? wordSpot : fit.height > tallCab ? cabSpot : splitSpot
        const ahead = hidden ? -7 : spot.z
        this.at.set(-side*spot.x,spot.y+fit.height*spot.roof,ahead).applyMatrix4(this.pose)
        blasts.shout(wordBase-launch.id,launch.air ? 4 : heat,this.at.x,this.at.y,this.at.z,spot.size*amp(heat),age)
      }
      if(hidden) continue
      const x1 = 0, y1 = fit.height+.5, z1 = fit.z-.9
      this.level.identity()
      for(let s = -1; s <= 1; s += 2) for(let i = 0; i < wisps; i++) {
        const t = i/(wisps-1), since = age-t*heatTime.whip
        if(since < 0) continue
        const u = since/.34
        if(u >= 1) continue
        // Out from the tyre, round the flank and up over the roof.
        const a = (1-t)*(1-t), b = 2*t*(1-t), c = t*t
        this.at.set(a*s*1+b*s*2.5+c*x1,a*.22+b*.95+c*y1,a*1.75+b*.7+c*z1)
        // Ragged, like smoke off a tyre: no two puffs the same.
        const h = hash(launch.id*31+i*7+s), g = hash(launch.id*17+i*13-s)
        this.at.x += (h-.5)*.34
        this.at.y += .5*u+(g-.5)*.3
        this.at.z += (hash(i*5+s+launch.id)-.5)*.34
        this.at.applyMatrix4(this.pose)
        const size = (.2+.42*u)*(1-u*u*u)*(1.1-.4*t)*(.7+.65*h)*amp(heat)*smooth(this.eye.distanceTo(this.at),1.5,3.5)
        if(size < .01) continue
        this.tint.setHex(smoke).lerp(this.other.setHex(heatColors[heat]),smooth(t,.25,1))
        this.put(this.puffs,this.at,this.level,size,size,size,this.tint)
      }
      // A fan of white feathers unfolds from each side of a jump shot.
      if(launch.air){
        const wing=Math.sin(Math.PI*Math.sqrt(age/heatTime.launch))
        for(let side=-1;side<=1;side+=2)for(let i=0;i<4;i++){
          this.at.set(side*(1.15+wing*(.85-.13*i)),y1+.5*wing-.22*i,z1+.07*i).applyMatrix4(this.pose)
          this.turn.copy(root.quaternion).multiply(this.level.setFromAxisAngle(this.up.set(0,0,1),side*(.55-.13*i)*wing))
          this.put(this.puffs,this.at,this.turn,(1.22-.17*i)*wing,.105*wing,.16*wing,this.tint.setHex(0xffffff))
        }
      }
      const u = age/.3
      if(u < 1) {
        const r = (.35+1.15*Math.sqrt(u))*amp(heat)
        this.at.set(x1,y1,z1-.6-2.2*u).applyMatrix4(this.pose)
        this.tint.setHex(heatColors[heat]).multiplyScalar((1-u)*(1-u))
        this.put(this.rings,this.at,root.quaternion,r,r,r,this.tint)
      }
    }
  }

  // prime draws one instance of each far below the road, to link the programs.
  end(prime:boolean) {
    let shown = false
    for(const mesh of [this.glow,this.puffs,this.rings]) {
      if(prime && !mesh.count) {
        mesh.setMatrixAt(0,this.matrix.makeTranslation(0,-9999,0))
        mesh.count = 1
      }
      mesh.visible = mesh.count > 0
      if(!mesh.count) continue
      shown = true
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor!.needsUpdate = true
    }
    this.root.visible = shown
  }

  reset() {
    this.words.clear()
    this.clock = 0
  }
}
