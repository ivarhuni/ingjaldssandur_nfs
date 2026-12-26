import * as T from 'three'
import { makeHeroes, type Hero, type HeroPair } from './story-acting-rig'
import { heroPose, type HandShape } from './story-acting'
import type { SuitId } from './story-suits'
import { loft } from './sub-fish'
import { clamp, ease, empty, Make, mix, paints, rivet, Spring, stuff, type Stuff, type V } from './sub-make'
import { beam, bulb, soak, soakAll, subLight } from './sub-light'
import { drain, type Steps } from './steps'

// Rauðmaginn. The male lumpfish is round and red, wears rows of knobs, has a
// tail that wags and a cup under its belly to hold on with. So has she: yellow
// and red enamel over iron, brass rivets for knobs, lamps for eyes, a rubber
// smile for a bumper and a globe of glass with two seats in it. Looks along -z,
// 4.4 metres from smile to tail. The middle of the hull is 0.

const v0=new T.Vector3(), v1=new T.Vector3()
type Section=readonly [z:number,y:number,w:number,h:number]
const sections:readonly Section[]=[[-1.96,-.36,.10,.08],[-1.90,-.35,.42,.31],[-1.74,-.31,.76,.52],[-1.45,-.22,1.03,.74],[-1.05,-.12,1.20,.94],[-.55,-.02,1.28,1.07],[0,.04,1.26,1.13],[.5,.06,1.15,1.13],[.95,.07,.95,1.00],[1.35,.07,.70,.77],[1.7,.07,.46,.54],[1.98,.07,.28,.36],[2.16,.07,.16,.24]]
const curve=(n:0|1|2|3,z:number)=>{
  let i=0
  while(i<sections.length-2&&sections[i+1][0]<z)i++
  const a=sections[Math.max(0,i-1)], b=sections[i], c=sections[i+1], d=sections[Math.min(sections.length-1,i+2)], u=clamp((z-b[0])/(c[0]-b[0]))
  return .5*(2*b[n]+(c[n]-a[n])*u+(2*a[n]-5*b[n]+4*c[n]-d[n])*u*u+(3*b[n]-a[n]-3*c[n]+d[n])*u**3)
}
/** The skin of the hull: at z, round by an angle (0 is the right side, a quarter turn is up), and so far out of it. */
export function hullAt(z:number,a:number,out=0):V {
  const y=curve(1,z), w=curve(2,z), h=curve(3,z), c=Math.cos(a), s=Math.sin(a), nx=c/w, ny=s/h, l=Math.hypot(nx,ny)
  return [c*w+nx/l*out,y+s*h+ny/l*out,z]
}
/** Where the skin stands at a height, on one side. */
const flank=(z:number,y:number,side:1|-1,out=0):V=>{const a=Math.asin(clamp((y-curve(1,z))/curve(3,z),-1,1));return hullAt(z,side>0?a:Math.PI-a,out)}

/** How much higher Aron Máni sits than the bench. */
const high=.26
export const globe={x:0,y:.60,z:-.62,r:1.22,tilt:-.40} as const
const inGlobe=(x:number,y:number,z:number)=>Math.hypot(x-globe.x,y-globe.y,z-globe.z)<globe.r*.985

const fist=(x:number,y:number,z:number,out=.7):HandShape=>({of:'chest',at:[x,y,z],by:'fist',fingers:[-Math.sign(x)*.3,.3,.9],palm:[-Math.sign(x)*.8,-.4,.2],elbow:[Math.sign(x)*out,-.8,-.3],curl:[.8,1,1,1,1]})
export interface BoatState {
  /** Metres a second ahead, turn -1 to 1, climb -1 to 1. */
  speed:number, turn:number, climb:number
}

