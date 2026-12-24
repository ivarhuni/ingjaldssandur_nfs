import * as T from 'three'
import { drivers, type DriverId } from '../driver-roster'
import { fastNormals } from '../fast-normals'
import type { Car, Vehicle } from '../types'
import { Arms, type Suit } from './arms'
import { Bench, silvered } from './bench'
import { revBand } from './dials'
import { Holder, slideBand } from './fittings'
import { Cluster } from './instruments'
import { Body, type Interior } from './interior'
import { inFront } from './material'
import { liveMirrors, RearView } from './mirror'
import type { Seat } from './road'
import { alloy, cloth, ease, gloss, lamp, mix, outdoors, shell, soft, through, Trim, type P, type Pane } from './trim'

// What a rider sees: the clip-on bars with both gloves on the grips, the dash
// behind the screen, two mirrors on their stalks and the edge of the helmet.
// Everything is in the open, so sun and sky reach all of it.

const turn=(x:number,y:number,z:number,at:P=[0,0,0]) => new T.Matrix4().makeRotationFromEuler(new T.Euler(x,y,z,'YXZ')).setPosition(...at)
const lacquer=outdoors(0x15181d,.34), rubber=outdoors(0x111214,.86), steel=outdoors(0xc2c9d1,.24,1), gold=outdoors(0xd9a441,.28,1)

/**
 * The bars and all that turns with them. X runs along the bars to the right,
 * Y forward, Z up the steering head.
 */
function bars(t:Trim, half:number) {
  for (const s of [-1,1]) {
    const line=through([[s*.105,.020,-.012],[s*.170,.004,-.004],[s*.235,0,0],[s*half,0,0]])
    t.tube(lacquer,line,.0112,16,12,[0,0,1])
    // The grip: rubber with rings, a flange inside and a turned weight outside.
    t.tube(rubber,k=>[s*mix(half-.128,half,k),0,0],(k)=>{ const r=.0162+.0007*Math.sin(k*150); return [r,r] },72,16,[0,0,1])
    t.tube(rubber,k=>[s*mix(half-.133,half-.128,k),0,0],.0222,2,20,[0,0,1])
    t.tube(steel,k=>[s*mix(half,half+.030,k),0,0],(k)=>{ const r=.0165-.0035*Math.abs(k-.5); return [r,r] },8,18,[0,0,1])
    // The lever, thin and curved, on its perch.
    const lever=through([[s*(half-.178),.034,.004],[s*(half-.120),.058,.002],[s*(half-.050),.060,-.002],[s*(half+.012),.045,-.004]])
    t.tube(steel,lever,(k)=>[mix(.0068,.0058,k)+.0036*ease(.94,1,k),mix(.0042,.0036,k)+.0030*ease(.94,1,k)],26,10,[0,0,1])
    t.block(lacquer,[s*(half-.182),.020,.004],[.036,.046,.024],.006)
    // Switches beside the thumb.
    t.block(lacquer,[s*(half-.155),-.004,.004],[.038,.040,.046],.008)
    t.block(lamp(s>0 ? 0xff3424 : 0xffb02e,.5),[s*(half-.155),-.0245,.012],[.016,.005,.009],.002)
    t.block(outdoors(0x3a3f47,.5),[s*(half-.155),-.0250,-.006],[.020,.006,.008],.002)
    // Hose and cable swing forward to the headstock.
    t.tube(rubber,through([[s*(half-.182),.036,.012],[s*(half-.190),.082,.004],[s*.120,.108,-.038],[s*.055,.092,-.098]]),.0042,24,8,[0,0,1])
    t.tube(rubber,through([[s*(half-.160),.018,-.010],[s*(half-.176),.064,-.012],[s*.128,.086,-.050],[s*.070,.074,-.105]]),.0050,24,8,[0,0,1])
    // The fork cap with its slotted adjuster.
    t.turn(turn(0,0,0,[s*.105,.020,-.016]),32,[[-.03,.030],[.006,.030,gold],[.010,.025,gold],[.011,.015,gold],[.016,.0135,steel],[.018,.010,steel],[.018,0,steel]])
  }
  // The brake's reservoir, half full.
  t.turn(turn(0,0,0,[half-.182,.044,.020]),28,[[0,.0175],[.020,.0185,outdoors(0xe6b25a,.2)],[.026,.0195,lacquer],[.031,.0175,lacquer],[.031,0,lacquer]])
  // Top yoke: a cast plate with a polished edge and the big nut in the middle.
  t.plate(outdoors(0xb4bcc4,.40,.72),turn(0,0,0,[0,.004,-.022]),[[-.142,-.012],[-.085,-.040],[.085,-.040],[.142,-.012],[.142,.034],[.050,.052],[-.050,.052],[-.142,.034]],.020,.004)
  t.turn(turn(0,0,0,[0,.002,-.012]),6,[[0,.020],[.012,.020,gold],[.015,.016,gold],[.015,0,gold]])
}

