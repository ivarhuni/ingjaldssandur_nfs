import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { crewHead } from './story-crew'
import { ParametricGeometry } from 'three/addons/geometries/ParametricGeometry.js'
import { addGround } from './body-ground'
import { cars } from './cars'
import { trailMarkings } from './trail-vehicles-graphics'
import { groundTrail } from './ground-trail'
import { snowKeeps } from './snow-press'
import { volumeSky } from './volume-atlas'
import { loft } from './motorbike-loft'
import { gold, sky } from './story-figure'
import { bakedLight } from './coachwork-body'
import { bend, bolts, louvres, rail, strip } from './machine-details'
import { cabGlass } from './machine-finish'
import { Machined, settle } from './machine-parts'
import { Parts, pivot, type Point, dark, ivory, red, rubber, steel, tau, yellow } from './story-machinery-parts'
import type { Tune, VehicleModel } from './types'

const sides=[-1,1]
const cyan=0x45e4ef, ink=0x0b1829, blue=0x0e668a

function runningGear(root:T.Group) {
  const g=new Machined()
  const skis=sides.map(s=>{
    const shoe=new Machined()
    const x=s*.565
    // Spring steel loop, upturned ski tip and a narrow wear runner.
    // A moulded ski with a turned-up nose, two keels, a carbide runner and a loop to lift it by.
    const sole=bend([[-.862,.262],[-.760,.150],[-.640,.060],[-.450,.020],[0,.014],[.360,.016],[.470,.040]],22)
    shoe.profile(red,.160,0,[...sole,...sole.map(([z,y]):[number,number]=>[z+.004,y+.022]).reverse()],.004)
    for(const d of sides)strip(shoe,red,.018,d*.070,sole.slice(1),.050,1)
    strip(shoe,dark,.060,0,sole.slice(4,21),.040,1)
    shoe.bar(steel,.008,[0,.006,-.36],[0,.006,.34],8)
    shoe.pipe(red,.013,[[-.055,.262,-.838],[-.055,.330,-.760],[-.040,.300,-.56],[-.030,.10,-.40]],14)
    shoe.pipe(red,.013,[[.055,.262,-.838],[.055,.330,-.760],[.040,.300,-.56],[.030,.10,-.40]],14)
    shoe.bar(red,.013,[-.055,.318,-.790],[.055,.318,-.790],10)
    // The saddle that holds the spindle, with its bolt and rubber block.
    for(const d of sides)shoe.profile(steel,.010,d*.040,[[-.13,.05],[-.05,.155],[.05,.155],[.15,.05]],.002)
    shoe.box(rubber,[.055,.050,.17],[0,.075,.01],.010)
    shoe.bar(steel,.015,[-.062,.128,0],[.062,.128,0],12)
    shoe.bar(dark,.030,[0,.10,.02],[0,.340,-.042],16)
    g.bar(dark,.040,[x,.250,-.915],[x,.420,-.950],16)
    // Upper and lower wishbones of bent tube, each on two mounts, and the steering rod.
    for(const [z,y] of [[-.60,.385],[-1.12,.400]] as const)g.pipe(steel,.0145,[[x-s*.02,.300,-.915],[s*.40,y-.055,(z-.915)/2],[s*.20,y,z]],10)
    for(const [z,y] of [[-.66,.520],[-1.06,.530]] as const)g.pipe(steel,.012,[[x-s*.02,.400,-.945],[s*.38,y-.055,(z-.945)/2],[s*.20,y,z]],10)
    g.bar(steel,.009,[x-s*.03,.355,-.860],[s*.16,.450,-.780],10)
    g.oval(rubber,[.022,.022,.022],[x-s*.03,.355,-.860])
    const coils:Point[]=[]
    for(let turn=0;turn<=90;turn++){
      const t=turn/90,angle=t*tau*8
      coils.push([s*(.505-.205*t)+.040*Math.cos(angle),.300+.33*t+s*.024*Math.cos(angle),-.91+.044*Math.sin(angle)])
    }
    g.pipe(yellow,.0082,coils,150)
    // The damper inside its spring, with a remote reservoir.
    g.bar(steel,.024,[s*.505,.300,-.91],[s*.390,.485,-.91],18)
    g.bar(0xdce8ef,.013,[s*.400,.470,-.91],[s*.300,.632,-.91],14)
    g.bar(dark,.040,[s*.310,.612,-.91],[s*.298,.632,-.91],20)
    g.bar(yellow,.021,[s*.560,.345,-.955],[s*.480,.470,-.955],16)
    return shoe.finish(pivot(root,'Ski spindle',x,0,-.897),'Loop ski')
  })

  // Both long straight runs and the two drum returns share a continuous
  // arc-length parameter. A cleat touching the snow is stationary in world space.
  const r=.177, y=.202, length=1.256, loop=length*2+tau*r, count=36
  g.profile(rubber,.44,0,[[-.307,.202],[-.284,.292],[-.183,.367],[-.123,.377],[1.133,.377],
    [1.246,.335],[1.312,.202],[1.267,.08],[1.133,.027],[-.123,.027],[-.247,.07]],0)
  for(const s of sides) {
    // Rails with a hyfax shoe, five rollers with rubber rims, and the arms that let the track give.
    g.profile(steel,.022,s*.236,bend([[-.20,.13],[-.05,.075],[.55,.070],[1.12,.075],[1.16,.115],[.55,.115],[-.02,.122],[-.17,.165]],20),.003)
    for(let i=0;i<=4;i++) {
      const z=-.112+i*.306,x=s*.22
      g.bar(rubber,.156,[x,.204,z],[s*.252,.204,z],32)
      g.bar(dark,.126,[s*.250,.204,z],[s*.257,.204,z],30)
      g.bar(red,.092,[s*.255,.204,z],[s*.264,.204,z],28,.080)
      g.bar(steel,.034,[s*.262,.204,z],[s*.280,.204,z],16)
      for(let k=0;k<5;k++) {
        const a=tau*k/5
        g.add(0x141c26,new T.CircleGeometry(.018,12).rotateY(s*Math.PI/2).translate(s*.2648,.204+.060*Math.cos(a),z+.060*Math.sin(a)))
      }
    }
    g.bar(steel,.016,[s*.25,.22,-.093],[s*.237,.474,.348],14)
    g.bar(steel,.016,[s*.25,.22,1.104],[s*.237,.474,.648],14)
    g.bar(dark,.026,[s*.232,.40,.22],[s*.232,.25,.60],18)
    g.bar(0xdce8ef,.014,[s*.232,.25,.60],[s*.232,.19,.75],14)
  }
  g.finish(root,'Track and front suspension')
  // One pitch of the belt: a rod in the rubber, clips for the rollers and three staggered paddles.
  const pitch=new Machined(.4), holder=new T.Group()
  pitch.box(rubber,[.452,.012,.064],[0,.016,0],.004)
  pitch.box(rubber,[.440,.016,.022],[0,.004,0],.005)
  for(const [x,z] of [[-.150,-.010],[0,.012],[.150,-.010]] as const) {
    pitch.box(rubber,[.128,.034,.012],[x,-.010,z],.004)
    for(const d of [-.050,0,.050])pitch.box(rubber,[.010,.028,.030],[x+d,-.006,z],.003)
  }
  for(const s of sides)pitch.box(steel,[.030,.010,.040],[s*.105,.024,0],.003)
  const pad=pitch.finish(holder,'Pitch').geometry
  for(const [name,value] of [['bake',.8],['above',.9]] as const)(pad.attributes[name] as T.BufferAttribute).array.fill(value)
  const cleats=new T.InstancedMesh(pad,pitch.coat(root),count)
  cleats.name='Snow track cleats'
  cleats.instanceMatrix.setUsage(T.DynamicDrawUsage)
  cleats.boundingSphere=new T.Sphere(new T.Vector3(0,.21,.5),1)
  root.add(cleats)
  const transform=new T.Matrix4()
  function pose(distance:number,steer:number){
    for(const ski of skis)ski.rotation.y=-steer*.34
    for(let i=0;i<count;i++){
      const u=T.MathUtils.euclideanModulo(distance+i*loop/count,loop)
      const top=u>=loop/2
      const t=top?u-loop/2:u
      const a=Math.max(0,t-length)/r
      const along=t<=length?t:length+Math.sin(a)*r
      const h=Math.cos(a)*r
      transform.makeRotationX(top?Math.PI-a:-a).setPosition(0,y+(top?h:-h),-.123+(top?length-along:along))
      cleats.setMatrixAt(i,transform)
    }
    cleats.instanceMatrix.needsUpdate=true
  }
  return pose
}