export class SubBoat {
  readonly root=new T.Group()
  readonly body=empty('Submarine')
  pair!:HeroPair
  /** They sit in her. When they do not, somebody else says how they stand. */
  manned=true
  /** Two rails over the stern: a sledge stands on them. */
  cradle!:T.Group
  private readonly stuff:Stuff
  /** Where the lamps look, turned from straight ahead: to the left, and up. */
  readonly lampTurn=new T.Vector2()
  /** 0 out, 1 on. */
  lamps=1
  private tail!:T.Group
  private readonly fins:T.Group[]=[]
  private readonly props:T.Group[]=[]
  private readonly eyes:T.Group[]=[]
  private wheel!:T.Group
  private readonly shine={value:1}
  seatAron!:T.Group
  seatAfi!:T.Group
  private t=0
  private lit=0
  private spun=0
  private readonly tailLag=new Spring(60,7)
  /** Built at once, or a piece at a time by whoever asks for that. */
  static *build(suit:SuitId='snowmobile'):Steps<SubBoat> {const boat=new SubBoat();yield* boat.made(suit);return boat}
  static now(suit?:SuitId) {return drain(SubBoat.build(suit))}
  private constructor() {this.stuff=stuff('Submarine')}
  private *made(suit:SuitId):Steps<void> {
    const {root,body,stuff:of}=this
    root.name='Rauðmaginn';root.add(body)
    const brass={tint:paints.brass,finish:'brass'} as const, red={tint:paints.red,finish:'paint'} as const, yellow={tint:paints.yellow,finish:'paint'} as const, cream={tint:paints.cream,finish:'paint'} as const, rubber={tint:paints.rubber,finish:'rubber'} as const, steel={tint:paints.steel,finish:'steel'} as const
    const hull=new Make(of), belt=-.30
    // The skin, with a bowl where the globe sits.
    const zs:number[]=[];for(let i=0;i<=54;i++)zs.push(mix(-1.96,2.16,i/54))
    const skin=loft(zs.map(z=>[z,curve(1,z),Math.max(.05,curve(2,z)),Math.max(.05,curve(3,z))] as const),72)
    skin.deleteAttribute('normal')
    const shell0=new Make(stuff('Hull of the submarine',{more:{key:'hull-1',code:'if (vMade.y > -.5 && distance(vMade,vec3(' + [globe.x,globe.y,globe.z].map(v=>v.toFixed(3)).join(',') + ')) < ' + (globe.r*.985).toFixed(3) + ') discard;'}}))
    shell0.add(skin,{finish:'paint',shade:(_x,y,z,c)=>{c.set(y<belt?paints.red:paints.yellow);if(y>=belt&&z>1.52)c.set(paints.red)}})
    shell0.done('Skin of the hull',body)
    yield
    // The belt between yellow and red, and the ring before the tail.
    const loop:V[]=[]
    for(let i=0;i<=26;i++)loop.push(flank(mix(-1.82,1.60,i/26),belt,1,.004))
    for(let i=26;i>=0;i--)loop.push(flank(mix(-1.82,1.60,i/26),belt,-1,.004))
    hull.pipe(.036,loop,brass,true,8)
    hull.pipe(.034,Array.from({length:24},(_,i)=>hullAt(1.52,i/24*Math.PI*2,.004)),brass,true,8)
    yield
    // Rows of knobs, as on the fish: big in the middle, small to the ends.
    const knobs:{at:V,way:V}[]=[]
    for(const side of [1,-1] as const)for(const a of [.98,.50,-.62,-1.02])for(let i=0;i<13;i++) {
      const z=mix(-1.45,1.42,i/12), g=side>0?a:Math.PI-a, at=hullAt(z,g,-.004)
      if(inGlobe(at[0],at[1],at[2])||at[1]>-.2&&Math.hypot(at[0],at[1]-globe.y,at[2]-globe.z)<globe.r+.16)continue
      const o=hullAt(z,g,1);knobs.push({at,way:[o[0]-at[0],o[1]-at[1],0]})
    }
    hull.many(()=>new T.SphereGeometry(.052,10,6,0,Math.PI*2,0,Math.PI/2),knobs,brass)
    const small:{at:V,way:V}[]=[]
    for(let i=0;i<30;i++) {const g=i/30*Math.PI*2, at=hullAt(1.60,g,0), o=hullAt(1.60,g,1);small.push({at,way:[o[0]-at[0],o[1]-at[1],0]})}
    for(const side of [1,-1] as const)for(let i=0;i<40;i++) {const at=flank(mix(-1.6,1.45,i/39),belt+.085,side,0);small.push({at,way:[side,0,0]})}
    hull.many(rivet(.017),small,brass)
    yield
    // The smile.
    const lip:V[]=[];for(let i=0;i<=14;i++) {const u=i/14*2-1;lip.push([u*.62,-.66+.20*u*u-.02,-1.74-.17*(1-u*u)+.02])}
    hull.pipe(.066,lip,rubber,false,12);for(const s of [-1,1])hull.ball(.085,[s*.62,-.485,-1.70],brass)
    yield
    // The seat of the globe: a brass collar with sixteen bolts, a cream bowl inside.
    const tilt=globe.tilt, ring=empty('ring');ring.position.set(globe.x,globe.y,globe.z);ring.rotation.x=tilt;ring.updateMatrix()
    const inRing=(r:number,h:number,a:number):V=>{v0.set(Math.cos(a)*r,h,Math.sin(a)*r).applyMatrix4(ring.matrix);return [v0.x,v0.y,v0.z]}
    const low=-.24, rr=Math.sqrt(globe.r**2-low**2)
    hull.pipe(.062,Array.from({length:32},(_,i)=>inRing(rr+.02,low,i/32*Math.PI*2)),brass,true,12)
    hull.pipe(.030,Array.from({length:32},(_,i)=>inRing(rr+.10,low-.05,i/32*Math.PI*2)),rubber,true,8)
    hull.many(()=>new T.CylinderGeometry(.034,.038,.05,6),Array.from({length:16},(_,i)=>{const a=(i+.5)/16*Math.PI*2, at=inRing(rr+.025,low+.055,a), o=inRing(rr+.025,low+.5,a);return {at,way:[o[0]-at[0],o[1]-at[1],o[2]-at[2]] as V}}),steel)
    hull.sheet(40,8,(u,v)=>{const a=u*Math.PI*2, k=Math.sin((1-v)*Math.PI/2)**.6;return inRing((rr-.015)*Math.max(.001,k),low-.62*Math.sin(v*Math.PI/2),-a)},{...cream,finish:{rough:.6,metal:0}},true)
    // The apron outside, where the collar stands off the hull.
    hull.sheet(48,3,(u,v)=>{const a=u*Math.PI*2, r=rr+.085-.03*v;return inRing(r,low-.03-.34*v,-a)},{...yellow},false)
    // Bones in the globe: one over the top, thin enough to look past.
    for(const a of [0,Math.PI])hull.pipe(.024,Array.from({length:14},(_,i)=>{const b=mix(-.18,Math.PI/2,i/13);return inRing(Math.cos(b)*(globe.r+.006),Math.sin(b)*(globe.r+.006),a)}),brass,false,8)
    hull.turned([[0,0],[.13,0],[.15,.03],[.11,.07],[.04,.10],[0,.10]],{...brass,at:inRing(0,globe.r-.01,0),turn:[tilt,0,0]},20)
    yield
    // Portholes behind, with light in them.
    for(const side of [1,-1] as const) {
      const at=flank(.92,.26,side,.0)
      hull.ring(.215,.05,[at[0]+side*.01,at[1],at[2]],{...brass,turn:[0,Math.PI/2-side*.30,0]},30).ball([.20,.20,.05],[at[0]-side*.005,at[1],at[2]],{tint:0xffc46a,finish:'glow',turn:[0,Math.PI/2-side*.30,0]})
      hull.many(rivet(.02),Array.from({length:10},(_,i)=>{const a=i/10*Math.PI*2;return {at:[at[0]+side*.045-side*Math.cos(a)*.04,at[1]+Math.sin(a)*.215,at[2]+Math.cos(a)*.205] as V,way:[side,0,0] as V}}),brass)
      // Hoses and a handrail, a box for tools, a ladder of two rungs.
      hull.pipe(.024,[flank(-.35,.02,side,.04),flank(0,-.05,side,.10),flank(.45,-.05,side,.10),flank(.72,.02,side,.04)],brass,false,8)
      hull.pipe(.038,[flank(.2,-.55,side,.02),flank(.5,-.62,side,.13),flank(.95,-.52,side,.12),flank(1.25,-.36,side,.02)],rubber,false,8)
    }
    yield
    // The hump: hatch with a wheel, and the back fin's root.
    hull.turned([[0,0],[.30,0],[.33,.03],[.31,.10],[.22,.15],[0,.16]],{...red,at:[0,1.13,.62],turn:[.10,0,0]},30).ring(.32,.03,[0,1.17,.62],{...brass,turn:[Math.PI/2+.10,0,0]}).ring(.14,.018,[0,1.36,.62],{...steel,turn:[Math.PI/2,0,0]}).bar(.02,[0,1.25,.62],[0,1.37,.62],steel)
    for(let i=0;i<3;i++) {const a=i*Math.PI*2/3;hull.bar(.012,[0,1.36,.62],[Math.cos(a)*.14,1.36,.62+Math.sin(a)*.14],steel)}
    // Lead shoes: she stands on them on ice.
    for(const s of [-1,1]) {hull.pipe(.055,[[s*.62,-1.24,-1.05],[s*.62,-1.32,-.75],[s*.62,-1.32,.75],[s*.62,-1.20,1.10]],steel,false,10);for(const z of [-.55,.55])hull.bar(.045,[s*.62,-1.30,z],[s*.50,-.88,z],{tint:paints.iron,finish:'iron'})}
    hull.done('Hull',body)
    yield
    // Lettering on both flanks.
    if(typeof document!=='undefined')for(const side of [1,-1] as const)body.add(nameOn(side))
    // Eyes: big lamps with brass lids.
    for(const s of [-1,1] as const) {
      const e=empty('Eye',body,s*1.02,-.02,-1.40), m=new Make(of);e.rotation.y=-s*.16
      m.turned([[0,.18],[.12,.16],[.20,.08],[.235,-.02],[.245,-.10],[.225,-.12],[.215,-.05]],{...yellow,turn:[Math.PI/2,0,0]},30).ring(.232,.030,[0,0,-.115],brass,34)
      m.ball([.205,.205,.07],[0,0,-.085],{tint:0xfff0c8,finish:'lamp'}).bar(.045,[0,0,.12],[-s*.16,-.05,.32],{tint:paints.iron,finish:'iron'})
      m.add(new T.SphereGeometry(.262,24,10,0,Math.PI*2,0,Math.PI*.36),{...red,turn:[-.55,0,0],at:[0,.0,-.01]})
      m.done('Eye',e);this.eyes.push(e)
      yield
    }
    // The tail, the back fin and the two at the sides: red leather between brass bones.
    const web=(into:T.Object3D,name:string,ribs:readonly (readonly [V,V])[],thick=.022)=>{
      const m=new Make(of), n=ribs.length
      const at=(u:number,v:number):V=>{const f=u*(n-1), i=Math.min(n-2,Math.floor(f)), k=f-i, a=ribs[i], b=ribs[i+1], sag=1-.13*Math.sin(Math.PI*k)*v;return [0,1,2].map(j=>mix(mix(a[0][j],a[1][j],v*sag),mix(b[0][j],b[1][j],v*sag),k)) as unknown as V}
      m.sheet((n-1)*6,8,at,{tint:paints.red,finish:{rough:.42,metal:0,worn:.2}});m.sheet((n-1)*6,8,at,{tint:paints.red,finish:{rough:.42,metal:0,worn:.2}},true)
      for(const [a,b] of ribs) {m.bar(thick,a,b,brass,thick*.55,8);m.ball(thick*1.3,b,brass,8)}
      return m.done(name,into)
    }
    this.tail=empty('Tail',body,0,.07,2.10)
    web(this.tail,'Tail fin',[[[0,.16,0],[0,.86,.52]],[[0,.10,.02],[0,.52,.78]],[[0,.03,.04],[0,.17,.84]],[[0,-.03,.04],[0,-.17,.84]],[[0,-.10,.02],[0,-.52,.78]],[[0,-.16,0],[0,-.80,.50]]])
    const knob=new Make(of);knob.ball([.17,.25,.12],[0,0,0],brass);knob.done('Tail joint',this.tail)
    yield
    for(const s of [-1,1] as const) {
      const f=empty('Side fin',body,s*1.20,-.16,.10);this.fins.push(f)
      web(f,'Side fin',[[[0,0,-.20],[s*.58,-.02,-.12]],[[0,0,-.08],[s*.74,-.05,.14]],[[0,0,.05],[s*.70,-.07,.40]],[[0,0,.18],[s*.46,-.07,.58]]])
      const j=new Make(of);j.ball([.10,.11,.26],[0,0,0],brass);j.done('Fin joint',f)
      // A screw in a red ring under each.
      const d=empty('Screw',body,s*1.06,-.50,1.02), h=new Make(of)
      h.turned([[.30,-.16],[.335,-.17],[.36,-.06],[.355,.08],[.32,.17],[.295,.16],[.30,0],[.30,-.16]],{...red,turn:[Math.PI/2,0,0]},34).ring(.338,.018,[0,0,-.165],brass,34).ball([.075,.075,.14],[0,0,.02],brass)
      for(let i=0;i<3;i++) {const a=i*Math.PI*2/3+.5;h.bar(.018,[0,0,.10],[Math.cos(a)*.31,Math.sin(a)*.31,.10],steel)}
      h.bar(.07,[0,0,0],[-s*.36,.14,-.06],{tint:paints.iron,finish:'iron'},.09);h.done('Screw ring',d)
      const blades=empty('Blades',d,0,0,-.03), b=new Make(of)
      for(let i=0;i<4;i++) {const a=i*Math.PI/2;b.sheet(5,6,(u,v)=>{const r=.05+.225*v, w=(u-.5)*.17*(1-.3*v)*(.6+.6*v), t=.75-.35*v;return [Math.cos(a)*r-Math.sin(a)*w*Math.cos(t),Math.sin(a)*r+Math.cos(a)*w*Math.cos(t),w*Math.sin(t)]},brass);b.sheet(5,6,(u,v)=>{const r=.05+.225*v, w=(u-.5)*.17*(1-.3*v)*(.6+.6*v), t=.75-.35*v;return [Math.cos(a)*r-Math.sin(a)*w*Math.cos(t),Math.sin(a)*r+Math.cos(a)*w*Math.cos(t),w*Math.sin(t)+.004]},brass,true)}
      b.done('Blades',blades);this.props.push(blades)
      yield
    }
    // The cup under her belly.
    const cup=new Make(of);cup.turned([[.10,.10],[.16,.0],[.30,-.09],[.50,-.17],[.56,-.20],[.54,-.23],[.46,-.20],[.26,-.13],[0,-.10]],{tint:0xe8d8c0,finish:{rough:.5,metal:0}},40).ring(.52,.03,[0,-.205,0],{...rubber,turn:[Math.PI/2,0,0]},40)
    for(let i=0;i<12;i++) {const a=i/12*Math.PI*2;cup.ball([.05,.03,.09],[Math.cos(a)*.38,-.16,Math.sin(a)*.38],{tint:0xf4a98a,finish:'skin',turn:[0,-a+Math.PI/2,0]},8)}
    cup.bar(.12,[0,.02,0],[0,.32,0],steel);cup.done('Cup',body).position.set(0,-1.02,-.05)
    yield
    // Two rails over the stern, for the sledge.
    this.cradle=empty('Cradle',body,0,1.06,1.62)
    const rails=new Make(of);for(const s of [-1,1]) {rails.bar(.026,[s*.33,1.034,.98],[s*.33,1.034,2.30],steel);for(const z of [1.10,1.60,2.10]) {const f=flank(z,Math.min(curve(1,z)+curve(3,z)*.8,.9),s as 1|-1,-.02);rails.bar(.022,[s*.33,1.03,z],[Math.sign(f[0])*Math.min(.33,Math.abs(f[0])),f[1],z],steel)}}
    for(const z of [1.10,2.10])rails.bar(.018,[-.33,1.034,z],[.33,1.034,z],steel);rails.done('Rails',body)
    yield
    // Inside: a red bench, a wheel, a desk full of little lights.
    const cabin=new Make(of)
    cabin.box([1.52,.14,.52],[0,.50,-.30],{tint:0x9a1b20,finish:{rough:.45,metal:0}},.06).box([1.60,.52,.13],[0,.80,-.02],{tint:0x9a1b20,finish:{rough:.45,metal:0},turn:[.14,0,0]},.06)
    for(let i=0;i<9;i++)cabin.ball(.020,[-.68+i*.17,.90,-.10],brass,8)
    cabin.sheet(18,5,(u,v)=>{const a=mix(-1.02,1.02,u);return [Math.sin(a)*(1.02-.16*v),.40+.20*v,globe.z-Math.cos(a)*(1.02-.20*v)+.02]},{tint:0x5a3a20,finish:'wood'},true)
    const lights=[0x6affc8,0xffc24a,0xff5a4a,0x6ac8ff,0xfff0c8,0x9aff6a]
    for(let i=0;i<11;i++) {const a=mix(-.86,.86,i/10), r=.93;cabin.ball(i%3?.022:.052,[Math.sin(a)*r,.52+(i%2)*.035,globe.z-Math.cos(a)*r+.03],{tint:lights[i%6],finish:'glow'},10);if(i%3===0)cabin.ring(.058,.012,[Math.sin(a)*r,.52+(i%2)*.035,globe.z-Math.cos(a)*r+.035],{...brass,turn:[-.5,-a,0]},18)}
    cabin.bar(.022,[.20,.38,-.98],[.22,.76,-.70],steel).ball(.05,[.22,.78,-.69],{tint:paints.red,finish:'enamel'}).bar(.022,[.50,.38,-.96],[.50,.74,-.68],steel).ball(.05,[.50,.76,-.67],{tint:paints.yellow,finish:'enamel'}).bar(.03,[-.40,.40,-.98],[-.40,.79+high,-.71],steel)
    // A cushion for the boy, so that his head is as high in the globe as his grandfather's and seen from every side.
    cabin.box([.50,high,.44],[-.40,.57+high/2,-.33],{tint:0xc4532f,finish:'cloth'},.05)
    cabin.done('Cabin',body)
    yield
    this.wheel=empty('Wheel',body,-.40,.80+high,-.70);this.wheel.rotation.x=-.62
    const wh=new Make(of);wh.ring(.155,.020,[0,0,0],{tint:0x8a5a2c,finish:'wood'},30).ball(.035,[0,0,0],brass);for(let i=0;i<6;i++) {const a=i*Math.PI/3;wh.bar(.011,[0,0,0],[Math.cos(a)*.21,Math.sin(a)*.21,0],brass,.014,8)}
    wh.done('Wheel',this.wheel)
    yield
    // Glass, last of all.
    const glass=soak(new T.MeshStandardMaterial({name:'Globe',color:0xcfeef2,roughness:.04,transparent:true,depthWrite:false}),{key:'globe-2',code:/* glsl */`
      { float rim = pow(1. - abs(dot(subN,subV)),3.); vec3 r = reflect(-subV,subN); float sky = pow(max(0.,r.y),5.);
        float win = smoothstep(.90,.93,dot(r,normalize(vec3(-.45,.72,.40))))*.8 + smoothstep(.975,.982,dot(r,normalize(vec3(.62,.60,.2))))*.6;
        subOwn += (vec3(.32,.55,.58)*rim*.6 + vec3(.55,.75,.78)*sky*.16 + vec3(1.)*win*.34)*mix(.55,1.,subSea.x); diffuseColor.a = clamp(.045 + rim*.62 + sky*.10 + win*.34,0.,.9); }`})
    const shell=new T.Mesh(new T.SphereGeometry(globe.r,56,36,0,Math.PI*2,0,Math.PI*.5+.19),glass);shell.position.set(globe.x,globe.y,globe.z);shell.rotation.x=tilt;shell.name='Globe';shell.renderOrder=6;shell.castShadow=false
    body.add(shell)
    // The two of them.
    this.pair=makeHeroes(suit)
    yield
    this.seatAron=empty('Aron sits',body,-.40,.10+high,-.36);this.seatAfi=empty('Afi sits',body,.36,.10,-.30)
    this.seatAron.add(this.pair.aron.rig);this.seatAfi.add(this.pair.joi.rig)
    for(const h of [this.pair.aron,this.pair.joi]) {h.rig.position.set(0,0,0);h.rig.rotation.set(0,Math.PI,0)}
    this.pair.root.removeFromParent()
    yield
    soakAll(this.seatAron);soakAll(this.seatAfi)
    // Beams one can see, in the water alone: in the air of a clear night a lamp is seen on what it lights.
    const cone=new T.CylinderGeometry(.20,3.9,15,40,12,true).translate(0,-7.5,0).rotateX(Math.PI/2)
    const air=new T.ShaderMaterial({name:'Beam under water',transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,uniforms:{subSea:subLight.subSea,shine:this.shine,tone:{value:new T.Color(1,.90,.66)},time:{value:0}},
      vertexShader:'varying vec3 n, e; varying float along; varying vec3 o; void main() { vec4 p = modelViewMatrix*vec4(position,1.); n = normalize(normalMatrix*normal); e = -p.xyz; along = -position.z/15.; o = position; gl_Position = projectionMatrix*p; }',
      fragmentShader:'uniform vec4 subSea; uniform float shine; uniform vec3 tone; varying vec3 n, e; varying float along; varying vec3 o; void main() { float f = abs(dot(normalize(n),normalize(e))); float a = pow(f,1.35)*pow(max(0.,1. - along),1.9)*smoothstep(0.,.03,along)*smoothstep(.4,3.,length(e)); gl_FragColor = vec4(tone*a*.24*shine*subSea.x,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n gl_FragColor.a = 0.; }'})
    for(const e of this.eyes) {const c=new T.Mesh(cone,air);c.name='Beam';c.castShadow=false;c.renderOrder=5;c.position.z=-.12;e.add(c)}
    this.sit(0,{speed:0,turn:0,climb:0})
  }
  /** Lights that this boat brings, once a frame, after lampsOut(). */
  light(power=1,near=1) {
    const k=this.lit*power
    this.body.updateWorldMatrix(true,false)
    for(const e of this.eyes) {
      e.updateWorldMatrix(true,false)
      beam(v0.setFromMatrixPosition(e.matrixWorld),v1.set(0,0,-1).transformDirection(e.matrixWorld),.32,32,0xffe9bf,15*k)
    }
    this.body.localToWorld(v0.set(0,1.05,-1.0))
    bulb(v0.x,v0.y,v0.z,3.2,0xffc98a,1.3)
    // And a light that goes with her, over her shoulder, so that yellow stays yellow in blue water.
    this.body.localToWorld(v0.set(1.6,4.2,3.6));bulb(v0.x,v0.y,v0.z,11,0xfff0dc,13*near)
  }
  update(dt:number,s:BoatState) {
    this.t+=dt
    const {t}=this, wag=this.tailLag.step(dt,-s.turn*.55)
    this.lit=ease(this.lit,this.lamps,9,dt)
    this.stuff.glow.value=.35+.65*this.lit
    this.shine.value=this.lit*this.lamps
    const v=Math.abs(s.speed)
    this.tail.rotation.y=wag+.16*Math.sin(t*(2.2+v*.9))*Math.min(1,.25+v*.12)
    this.fins.forEach((f,i)=>{const m=i?1:-1;f.rotation.set(-s.climb*.55+m*s.turn*.25,0,m*(-.16+.12*Math.sin(t*1.9)+.10*Math.sin(t*(2+v*.6))))})
    this.spun+=dt*(1.2+s.speed*5.5)
    this.props.forEach((p,i)=>{p.rotation.z=(i?1:-1)*this.spun})
    for(const [i,e] of this.eyes.entries()) {const m=i?1:-1;e.rotation.y=ease(e.rotation.y,-m*.10-s.turn*.22+this.lampTurn.x,6,dt);e.rotation.x=ease(e.rotation.x,-.10+s.climb*.16+this.lampTurn.y,6,dt)}
    this.wheel.rotation.z=ease(this.wheel.rotation.z,-s.turn*1.9,8,dt)
    if(this.manned)this.sit(dt,s)
  }
  private leaning=0
  private sit(dt:number,s:BoatState) {
    const {t}=this, lean=this.leaning=ease(this.leaning,s.turn,5,dt)
    for(const hero of [this.pair.aron,this.pair.joi] as Hero[]) {
      const kid=hero.who==='aron', p=heroPose(hero.who,[{who:hero.who,do:'sit',t:-9}],t,undefined,Infinity,{seat:47})
      p.sway+=-lean*(kid?.26:.18);p.roll+=lean*.10;p.yaw+=-lean*.30;p.pitch-=.06;p.lean+=kid?.12:.06;p.face='smile'
      // He steers and his grandfather minds the levers.
      for(const i of [0,1]) {const m=i?1:-1;p.hands[i].layers.push({shape:kid?fist(m*14,-7+m*lean*8,30):fist(m*14,-17,36,.5),w:1});p.hands[i].curl=[.8,1,1,1,1]}
      hero.apply(p)
    }
  }
}