/** The dash on its bracket and what is left of the fairing's inside. Drawn in the frame of the display: X right, Y up, Z to the rider. */
function dash(t:Trim) {
  t.block(outdoors(0x0d0f12,.4),[0,0,-.012],[.226,.098,.024],.014)
  t.block(gloss(0x040506),[0,.001,.0008],[.212,.084,.002],.001)
  t.block(outdoors(0x1a1d22,.6),[0,-.066,-.030],[.150,.045,.030],.010)
  for (const s of [-1,1]) {
    for (const y of [-.018,0,.018]) t.block(lamp(s<0 ? 0x35d07a : 0xffa628,.35),[s*.1095,y,.0006],[.004,.008,.002],.001)
    t.tube(lacquer,through([[s*.09,-.05,-.03],[s*.13,-.09,-.07],[s*.17,-.12,-.13]]),.009,12,10,[0,0,1])
  }
}

/** The rim of the helmet's opening. It only shows in the corners of the picture, whatever the picture's shape. */
function helmet(bench:Bench) {
  const g=new T.BufferGeometry(), at:number[]=[], ids:number[]=[], n=64
  for (let i=0;i<n;i++) {
    const a=i/n*2*Math.PI, c=Math.cos(a), s=Math.sin(a), k=1/Math.pow(c**4+s**4,1/4), j=(i+1)%n
    at.push(c*k*.84,s*k*.84,0,c*k*1.7,s*k*1.7,0)
    ids.push(2*i,2*i+1,2*j,2*j,2*i+1,2*j+1)
  }
  g.setAttribute('position',new T.Float32BufferAttribute(at,3))
  g.setIndex(ids)
  const rim=new T.Mesh(bench.own(g),bench.own(new T.ShaderMaterial({
    name:'Helmet rim',transparent:true,premultipliedAlpha:true,depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 at; void main() { at=position.xy; gl_Position=vec4(at,0.,1.); }',
    fragmentShader:`varying vec2 at;
      void main() {
        // Out of focus: it stands two centimetres from the eye.
        vec2 p=abs(at+vec2(0.,at.y<0. ? -.03 : .04));
        float a=.97*smoothstep(1.03,1.27,pow(pow(p.x,3.)+pow(p.y,3.),1./3.));
        gl_FragColor=vec4(vec3(.0035,.0036,.0040)*a,a);
      }`,
  })))
  rim.name='Helmet rim'
  rim.frustumCulled=false
  rim.renderOrder=62
  bench.root.add(rim)
}