// The shell wraps behind the head. A dark seal and two blue
// reflections curve around a clear opening above the chin guard.
function eyePort(h:Parts,child:boolean) {
  const pi=Math.PI
  const cap=(start:number,end:number,phi=0,width=tau)=>
    h.add(child?yellow:ivory,new T.SphereGeometry(1,20,4,phi,width,start,end-start).scale(.177,.18,.19))
  h.add(ink,new T.SphereGeometry(1,10,6).scale(.171,.17,.145).translate(0,0,.011))
  // A short crop between the helmet and upturned collar
  // catches a little warm light around the sides in chase view.
  const nape=new ParametricGeometry((u,v,p)=>{
    const a=(.5-u)*2.34
    p.set(.154*Math.sin(a),-.097-(.027+.0015*Math.sin(71*u))*v-.018*a*a,.026+.138*Math.cos(a))
  },24,3)
  h.add(child?0xe6bd74:0x4b3023,nape)
  const tint=nape.attributes.color,glint=new T.Color(child?0xffe7af:0x93664a)
  for(let i=0;i<tint.count;i++){
    const strand=i%25,side=Math.abs(strand-12)/12
    const light=(.62+.38*Math.sin(strand*2.41+side*4))*(.12+side*.32)*(1-Math.floor(i/25)*.25)
    tint.setXYZ(i,tint.getX(i)+light*glint.r,tint.getY(i)+light*glint.g,tint.getZ(i)+light*glint.b)
  }
  cap(0,1.16)
  cap(1.16,1.92,-.05,pi+.1)
  cap(1.92,pi)
  const rim=(lo:number,hi:number,from:number,to:number,steps:number)=>{
    h.add(ink,new T.SphereGeometry(1,steps,1,from,to-from,lo,hi-lo)
      .scale(.189,.193,.217).translate(0,0,-.004))
  }
  const left=pi*1.5-.77,right=pi*1.5+.77
  rim(1.075,1.255,pi-.18,tau+.18,28)
  h.add(0x347790,new T.SphereGeometry(1,20,1,left-.028,right-left+.056,1.17,.041)
    .scale(.193,.196,.223).translate(0,0,-.005))
  rim(1.84,2.015,pi-.18,tau+.18,28)
  rim(1.255,1.84,pi-.18,left,10)
  rim(1.255,1.84,right,tau+.18,10)
  for(const start of [pi-.101,right+.02])
    h.add(0x347790,new T.SphereGeometry(1,10,4,start,.87,1.18,.664)
      .scale(.193,.196,.223).translate(0,0,-.005))
}

