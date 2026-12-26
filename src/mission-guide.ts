import * as T from 'three'
import type { FieldContext } from './field'
import { patience, SeatKeys } from './glass'

// Help without words. A mission says what is to be done now: which key, and
// with what. At once the key stands low in the middle. After six seconds the
// thing is lit and its ghost shows the move. After fifteen the game does a
// little of it by itself.

type Key=Parameters<NonNullable<FieldContext['hint']>>[0]
export interface GuideStep {
  /** The key that does it, and how: held down, or tapped. */
  readonly key?:Key|'left'|'right'|'steer'
  readonly press?:'hold'|'tap'
  /** A picture above the cap, when the key means something else than go: an <svg>. */
  readonly over?:string
  /** Whose work it is, when it is not the same for both. */
  readonly seat?:'driver'|'helper'
  /** Who has the left of the two signs, where the two keep their sides whoever drives. */
  readonly left?:'driver'|'helper'
  /** It comes back because nobody has pressed for a while: the hand comes with it at once. */
  readonly waited?:boolean
  /** Where in the valley it is to be done. The sign itself always stands low in the middle. */
  readonly at?:()=>T.Vector3
  /** What glows. */
  readonly glow?:T.Object3D|readonly T.Object3D[]
  /** What shows the move: a copy of it is drawn as a ghost, and `move` puts it somewhere for every u from 0 to 1. */
  readonly ghost?:T.Object3D
  readonly move?:(u:number,ghost:T.Object3D)=>void
  readonly secs?:number
  /** After fifteen seconds: do a little of it. Called every frame until something was done. */
  readonly auto?:(dt:number)=>void
  /** Seconds to the first and the second help. */
  readonly after?:readonly [glow:number,auto:number]
}

const clamp=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v))
const shellVertex=/* glsl */`
  uniform float swell; varying float rim;
  #include <common>
  #include <skinning_pars_vertex>
  void main() {
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    vec4 p = modelViewMatrix*vec4(transformed + normalize(objectNormal)*swell,1.);
    vec3 n = normalize(normalMatrix*objectNormal);
    rim = 1. - abs(dot(n,normalize(-p.xyz)));
    gl_Position = projectionMatrix*p;
  }`
/** Light round the edges of a thing, over its own paint. */
const light=(name:string,colour:number,body:number)=>new T.ShaderMaterial({name,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,
  uniforms:{tint:{value:new T.Color(colour)},power:{value:0},swell:{value:.004},body:{value:body}},vertexShader:shellVertex,
  fragmentShader:/* glsl */`uniform vec3 tint; uniform float power, body; varying float rim;
    void main() { gl_FragColor = vec4(tint*power*(body + (1. - body)*pow(rim,2.2)),1.); }`})

export class MissionGuide {
  private readonly root=new T.Group()
  private readonly glowing=light('Guide: glow',0xffc13a,.16)
  private readonly ghostly=light('Guide: ghost',0x5fefff,.30)
  private readonly sign?:SeatKeys
  private shells:T.Mesh[]=[]
  private ghost?:T.Object3D
  private step_?:GuideStep
  /** The pedal a mission asked for last. It is back while the game holds it down by itself. */
  private pedal?:GuideStep
  private alone=false
  private id=''
  private idle=0
  private clock=0

  private readonly seed=new T.BoxGeometry(.01,.01,.01)

  constructor(layer:HTMLElement|undefined,private readonly ctx:FieldContext) {
    this.root.name='Guide'
    if(!layer)return
    ctx.root.add(this.root)
    // Both lights link behind the loading screen.
    for(const m of [this.glowing,this.ghostly]) {
      const seed=new T.Mesh(this.seed,m)
      seed.visible=false
      this.root.add(seed)
    }
    this.sign=new SeatKeys(layer,ctx)
  }