export function bikeInterior(car:Car, vehicle:Vehicle, alone:boolean, person?:DriverId):Interior|undefined {
  if (car.id!=='motorbike') return
  const frame=vehicle.lamps.frame, tilt=1.12, half=.345
  const seat:Seat={ eye:new T.Vector3(0,1.455,.135), wheel:new T.Vector3(0,1.052,-.318), tilt, rim:half }
  // Four walls of open air: the whole sky lights the rider.
  const wall=(at:(u:number,v:number)=>P):Pane=>[at(0,0),at(1,0),at(1,1),at(0,1)]
  const open=[wall((u,v)=>[mix(-3,3,u),mix(.2,4,v),-3]),wall((u,v)=>[mix(-3,3,u),mix(.2,4,v),3]),wall((u,v)=>[-3,mix(.2,4,v),mix(-3,3,u)]),wall((u,v)=>[3,mix(.2,4,v),mix(-3,3,u)]),wall((u,v)=>[mix(-3,3,u),4,mix(-3,3,v)])]
  const bench=new Bench(open,new T.Vector3(0,1.4,0)), {root,light}=bench, paint=new T.Color(car.paint)
  const rake=new T.Matrix4().makeRotationX(-tilt).setPosition(seat.wheel), post=new T.Group(), wheel=new T.Group()
  rake.decompose(post.position,post.quaternion,post.scale)
  root.add(post)
  post.add(wheel)
  bench.add('Handlebars',t=>bars(t,half),wheel,'moving')
  const mount=new T.Group()
  mount.position.set(0,1.118,-.455)
  mount.rotation.x=-.62
  root.add(mount)
  bench.add('Dash',dash,mount)
  const cluster=bench.own(new Cluster('#ff4a2a',light)), dials=bench.face(cluster.texture,.206,.0773,mount)
  dials.position.set(0,.001,.0022)
  bench.glass(.206,.0773,mount).position.z=.0040
  bench.add('Bands of light',t=>{
    revBand(t,q=>[mix(-.088,.088,q),.0535,.0005],[0,0,1],12,.0068)
    slideBand(t,q=>[mix(-.100,.100,q),-.0555,.001],[0,0,1],26,.0055)
  },mount)
  // The cup with what one holds is clamped to the middle of the yoke.
  const cup=new T.Group()
  cup.position.set(0,-.006,.006)
  cup.rotation.x=Math.PI/2
  wheel.add(cup)
  const holder=new Holder(bench,[0,0,0],.088,1,0,cup)
  light.lamps.value[0].set(0,1.13,-.43,.016)
  light.tints.value[0].set('#ff9a6a')
  helmet(bench)
  // A clear screen instead of the smoked one: the road shines through.
  const screen=new T.BufferGeometry(), at:number[]=[], ids:number[]=[], nu=18, nv=8
  for (let j=0;j<=nv;j++) for (let i=0;i<=nu;i++) { const x=2*i/nu-1, v=j/nv; at.push(x*(.168-.035*v),.904+v*.25-.092*x*x,-.806+.25*v*v+.097*x*x) }
  for (let j=0;j<nv;j++) for (let i=0;i<nu;i++) { const a=j*(nu+1)+i; ids.push(a,a+1,a+nu+1,a+1,a+nu+2,a+nu+1) }
  screen.setAttribute('position',new T.Float32BufferAttribute(at,3))
  screen.setIndex(ids)
  fastNormals(screen)
  const smoke=new T.Mesh(bench.own(screen),bench.own(inFront(new T.MeshStandardMaterial({name:'Clear screen',color:0x24303a,transparent:true,opacity:.30,roughness:.06,metalness:.2,envMapIntensity:1.2,side:T.DoubleSide,depthWrite:false}))))
  smoke.renderOrder=59
  root.add(smoke)
  bench.add('Screen edge',t=>{
    const edge=(x:number):P=>[x*.133,1.154-.092*x*x,-.556+.097*x*x]
    t.tube(lacquer,k=>edge(2*k-1),.0045,24,8,[0,0,1])
  },root)
  // The mirrors out on their stalks take the real road behind them.
  const rear=alone && liveMirrors() ? bench.own(new RearView(1.32,.95)) : undefined, silver=rear ? undefined : bench.silver()
  for (const s of [-1,1]) {
    const mirror=new T.Mesh(bench.own(silvered(.066,.036,2.6)),rear?.glass(s<0 ? 'left' : 'right',paint) ?? silver!), hold=new T.Group()
    hold.position.set(s*.372,1.150,-.520)
    hold.rotation.set(-.06,-s*.30,0,'YXZ')
    root.add(hold)
    mirror.position.z=.0135
    hold.add(mirror)
    hold.updateMatrix()
    const foot=new T.Vector3(s*.142,.945,-.612).applyMatrix4(hold.matrix.clone().invert())
    bench.add('Mirror shell',t=>{
      t.sheet(outdoors(paint.getHex(),.24),40,14,(u,v)=>{
        const a=u*2*Math.PI, c=Math.cos(a), q=Math.sin(a), k=1/Math.pow(Math.pow(Math.abs(c),2.6)+Math.pow(Math.abs(q),2.6),1/2.6), e=v*Math.PI/2
        return [c*k*.074*Math.cos(e)**.8,q*k*.043*Math.cos(e)**.8,.014-.044*Math.sin(e)]
      })
      t.sheet(lacquer,40,2,(u,v)=>{
        const a=u*2*Math.PI, c=Math.cos(a), q=Math.sin(a), k=1/Math.pow(Math.pow(Math.abs(c),2.6)+Math.pow(Math.abs(q),2.6),1/2.6)
        return [c*k*mix(.074,.063,v),q*k*mix(.043,.0335,v),.014-.002*v]
      },{to:[0,0,1]})
      t.tube(lacquer,through([[-s*.03,-.02,-.018],[-s*.10,-.055,-.046],[foot.x,foot.y,foot.z]]),(k)=>[mix(.010,.014,k),mix(.0065,.010,k)],20,10,[0,0,1])
    },hold)
  }
  const size=(person ?? drivers.find(d=>d.car===car.id)?.id)==='aron' ? .86 : 1
  // Everybody rides in the leathers one sees from outside.
  const leathers:Suit={sleeve:outdoors(0x343d52,.5),shade:outdoors(0x202638,.55),stripe:outdoors(0xf4efe2,.4),glove:soft(0x202328),back:outdoors(0xe13c28,.4),cuff:cloth(0x24262b)}
  // Left hand: thumb inwards, back of the hand up. The right one mirrors it.
  const grip=(s:number)=>new T.Matrix4().makeBasis(new T.Vector3(0,0,s),new T.Vector3(-s,0,0),new T.Vector3(0,-1,0)).setPosition(s*(half-.066),0,0)
  const arms=new Arms(bench.trim,leathers,{
    shoulders:[new T.Vector3(-.205*size,seat.eye.y-.235,seat.eye.z+.10),new T.Vector3(.205*size,seat.eye.y-.235,seat.eye.z+.10)],
    upper:.30,fore:.262,
  },half,size,[grip(-1),grip(1)])
  // The rider on the picture gets up. The gloves and the old dash are part of the black trim.
  const body=new Body(frame)
  body.hide(frame.getObjectByName('Rider helmet'))
  body.clear(name=>/leathers|armour|Vermilion|Reflective/.test(name) || name==='Privacy glass' ? ()=>true
    : name==='Lower trim' || name==='Clear-coated carbon' || name==='Brushed titanium' || name==='Polished steel' ? (_,y,z)=>y>.925 && z>-.70
    : undefined,true)
  return { bench, seat, column:rake, wheel, lock:[.34,.07], arms, lever:rake.clone().multiply(grip(1)), cluster, holder, rear, alive:[], pitch:.200, fov:62, body }
}