function seatDriver(shell:T.Mesh<T.BufferGeometry,T.Material>,child:boolean) {
  // The same face as the cockpit, fitted in centimetres beneath the
  // helmet. Filter out the hidden crown and jaw, keeping the temples.
  const head=crewHead(shell.material,child)
  const fit=child?.91:1
  head.translate(0,-13,0).rotateY(Math.PI).scale(.0106*fit,.0102*fit,.0105*fit).translate(0,.007,-.045)
  const {position:p,color}=head.attributes
  const index=head.index!,visible:number[]=[]
  for(let i=0;i<index.count;i+=3) {
    const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2)
    if(Math.min(p.getY(a),p.getY(b),p.getY(c))>.073 ||
       Math.max(p.getY(a),p.getY(b),p.getY(c))<-.055 ||
       Math.min(p.getZ(a),p.getZ(b),p.getZ(c))>-.08) continue
    visible.push(a,b,c)
  }
  head.setIndex(visible)
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const radius=Math.max(1,Math.hypot(x/.177,y/.18,z/.213))
    p.setXYZ(i,x/radius,y/radius,z/radius)
    // The tinted visor darkens hair and eyebrows without washing the
    // brown tones out to blue-grey in shadow.
    color.setXYZ(i,.84*color.getX(i),.88*color.getY(i),.92*color.getZ(i))
  }
  shell.geometry=mergeGeometries([shell.geometry.deleteAttribute('uv'),head])
}

