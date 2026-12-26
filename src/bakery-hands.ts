import * as T from 'three'
import { Make } from './bakery-make'
import { carve, egg, melt, rod } from './bakery-skin'
import type { RoomLight } from './bakery-light'
import { sew } from './bakery-seams'
import { laySleeve, sleeveOf } from './bakery-sleeve'
import { table } from './bakery-room'

// Two mittens, knitted: Aron Máni's blue one and grandfather's red one. A hand
// is a spring that runs after the place it is sent to, so it overshoots, sags
// under what it carries and shakes when it strikes. What it has a hold of leads,
// and then the hand is where that is, to the millimetre.

const bendPars=/* glsl */`
  attribute float thumb;
  uniform float curl,pinch;
`
// Along the fingers (-z) the hand rolls up like a leaf, and the thumb folds in under the palm.
const bend=/* glsl */`
  vec3 bent=position; {
    float s=max(0.,-bent.z-.004),k=max(curl,.001)*1.95/.135,a=min(s,.150)*k,c=cos(a),q=sin(a);
    float past=max(0.,s-.150);
    vec3 fold=vec3(bent.x,-(1.-c)/k+bent.y*c-past*q,-.004-q/k-bent.y*q-past*c);
    vec3 turned=vec3(objectNormal.x,objectNormal.y*c-objectNormal.z*0.,-objectNormal.y*q+objectNormal.z);
    turned=vec3(objectNormal.x,objectNormal.y*c+objectNormal.z*q,-objectNormal.y*q+objectNormal.z*c);
    float w=step(.0001,s)*(1.-thumb);
    bent=mix(bent,fold,w); objectNormal=normalize(mix(objectNormal,turned,w));
    float t=pinch*1.05*thumb,tc=cos(t),ts=sin(t);
    vec3 root=vec3(sign(position.x)*.036,-.006,0.);
    vec3 r=bent-root; float g=sign(position.x);
    vec3 r2=vec3(r.x*tc+g*r.y*ts,r.y*tc-g*r.x*ts,r.z);
    bent=mix(bent,root+r2,thumb);
    vec3 n2=vec3(objectNormal.x*tc+g*objectNormal.y*ts,objectNormal.y*tc-g*objectNormal.x*ts,objectNormal.z);
    objectNormal=normalize(mix(objectNormal,n2,thumb));
  }
`

function mittenShape(side:1|-1) {
  // Lies on the table: fingers along -z, palm down, the thumb towards the other hand.
  const shape=(x:number,y:number,z:number)=>{
    const hand=melt(egg(x,y,z,0,.004,-.004,.060,.036,.068),egg(x,y,z,0,.002,-.094,.054,.031,.076),.05)
    const thumb=rod(x,y,z,[side*.040,-.002,.012],[side*.092,-.010,-.046],.026,.022)
    return melt(melt(hand,thumb,.026),rod(x,y,z,[0,.002,.05],[0,.002,.085],.044,.041),.03)
  }
  const g=carve(shape,[-.13,-.06,-.19],[.13,.06,.09],activeCell),p=g.getAttribute('position'),n=p.count
  const thumb=new Float32Array(n),far=(x:number,z:number)=>T.MathUtils.smoothstep(side*x,.046,.070)*T.MathUtils.smoothstep(z,-.105,-.07)
  for(let i=0;i<n;i++)thumb[i]=far(p.getX(i),p.getZ(i))
  g.setAttribute('thumb',new T.BufferAttribute(thumb,1))
  // The thumb is knitted by itself.
  return sew(g,[{at:(x,y,z)=>[Math.atan2(y*1.7,x)*hoop,-z],round:hoop*2*Math.PI},{at:(x,y,z)=>[Math.atan2(y+.006,z+.02)*thin+.2,side*x],round:thin*2*Math.PI}],(x,_y,z)=>far(x,z)>.5?1:0)
}
const activeCell=.0065
/** Forty stitches round the hand and twenty-two round the thumb, by the half of what they are across. */
const hoop=40*.0074/(2*Math.PI),thin=22*.0074/(2*Math.PI)