  /** 0 nothing to do, 1 the key, 2 the glow and the ghost, 3 the game helps. */
  get level() {
    if(!this.step_)return 0
    const [glow,auto]=this.step_.after??[6,15]
    return this.idle>=auto?3:this.idle>=glow?2:1
  }
  /** What is to be done now. The same id again changes nothing. */
  step(id:string,step:GuideStep) {
    if(this.id===id)return
    this.clear()
    // What the second of two does beside it leaves the pedal as it was.
    if(step.seat!=='helper')this.pedal=step.key==='throttle'?step:undefined
    this.id=id
    this.step_=step
    for(const thing of [step.glow??[]].flat())this.wrap(thing)
    if(step.ghost) {
      const ghost=this.ghost=step.ghost.clone(true)
      ghost.traverse(o=>{
        if(o instanceof T.Mesh) {o.material=this.ghostly;o.castShadow=o.receiveShadow=false}
        o.userData={}
      })
      ghost.visible=false
      this.root.add(ghost)
    }
  }
  /** It went forward: the clock begins anew. */
  did() {this.idle=0}
  /** forget: also the pedal that would come back by itself. */
  clear(forget=false) {
    if(forget)this.pedal=undefined
    for(const shell of this.shells)shell.removeFromParent()
    this.shells.length=0
    this.ghost?.removeFromParent()
    this.ghost=undefined
    this.step_=undefined
    this.id=''
    this.idle=0
    if(!this.alone||!this.pedal)this.sign?.show(false)
  }
  private wrap(thing:T.Object3D) {
    const meshes:T.Mesh[]=[]
    thing.traverse(o=>{if(o instanceof T.Mesh&&!(o instanceof T.InstancedMesh)&&o.visible)meshes.push(o)})
    for(const mesh of meshes) {
      const shell=mesh instanceof T.SkinnedMesh?new T.SkinnedMesh(mesh.geometry,this.glowing):new T.Mesh(mesh.geometry,this.glowing)
      if(mesh instanceof T.SkinnedMesh&&shell instanceof T.SkinnedMesh)shell.bind(mesh.skeleton,mesh.bindMatrix)
      shell.name='Glow'
      shell.visible=false
      mesh.add(shell)
      this.shells.push(shell)
    }
  }

  /** alone: the kit holds the pedal down, for nobody has touched a key. The mission thinks somebody pressed; the sign stays until somebody does. */
  frame(dt:number,playing:boolean,alone=false) {
    const {step_:step,pedal}=this
    this.alone=alone
    if(!step) {
      if(pedal)this.sign?.show(playing&&alone,{press:pedal.press,hand:true},pedal.seat,seat=>this.label(seat,'throttle'))
      return
    }
    this.clock+=dt
    if(playing)this.idle+=dt
    const {level}=this, on=playing&&level>1, up=clamp((this.idle-(step.after??[6,15])[0])/.6)
    for(const shell of this.shells)shell.visible=on
    // It is lit and stands still: nothing pulses to be noticed.
    this.glowing.uniforms.power.value=.5*up
    if(this.ghost) {
      this.ghost.visible=on
      const secs=step.secs??1.7, u=this.clock%(secs+.45)/secs
      this.ghostly.uniforms.power.value=up*.95*clamp(u*7)*clamp((1.24-u)*5)
      if(on)step.move?.(clamp(u),this.ghost)
    }
    if(playing&&level>2)step.auto?.(dt)
    this.sign?.show(playing&&!!step.key,{press:step.press,over:step.over,hand:alone||step.waited||this.idle>=patience},this.side(step.seat),this.named)
  }
  /** The place of a sign for a seat, and the seat of a sign at a place: the same turn both ways. */
  private readonly side=(seat?:'driver'|'helper')=>this.step_?.left==='helper'&&seat?seat==='driver'?'helper':'driver':seat
  private readonly named=(seat?:'driver'|'helper')=>this.label(this.side(seat))
  private readonly label=(seat?:'driver'|'helper',key=this.step_?.key)=>{
    if(!key)return ''
    if(key!=='left'&&key!=='right'&&key!=='steer')return this.ctx.hint?.(key,seat)??''
    // Alone every way of steering counts. Two at one keyboard have a hand of it each: A and D, or the arrows.
    const own=seat&&this.ctx.hint?.('steer',seat).split(' / '), [left,right]=own&&own.length===2?own:['\u25C0','\u25B6']
    return key==='left'?left:key==='right'?right:left+' '+right
  }
  sleep() {this.root.children.forEach(o=>{if(o!==this.ghost)o.visible=false})}
  dispose() {
    this.clear()
    this.root.removeFromParent()
    this.seed.dispose()
    this.glowing.dispose()
    this.ghostly.dispose()
    this.sign?.dispose()
  }
}