// Each rider has an independent neck pivot. The child's footrests and handles
// sit higher and further back than the driver's running boards and bars.
function rider(frame:T.Group,child:boolean) {
  const coat=child?blue:red,trim=child?yellow:ivory
  const y=child?.913:.791,z=child?.756:.189
  const body=pivot(frame,child?'Aron Máni':'Jói',0,y,z)
  // Aron's suit is a little bigger than his first one. His boots and
  // gloves stay on the same footrests and grab handles.
  const k=child?.74:1, anchor=child?.695/k:1
  body.scale.setScalar(k)
  const g=new Parts()
  g.oval(ink,[.213,.147,.176],[0,.074,.028])
  const jacket:[Point,Point,number]=[[child?.214:.228,.35,child?.168:.176],[0,.362,-.046],-.19]
  g.oval(coat,...jacket)
  // Aron's knitted yoke goes over his winter suit too, so afi can follow it from behind.
  if(child)g.yoke(sky,gold,ink,jacket[0],jacket[1],.86,1.2,12,jacket[2])
  const slim=child?.87:1
  g.oval(dark,[.189,.084,.165],[0,.146,.014],-.12)
  g.oval(trim,[.214,.052,.164],[0,.23,-.008],-.16)
  g.oval(ink,[.164,.086,.139],[0,.619,-.11])
  for(const s of sides) {
    // Rear reflective chevrons follow the volume of the insulated jacket.
    if(!child)g.pipe(trim,.019,[[s*.2,.545,-.014],[s*.121,.509,.045],[0,.448,.107]])
    g.pipe(child?ivory:dark,.012,[[s*.18,.488,.002],[s*.11,.458,.062],[0,.399,.119]])
    const knee:Point=[s*(child?.409*anchor:.303),-.027*anchor,-.337*anchor]
    const boot:Point=[s*(child?.457*anchor:.341),child?-.463*anchor:-.388,child?-.233*anchor:-.274]
    g.bar(dark,.117,[s*.122,.076,0],knee,13,.101)
    g.oval(ink,[.109,.121,.109],knee)
    g.bar(dark,.101,knee,boot,12,.082)
    g.oval(ink,[.098,.086,.173],[boot[0],boot[1],boot[2]-.061])
    g.oval(steel,[.092,.03,.152],[boot[0],boot[1]-.057,boot[2]-.061])
    const shoulder:Point=[s*.178,.515,-.092]
    const elbow:Point=[s*(child?.32:.334),.345,-.166]
    const hand:Point=child?[s*.38*anchor,.29*anchor,-.443*anchor]:[s*.359,.312,-.616]
    g.oval(coat,[.111*slim,.117*slim,.127*slim],shoulder)
    g.bar(coat,.108*slim,shoulder,elbow,12,.09*slim)
    g.oval(coat,[.094*slim,.092*slim,.098*slim],elbow)
    g.bar(coat,.092*slim,elbow,hand,12,.068*slim)
    g.bar(trim,.091*slim+.002,elbow,[elbow[0],elbow[1]-.015,elbow[2]-.082],12,.09*slim+.002)
    g.oval(ink,[.075,.073,.091],hand)
    g.oval(trim,[.069,.046,.061],[hand[0],hand[1]+.036,hand[2]])
  }
  g.finish(body,'Winter suit')
  const helmet=pivot(body,'Snow helmet',0,.794,-.148)
  // A junior helmet is proportionally larger than an adult's. It keeps
  // its size in the world on the bigger suit.
  if(child)helmet.scale.setScalar(1.14)
  const h=new Parts()
  eyePort(h,child)
  // Keep the full outline, with fewer rings across the thin peak and guard.
  const pad=(tint:number,size:Point,center:Point,pitch=0)=>
    h.add(tint,new T.SphereGeometry(1,16,8).scale(...size).rotateX(pitch).translate(...center))
  pad(ink,[.169,.074,.18],[0,-.103,-.026])
  pad(child?yellow:red,[.166,.053,.191],[0,-.122,-.041])
  pad(ink,[.167,.018,.114],[0,.102,-.115],-.08)
  pad(child?yellow:red,[.164,.016,.114],[0,.115,-.118],-.08)
  for(const s of sides) {
    h.bar(steel,.027,[s*.183,0,.012],[s*.2,0,.012],10)
    h.pipe(child?ivory:red,.017,[[s*.119,-.068,.126],[s*.073,.025,.168],[s*.037,.137,.117],[s*.025,.164,.014]])
  }
  h.box(ink,[.105,.022,.015],[0,-.031,.184],.006)
  const shell=h.finish(helmet,'Helmet shell',new T.MeshStandardMaterial({vertexColors:true,metalness:.25,roughness:.22}))
  seatDriver(shell,child)
  return helmet
}

export type DriverHero=()=> 'joi'|'aron'

// The two seats use the same anchors on both ATVs and the snowmobile. A seat
// swap moves the existing rigs, leaving the group's cinematic visibility alone.
export function tandem(frame:T.Group,driverHero?:DriverHero) {
  const adult=rider(frame,false),junior=rider(frame,true)
  const joi=adult.parent!,aron=junior.parent!
  const passenger=new Machined()
  passenger.box(ink,[.345,.198,.337],[0,.867,.089],.046)
  for(const s of sides) {
    passenger.box(steel,[.176,.044,.245],[s*.316,.59,-.125],.017)
    passenger.bar(dark,.022,[s*.256,.553,-.152],[s*.213,.308,-.144])
    passenger.pipe(steel,.022,[[s*.147,1.103,-.456],[s*.168,1.195,-.249],[s*.331,1.19,-.213]])
    passenger.bar(ink,.032,[s*.205,1.195,-.217],[s*.311,1.193,-.217])
    passenger.pipe(dark,.026,[[s*.265,1.096,.489],[s*.359,1.275,.309],[s*.359,1.275,.15],[s*.269,.812,.13]])
    passenger.bar(yellow,.033,[s*.359,1.274,.126],[s*.359,1.274,.246])
  }
  const accessory=passenger.finish(frame,'Junior saddle and tall grab rails')
  let previous:boolean|undefined
  function select() {
    const juniorFirst=driverHero?.()==='aron'
    if(previous===juniorFirst)return
    previous=juniorFirst
    accessory.visible=juniorFirst
    joi.position.set(0,juniorFirst?.962:.791,juniorFirst?.796:.189)
    aron.position.set(0,juniorFirst?.989:.913,juniorFirst?.089:.756)
  }
  select()
  return {adult,junior,select}
}