let label:T.CanvasTexture|undefined
function nameOn(side:1|-1) {
  if(!label) {
    const canvas=document.createElement('canvas'), c=canvas.getContext('2d')!;canvas.width=1024;canvas.height=192
    c.font='italic 800 132px "Barlow Condensed", "Arial Narrow", sans-serif';c.textAlign='center';c.textBaseline='middle';c.lineJoin='round'
    c.lineWidth=20;c.strokeStyle='#7d0d14';c.strokeText('Rauðmaginn',512,100);c.fillStyle='#fff6e0';c.fillText('Rauðmaginn',512,100)
    label=new T.CanvasTexture(canvas);label.colorSpace=T.SRGBColorSpace;label.anisotropy=8;label.name='Name of the submarine'
  }
  const n=20, at:number[]=[], uv:number[]=[], index:number[]=[]
  for(let i=0;i<=n;i++)for(let j=0;j<=4;j++) {const u=i/n, v=j/4, z=mix(-.30,1.28,side>0?1-u:u);at.push(...flank(z,mix(-.255,-.02,v)+.02,side,.012));uv.push(u,v)}
  for(let i=0;i<n;i++)for(let j=0;j<4;j++) {const a=i*5+j;index.push(a,a+5,a+1,a+1,a+5,a+6)}
  const g=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(at,3)).setAttribute('uv',new T.Float32BufferAttribute(uv,2)).setIndex(index)
  g.computeBoundingSphere()
  const nn=new Float32Array(at.length);for(let i=0;i<nn.length;i+=3) {nn[i]=side*.98;nn[i+1]=.12}
  g.setAttribute('normal',new T.BufferAttribute(nn,3))
  const mesh=new T.Mesh(g,soak(new T.MeshStandardMaterial({name:'Name of the submarine',map:label,transparent:true,roughness:.3,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}),{key:'label'}))
  mesh.name='Name of the submarine';mesh.castShadow=false;mesh.renderOrder=1
  return mesh
}