export class Mitten {
  readonly root=new T.Group()
  readonly at=new T.Vector3()
  readonly speed=new T.Vector3()
  readonly goal=new T.Vector3()
  /** Tilt of the hand: fingers up, round the upright, and rolled over. */
  readonly turn=new T.Vector3()
  readonly turnGoal=new T.Vector3()
  curl=.25;curlGoal=.25
  /** How hard it is pulled to its goal. */
  pull=1
  private readonly uniforms={curl:{value:.2},pinch:{value:.2}}
  private readonly sleeve:T.Mesh
  /** From the cuff home to its owner, who stands where the lens is. It hangs in the room, not in the hand. */
  readonly arm:T.Mesh
  constructor(light:RoomLight,readonly side:1|-1,tone:number,jacket:number) {
    const paint=light.paint({bend,bendPars,uniforms:this.uniforms,key:'-mitten'})
    const m=new Make(),g=mittenShape(side)
    m.add(g,[0,0,0],{tone,stuff:'wool',seed:.9})
    const mesh=m.mesh(paint,side>0?'Mitten · blue':'Mitten · red')
    mesh.geometry.setAttribute('thumb',g.getAttribute('thumb'))
    mesh.frustumCulled=false
    // The depth of the shadow follows the bending as well.
    const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
    depth.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,this.uniforms)
      shader.vertexShader=bendPars+shader.vertexShader.replace('#include <begin_vertex>','vec3 objectNormal=vec3(0.,1.,0.);\n'+bend+'\nvec3 transformed=bent;')
    }
    depth.customProgramCacheKey=()=>'mitten-depth'
    mesh.customDepthMaterial=depth
    this.root.add(mesh)
    // The cuff, ribbed, turned up and closed round the wrist, and a sleeve that goes home to its owner.
    const c=new Make()
    const cuff=carve((x,y,z)=>{const a=Math.atan2(y,x),r=Math.hypot(x,y*1.08)-.050+.021*T.MathUtils.smoothstep(z,.088,.124)-.0032*Math.cos(a*26)-.004*Math.sin((z-.07)*52);return Math.max(Math.abs(r)-.008,Math.abs(z-.098)-.030)-.004},[-.08,-.08,.05],[.08,.08,.145],.0068)
    sew(cuff,[{at:(x,y,z)=>[Math.atan2(y,x)*hoop,z],round:hoop*2*Math.PI}])
    c.add(cuff,[0,0,0],{tone:0xe9e2d2,stuff:'wool',seed:.1})
    const plain=light.paint({key:''})
    this.suns.push(paint.userData.inside,plain.userData.inside)
    this.root.add(c.mesh(plain,'Mitten · cuff'))
    // A stub of a sleeve, closed like a glove puppet's: the rest of the arm is left to the eye.
    const l=new Make()
    l.turned([0,0,0],[[0,-.004],[.022,.0],[.027,.004],[.026,.012],[0,.016]],{tone:jacket,stuff:'cloth'},30)
    this.sleeve=l.mesh(plain,'Mitten · sleeve')
    this.sleeve.rotation.x=Math.PI/2;this.sleeve.position.z=.108
    this.root.add(this.sleeve)
    // Aron Máni's blue sleeve has two yellow bands, grandfather's red one two white ones.
    this.arm=sleeveOf(plain,side>0?'Sleeve · blue':'Sleeve · red',jacket,side>0?0xe3a81c:0xe0d9c8)
    this.root.scale.setScalar(1.28)
    this.root.rotation.order='YXZ'
  }
  /** What it was told to hold this frame, and what it holds; how long it has, and how long it takes to close its hand on it. */
  private asked?:object
  private thing?:object
  private since=0
  private secs=0
  /** How high it goes over what lies between the last thing and the next one. */
  private rise=0
  private readonly gap=new T.Vector3()
  private readonly came=new T.Vector3()
  /** The speed it leans into: a hand turns no faster than a hand. */
  private readonly lean=new T.Vector3()
  private readonly suns:T.IUniform<number>[]=[]
  /** 1 under the roof, 0 under the sky. */
  indoors(k:number) { for(const s of this.suns)s.value=k }
  /** Go there, and let go of whatever it was told to hold until now. */
  to(x:number,y:number,z:number,curl=this.curlGoal) { this.asked=undefined;this.goal.set(x,y,z);this.curlGoal=curl;return this }
  /** It has a hold of this, for as long as it is told so every frame. */
  hold(thing:object) { this.asked=thing;return this }
  /** This is what it has been told to hold in this frame. */
  wants(thing:object) { return this.asked===thing }
  /** Its fingers are round it: now it may be moved. */
  has(thing:object) { return this.thing===thing&&this.since>=this.secs }
  aim(up:number,round:number,roll:number) { this.turnGoal.set(up,round,roll);return this }
  /** So many metres further out to its own side the sleeve leaves the picture, where it would lie over the work. */
  aside=0
  private left=0
  /** What an arm may lie on: how high it is at a place. */
  floor:(x:number,z:number)=>number=onTable
  /** The sleeve, from the cuff to where it leaves the picture. */
  reach(eye:T.Vector3,aim:T.Vector3,fov:number) {
    const {arm,root}=this,half=Math.tan(fov*Math.PI/360)
    ahead.copy(aim).sub(eye).normalize();wide.crossVectors(ahead,topmost).normalize();tall.crossVectors(wide,ahead)
    out.set(0,0,1).applyQuaternion(root.quaternion);cuff.copy(root.position).addScaledVector(out,.118*1.28)
    // The lower edge of the picture is a plane through the lens: along low, so much for every metre ahead.
    low.copy(ahead).addScaledVector(tall,-1.07*half);leave.subVectors(cuff,eye)
    const deep=leave.dot(ahead),across=leave.dot(wide),inside=leave.dot(tall)>-half*deep,nearest=leave.dot(low)/low.lengthSq()
    // Straight down in the picture, a little the way the cuff points. The blue one stands to the left.
    const at=(d:number)=>leave.copy(eye).addScaledVector(low,d).addScaledVector(wide,across*(.35+.65*d/deep)+.10*out.dot(wide)-this.side*this.left)
    let far=Math.max(.42,nearest),near=.36
    // Over the table, not through it: then it leaves a little nearer.
    if(at(far).y<this.floor(leave.x,leave.z)+.06){for(let i=0;i<12;i++){const d=(near+far)/2;if(at(d).y<this.floor(leave.x,leave.z)+.06)far=d;else near=d}at(near)}
    const long=cuff.distanceTo(leave)
    arm.visible=root.visible&&deep>.2&&inside&&long<1.2&&long>.06
    // Never broader than a twentieth of the picture; close up, where the mitten fills a quarter of it, broader with it.
    if(arm.visible)laySleeve(arm,cuff,out,leave,{eye,ahead,wide,half},{thick:this.side>0?.040:.043,slim:.082+.07*T.MathUtils.clamp((46-fov)/10,0,1),floor:this.floor})
  }
  jump(x:number,y:number,z:number) { this.thing=undefined;this.at.set(x,y,z);this.goal.copy(this.at);this.speed.set(0,0,0);this.lean.set(0,0,0) }
  /** On the way to it the gap closes, and from then on there is none. */
  private follow(dt:number,thing:object) {
    const {at,speed,goal,gap,came}=this
    if(thing!==this.thing){this.thing=thing;this.since=0;gap.subVectors(at,goal);came.copy(speed);this.secs=T.MathUtils.clamp(gap.length()/2.4,.08,.34);this.rise=.17*T.MathUtils.clamp((Math.hypot(gap.x,gap.z)-.25)/.35,0,1)}
    this.since+=dt
    const u=Math.min(1,this.since/this.secs)
    was.copy(at);at.copy(goal).addScaledVector(gap,1-u*u*(3-2*u)).addScaledVector(came,this.secs*u*(1-u)**2);at.y+=this.rise*Math.sin(u*Math.PI)
    if(dt>0)speed.lerp(was.subVectors(at,was).divideScalar(dt),1-Math.exp(-25*dt))
  }
  update(dt:number) {
    const {at,speed,goal,turn,turnGoal,asked}=this,k=230*this.pull,c=2*Math.sqrt(k)*.62
    this.asked=undefined
    if(asked)this.follow(dt,asked)
    else this.thing=undefined
    for(let left=asked?0:dt;left>1e-5;) {
      const h=Math.min(left,1/120);left-=h
      speed.x+=((goal.x-at.x)*k-speed.x*c)*h;speed.y+=((goal.y-at.y)*k-speed.y*c)*h;speed.z+=((goal.z-at.z)*k-speed.z*c)*h
      // Nobody's arm goes faster than this, however far it is.
      at.addScaledVector(speed.clampLength(0,swift),h)
    }
    const e=1-Math.exp(-14*dt)
    this.left+=(this.aside-this.left)*(1-Math.exp(-10*dt))
    turn.lerp(turnGoal,e);this.curl+=(this.curlGoal-this.curl)*(1-Math.exp(-20*dt))
    this.uniforms.curl.value=this.curl;this.uniforms.pinch.value=this.curl
    const {root,lean}=this
    root.position.copy(at)
    // It leans into the way it flies.
    lean.lerp(speed,e)
    root.rotation.set(turn.x+T.MathUtils.clamp(lean.y*.10,-.5,.5),turn.y-T.MathUtils.clamp(lean.x*.08,-.35,.35),turn.z-T.MathUtils.clamp(lean.x*.12,-.5,.5))
  }
}

/** The table, and a hand's breadth out over its front edge: there the picture ends. */
export const onTable=(x:number,z:number)=>Math.abs(x)<table.half+.04&&z>table.z-table.deep-.1?table.top-2.2*Math.max(0,z-table.z-table.deep-.14):-9
/** Metres a second. */
const swift=6
const was=new T.Vector3(),low=new T.Vector3(),ahead=new T.Vector3(),wide=new T.Vector3(),tall=new T.Vector3(),topmost=new T.Vector3(0,1,0),out=new T.Vector3(),cuff=new T.Vector3(),leave=new T.Vector3()