function bodywork(frame:T.Group) {
  const g=new Machined(),shell=new Machined(.2),lights=new Parts(),stop=new Parts()
  // A folded alloy tunnel with louvred running boards, a tank under the knees and a stitched seat for two.
  g.box(0x627482,[.500,.150,1.960],[0,.480,.404],.020)
  g.box(dark,[.505,.020,1.900],[0,.560,.420],.006)
  g.profile(dark,.580,0,[[-1.316,.511],[-.861,.301],[-.37,.282],[.016,.412],[-.078,.79],[-1.327,.678]],.02)
  g.box(red,[.560,.085,1.420],[0,.585,.665],.030)
  for(const s of sides)bolts(g,[s*.286,.590,.05],[s*.286,.590,1.28],7,[s,0,0],.009)
  g.box(red,[.440,.200,.500],[0,.690,-.120],.070)
  g.bar(dark,.045,[0,.785,-.200],[0,.815,-.200],24)
  g.box(rubber,[.400,.170,1.180],[0,.725,.440],.060)
  g.box(dark,[.415,.185,.640],[0,.825,.820],.065)
  g.box(red,[.418,.020,.620],[0,.770,.820],.006)
  for(let i=0;i<5;i++)g.box(rubber,[.340,.014,.030],[0,.9195,.62+i*.095],.005)
  for(let i=0;i<5;i++)g.box(dark,[.330,.012,.030],[0,.812,-.02+i*.10],.005)
  g.box(dark,[.440,.400,.110],[0,.973,1.111],.050,.096)
  g.box(red,[.380,.230,.110],[0,.982,1.148],.045,.096)
  g.box(ivory,[.300,.030,.014],[0,1.023,1.206],.004)
  g.box(rubber,[.500,.440,.022],[0,.340,1.402],.008,.153)
  g.box(red,[.440,.030,.030],[0,.208,1.430],.008,.153)
  for(const s of sides) {
    // Raised grab rails and toothed footboards for both seats.
    g.box(steel,[.220,.014,1.427],[s*.330,.300,.257],.004)
    g.pipe(dark,.015,[[s*.436,.305,.95],[s*.444,.315,.40],[s*.444,.315,-.20],[s*.400,.345,-.44],[s*.300,.400,-.50]],20)
    for(let i=0;i<13;i++) {
      g.box(steel,[.170,.010,.016],[s*.330,.313,.104*i-.37],.003)
      for(const d of sides)g.box(steel,[.010,.014,.010],[s*.330+d*.060,.322,.104*i-.37],.002)
    }
    rail(g,dark,[[s*.274,.56,.451],[s*.264,1.113,.45],[s*.264,1.099,.691],[s*.264,.7,.836]],.015)
    rail(g,red,[[s*.316,.431,.964],[s*.351,.706,1.013],[s*.337,.714,1.273],[s*.27,.582,1.416]],.015)
    // Bars on a riser, a grip with a lever, a guard for the hand.
    g.bar(dark,.017,[0,.884,-.462],[s*.120,1.045,-.462],14)
    g.pipe(dark,.013,[[s*.10,1.040,-.462],[s*.200,1.085,-.460],[s*.300,1.092,-.440],[s*.425,1.099,-.417]],12)
    g.bar(rubber,.019,[s*.300,1.092,-.440],[s*.425,1.099,-.417],16)
    g.pipe(0xdce8ef,.006,[[s*.265,1.088,-.475],[s*.330,1.094,-.500],[s*.415,1.100,-.480]],10)
    g.profile(red,.150,s*.350,[[-.500,1.050],[-.550,1.110],[-.535,1.170],[-.500,1.185],[-.520,1.110],[-.480,1.055]],.006)
    // A bracket, a lamp bowl and the lens.
    g.box(dark,[.222,.052,.060],[s*.177,.602,1.392],.014)
    stop.box(0xff3214,[.180,.036,.014],[s*.177,.603,1.424],.006)
  }
  g.box(dark,[.150,.075,.090],[0,1.020,-.500],.020)
  g.box(0x141c26,[.110,.055,.006],[0,1.040,-.452],.002)
  g.bar(steel,.017,[-.333,.542,1.414],[.333,.542,1.414],16)
  g.box(dark,[.466,.197,.052],[0,.336,1.436],.019)
  g.finish(frame,'Touring saddle and tunnel')
  trailMarkings(frame,cars.find(c=>c.id==='motorbike')!,-1.419,1.467,.336,true)
  // Interpolate cross-sections along Z. Highlights, inset vents and the
  // sweep of the racing stripe follow the same smoothly rolled cowl.
  const samples=[
    [-1.435,.567,.081,.032],[-1.36,.584,.308,.119],[-1.223,.619,.41,.186],
    [-.985,.69,.441,.245],[-.733,.722,.406,.283],[-.471,.686,.331,.235],
    [-.276,.615,.256,.158],[-.171,.534,.203,.082]
  ]
  const sample=loft(samples)
  function panel(hex:number,from:number,to:number,a:number,b:number,lift:number,twist=0){
    shell.add(hex,new ParametricGeometry((u,v,p)=>{
      const [z,y,w,h]=sample(from+(to-from)*v)
      const angle=b+(a-b)*u+twist*v
      p.set((w+lift)*Math.sin(angle),y+(h+lift)*Math.cos(angle),z)
    },Math.max(6,Math.ceil((b-a)*11)),Math.ceil((to-from)*9)))
  }
  panel(red,0,7,-Math.PI,Math.PI,0)
  shell.oval(dark,[.185,.058,.059],[0,.57,-1.408])
  panel(dark,.42,5.53,-.45,.45,.007)
  for(const s of sides) {
    panel(ivory,.67,6,s*1.02-.131,s*1.02+.131,.008,s*.708)
    panel(yellow,1.044,5.91,s*.822-.031,s*.822+.031,.012,s*.708)
    for(let i=0;i<5;i++)panel(dark,2.418+i*.31,2.56+i*.31,s*1.812-.21,s*1.812+.21,.013,-s*.09)
    g.oval(ink,[.139,.084,.112],[s*.177,.769,-1.184],.285)
    lights.oval(0xfff8e4,[.117,.062,.093],[s*.177,.779,-1.213],.285)
    lights.oval(cyan,[.123,.016,.083],[s*.177,.744,-1.233],.292)
  }
  // A swept windscreen of smoked plastic with a rubber edge, and a brush bar on two stays.
  const pane=new Parts(), swept=bend([[-.985,.905],[-.880,1.060],[-.760,1.190],[-.640,1.300]],14)
  const screen=new ParametricGeometry((u,v,p)=>{
    const k=v*13.999,i=Math.floor(k),[z0,y0]=swept[i],[z1,y1]=swept[i+1],x=2*u-1,f=k-i
    p.set(x*(.275-.060*v),y0+(y1-y0)*f-.030*x*x,z0+(z1-z0)*f+.150*x*x)
  },20,14)
  pane.add(0xffffff,screen)
  pane.finish(frame,'Windscreen',cabGlass()).renderOrder=2
  const edge=(v:number,x:number):Point=>{const k=Math.min(13.999,v*14),i=Math.floor(k),[z0,y0]=swept[i],[z1,y1]=swept[i+1]
    return [x*(.275-.060*v),y0+(y1-y0)*(k-i)-.030*x*x,z0+(z1-z0)*(k-i)+.150*x*x]}
  g.pipe(rubber,.0075,[...[0,.25,.5,.75,1].map(v=>edge(v,-1)),...[-.6,-.2,.2,.6].map(x=>edge(1,x)),...[1,.75,.5,.25,0].map(v=>edge(v,1))],60)
  g.pipe(dark,.017,[[-.332,.48,-1.13],[-.332,.568,-1.416],[0,.589,-1.517],[.332,.568,-1.416],[.332,.48,-1.13]],30)
  for(const s of sides) {
    g.bar(dark,.012,[s*.18,.582,-1.475],[s*.16,.48,-1.25],10)
    louvres(g,[s*.262,.520,-1.085],.22,.10,3,'x',s,dark)
  }
  g.finish(frame,'Windscreen and brush bar')
  // Lacquer over colour, as on any machine that was somebody's Christmas present.
  const cowl=shell.finish(frame,'Snowmobile cowl',bakedLight(new T.MeshPhysicalMaterial({name:'Coach enamel',vertexColors:true,metalness:0,roughness:.42,clearcoat:1,clearcoatRoughness:.05})))
  cowl.geometry.setAttribute('bake',new T.BufferAttribute(new Float32Array(cowl.geometry.attributes.position.count).fill(1),1))
  lights.finish(frame,'Snowmobile lamps',new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}))
  const tail=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
  stop.finish(frame,'Snowmobile brake lights',tail)
  return tail
}

// Keep the two narrow ski grooves separate from the wider, ribbed track.
// All three stamps share the same short history and one draw submission.
function tracks(root:T.Group,ground:(x:number,z:number)=>number) {
  // A groove is a share of the snow it lies in, never a colour of its own: a
  // colour glows like glass at night. Half grey leaves the snow as it is.
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,
    blending:T.CustomBlending,blendSrc:T.DstColorFactor,blendDst:T.SrcColorFactor,
    blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    uniforms:{distanceNow:{value:0}},
    vertexShader:`
      attribute vec4 stamp;
      varying vec4 mark;
      void main(){
        mark=stamp;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float distanceNow;
      varying vec4 mark;
      void main(){
        float edge=abs(mark.x);
        float sharp=1.-smoothstep(.02,.12,fwidth(mark.y));
        float tread=sin(mark.y*62.3+abs(mark.x)*2.1)*mark.w*sharp;
        // The steel runner presses into a rounded groove. Lose the fine
        // line at distance and leave a broader, shallower bed for the belt.
        float runner=(1.-smoothstep(.07,.25,edge))*(1.-smoothstep(.10,.32,fwidth(mark.x)));
        float ski=.72*(1.-edge*edge)+.18*runner;
        // Barely ribbed: a ladder of stripes behind the sled reads as a bar-code.
        float bed=.40+.05*tread;
        float shade=mix(ski,bed,mark.w)*(1.-smoothstep(.48,.86,edge));
        // Each ski pushes loose snow outward. The broad belt pushes less
        // to each side, independent of lighting or travel direction.
        float shoulder=mix(mark.x,edge,mark.w);
        float lip=smoothstep(.54,.80,shoulder)*(1.-smoothstep(.80,1.,shoulder))*(1.-.42*mark.w);
        float fade=1.-smoothstep(17.,26.,distanceNow-mark.y);
        vec3 left=(1.-vec3(.70,.58,.46)*shade*fade)*(1.+.22*lip*fade);
        gl_FragColor=vec4(.5*left,1.);
      }`
  })
  material.forceSinglePass=true
  const ring=groundTrail(root,'Ski tracks',material,96,3)
  // Positions are recorded in the parent field, not attached to the sled.
  ring.mesh.matrixAutoUpdate=false
  const distance=material.uniforms.distanceNow
  let lastX=Infinity,lastZ=Infinity,wasAirborne=false
  return (dt:number,speed:number,motion:boolean,airborne=false)=>{
    if(!motion){
      ring.clear()
      lastX=Infinity
      wasAirborne=false
      return
    }
    root.updateMatrix()
    ring.mesh.matrix.copy(root.matrix).invert()
    ring.mesh.matrixWorldNeedsUpdate=true
    const {x,z}=root.position
    // Snow that is pressed for real (snow-press.ts) needs none of these.
    airborne||=snowKeeps(x,z)
    const travel=Math.hypot(x-lastX,z-lastZ)
    if(travel<.275&&airborne===wasAirborne)return
    if(travel>Math.abs(speed)*dt+.65) {
      distance.value=0
      ring.clear()
    } else distance.value+=travel
    lastX=x
    lastZ=z
    // Age the old trail in flight, without stamping snow. A landing needs
    // its own first row even if the hop was shorter than the sample spacing.
    const landing=wasAirborne&&!airborne
    wasAirborne=airborne
    if(airborne)return
    const m=root.matrix.elements
    for(let lane=0;lane<3;lane++)for(let i=0;i<2;i++) {
      const side=2*i-1
      const rx=lane===2?side*.315:(2*lane-1)*.565+side*.128
      const along=lane===2?.72:-.897
      const u=x+rx*m[0]+along*m[8],v=z+rx*m[2]+along*m[10]
      const index=ring.start+2*lane+i
      ring.pos.setXYZ(index,u,ground(u,v)+.026,v)
      ring.stamp.setXYZW(index,lane===0?-side:side,distance.value,1,lane===2?1:0)
    }
    if(ring.commit(!landing))ring.mesh.visible=true
    if(ring.mesh.visible)ring.upload()
  }
}

// What the belt throws up: grains of snow, each in the light of the hour, up
// behind the sled and down again. They are too small to be seen one by one.
function powder(root:T.Group){
  const count=420
  const points=new T.BufferGeometry()
  const grain=new Float32Array(count*3),size=new Float32Array(count)
  const toss=(n:number)=>{const x=Math.sin(n)*43758.5453;return x-Math.floor(x)}
  for(let i=0;i<count;i++) {
    // To which side, where on its way, how far.
    grain.set([toss(i*1.71+2)+toss(i*3.13+5)-1,(i+toss(i*2.37))/count,toss(i*5.19+1)],3*i)
    size[i]=.010+.022*toss(i*7.43+3)**2
  }
  points.setAttribute('position',new T.BufferAttribute(grain,3))
  points.setAttribute('size',new T.BufferAttribute(size,1))
  const time={value:0},power={value:0},lines={value:500},view=new T.Vector4()
  const material=new T.ShaderMaterial({
    name:'Powder',transparent:true,depthWrite:false,toneMapped:false,
    uniforms:{...volumeSky,time,power,lines},
    vertexShader:`
      attribute float size;
      uniform float time,power,lines;
      varying float cover;
      void main(){
        float t=fract(time*2.+position.y),far=position.z;
        vec3 p=vec3(position.x*(.20+t*power*(.55+.75*far)),
          .06+power*t*(1.-t)*(.8+3.1*far*far),
          1.12+t*(.5+power*(1.5+2.3*far)));
        vec4 eye=modelViewMatrix*vec4(p,1.);
        float wide=2.*size*projectionMatrix[1][1]*lines/max(.4,-eye.z);
        gl_PointSize=clamp(wide,1.4,12.);
        cover=min(1.,wide/1.4)*smoothstep(0.,.35,power)*(1.-smoothstep(.55,1.,t));
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      uniform vec3 volumeKey,volumeDome;
      varying float cover;
      void main(){
        float a=cover*(1.-smoothstep(.5,1.,2.*length(gl_PointCoord-.5)));
        if(a<.02)discard;
        gl_FragColor=vec4(vec3(1.05,1.12,1.18)*(volumeDome+.7*volumeKey),a);
        #include <colorspace_fragment>
      }`
  })
  const plume=new T.Points(points,material)
  plume.frustumCulled=false
  plume.name='Powder wake'
  plume.onBeforeRender=renderer=>{
    renderer.getCurrentViewport(view)
    if(lines.value===view.w/2)return
    lines.value=view.w/2
    material.uniformsNeedUpdate=true
  }
  root.add(plume)
  return (dt:number,speed:number,motion:boolean)=>{
    plume.visible=motion&&speed>1.5
    time.value=plume.visible?(time.value+dt)%1:0
    power.value=T.MathUtils.smoothstep(speed,1.5,16)
  }
}

export function makeSnowmobile(tune:Tune,ground?:(x:number,z:number)=>number,driverHero?:DriverHero,airborne?:()=>boolean):VehicleModel {
  const root=new T.Group()
  root.name='Brekka · 624'
  const frame=pivot(root,'Snowmobile body')
  const track=runningGear(root)
  const tail=bodywork(frame)
  const {adult:driver,junior:child,select}=tandem(frame,driverHero)
  const spray=powder(root)
  const trail=ground&&tracks(root,ground)
  const axles=addGround(root,1.16,2.99,{...tune,neon:false},
    {x:.565,z:-.897,radius:.248,width:.178},{x:0,z:.722,radius:.296,width:.474})
  // Snow bounces light back up through the open space between the skis.
  const shadow=root.getObjectByName('Tyre shadows and sill light')
  if(shadow instanceof T.Mesh)shadow.material.opacity=.52
  const lamps:VehicleModel['lamps']={
    frame,front:[.177,.779,-1.306],rear:[.177,.603,1.447],exhaust:[0,.249,1.424],
    halfWidth:.667,paint:new T.Color(red),brake:false,boosting:false,emission:new T.Vector4()
  }
  let distance=0
  const resetMotion=()=>{
    select()
    distance=0
    frame.rotation.set(0,0,0)
    driver.rotation.set(0,0,0)
    child.rotation.set(0,0,0)
    lamps.brake=lamps.boosting=false
    lamps.emission.x=0
    tail.color.setScalar(.77)
    spray(0,0,false)
    trail?.(0,0,false)
    track(0,0)
  }
  resetMotion()
  settle(root)
  return {
    root,axles,lamps,resetMotion,
    update(dt,speed,steer,brake,boost,motion=true) {
      select()
      const flying=airborne?.()??false
      trail?.(dt,speed,motion,flying)
      if(dt<=0){
        if(!motion||flying)spray(0,0,false)
        return
      }
      distance+=speed*dt
      track(distance,steer)
      // Where the snow is pressed for real, the powder of every wheel and belt comes from snow-plume.ts.
      spray(dt,speed,motion&&!flying&&!snowKeeps(root.position.x,root.position.z))
      const lean=motion?-steer*.126*T.MathUtils.smoothstep(Math.abs(speed),1,16):0
      const dive=motion&&brake?-Math.min(.046,Math.abs(speed)*.005):0
      const ease=motion?-Math.expm1(-dt*7):1
      frame.rotation.z+=(lean-frame.rotation.z)*ease
      frame.rotation.x+=(dive-frame.rotation.x)*ease
      driver.rotation.y+=(-.35*steer-driver.rotation.y)*ease
      child.rotation.y+=(-.43*steer-child.rotation.y)*ease
      driver.rotation.z=-frame.rotation.z*.48
      child.rotation.z=-frame.rotation.z*.55
      lamps.brake=brake
      lamps.boosting=boost
      lamps.emission.x=+brake
      tail.color.setScalar(brake?2.8:.77)
    },
  }
}
