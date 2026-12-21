import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { crewHead } from './story-crew'
import { ParametricGeometry } from 'three/addons/geometries/ParametricGeometry.js'
import { addGround } from './body-ground'
import { cars } from './cars'
import { trailMarkings } from './trail-vehicles-graphics'
import { groundTrail } from './ground-trail'
import { loft } from './motorbike-loft'
import { gold, sky } from './story-figure'
import { Parts, pivot, type Point, dark, ivory, red, rubber, steel, tau, yellow } from './story-machinery-parts'
import type { Tune, VehicleModel } from './types'

const sides=[-1,1]
const cyan=0x45e4ef, ink=0x0b1829, blue=0x0e668a

function runningGear(root:T.Group) {
  const g=new Parts()
  const skis=sides.map(s=>{
    const shoe=new Parts()
    const x=s*.565
    // Spring steel loop, upturned ski tip and a narrow wear runner.
    shoe.profile(rubber,.17,0,[[-.837,.269],[-.668,.104],[-.448,.042],[.385,.042],[.479,.088],
      [.47,.038],[.374,.008],[-.463,.008],[-.714,.076],[-.858,.225]],.006)
    shoe.pipe(red,.031,[[0,.209,-.826],[0,.295,-.738],[0,.237,-.57],[0,.079,-.42],[0,.047,-.318]])
    shoe.box(steel,[.044,.03,.708],[0,.024,.013])
    shoe.box(red,[.125,.064,.404],[0,.072,0],.029)
    shoe.bar(dark,.054,[0,.069,.04],[0,.324,-.042])
    shoe.bar(steel,.047,[-.089,.131,.028],[.089,.131,.028])
    g.bar(steel,.034,[x,.195,-.899],[s*.206,.351,-.501])
    g.bar(steel,.034,[x,.195,-.899],[s*.23,.397,-1.226])
    g.bar(dark,.048,[x,.18,-.899],[s*.252,.696,-.927])
    const coils:Point[]=[]
    for(let turn=0;turn<=60;turn++){
      const t=turn/60,angle=t*tau*7
      coils.push([s*(.529-.213*t)+.055*Math.cos(angle),.242+.38*t+s*.032*Math.cos(angle),-.91+.059*Math.sin(angle)])
    }
    g.pipe(yellow,.013,coils,72)
    return shoe.finish(pivot(root,'Ski spindle',x,0,-.897),'Loop ski')
  })

  // Both long straight runs and the two drum returns share a continuous
  // arc-length parameter. A cleat touching the snow is stationary in world space.
  const r=.177, y=.202, length=1.256, loop=length*2+tau*r, count=36
  g.profile(rubber,.44,0,[[-.307,.202],[-.284,.292],[-.183,.367],[-.123,.377],[1.133,.377],
    [1.246,.335],[1.312,.202],[1.267,.08],[1.133,.027],[-.123,.027],[-.247,.07]])
  for(const s of sides) {
    for(let i=0;i<=4;i++) {
      const z=-.112+i*.306,x=s*.22
      g.bar(dark,.158,[x,.204,z],[s*.246,.204,z],16)
      g.bar(steel,.095,[s*.246,.204,z],[s*.259,.204,z],14)
      g.bar(red,.048,[s*.259,.204,z],[s*.27,.204,z])
    }
    g.bar(steel,.028,[s*.25,.22,-.093],[s*.237,.474,.348])
    g.bar(steel,.028,[s*.25,.22,1.104],[s*.237,.474,.648])
  }
  g.finish(root,'Track and front suspension')
  const cleats=new T.InstancedMesh(new T.BoxGeometry(.473,.051,.052),
    new T.MeshStandardMaterial({color:0x303646,roughness:.87}),count)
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
  const passenger=new Parts()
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
  const g=new Parts(),shell=new Parts(),lights=new Parts(),stop=new Parts()
  g.box(dark,[.563,.171,1.958],[0,.499,.404],.079)
  g.profile(ink,.61,0,[[-1.316,.511],[-.861,.301],[-.37,.282],[.016,.412],[-.078,.79],[-1.327,.678]],.03)
  g.box(red,[.625,.15,1.458],[0,.561,.658],.056)
  g.box(rubber,[.436,.225,1.368],[0,.695,.342],.105)
  g.box(ink,[.453,.217,.672],[0,.815,.809],.083)
  g.box(ink,[.472,.429,.149],[0,.973,1.111],.067,.096)
  g.box(red,[.425,.252,.138],[0,.982,1.153],.059,.096)
  g.box(ivory,[.343,.043,.029],[0,1.023,1.222],.012)
  g.box(dark,[.565,.482,.049],[0,.351,1.397],.02,.153)
  g.box(red,[.488,.038,.05],[0,.208,1.442],.018,.153)
  for(const s of sides) {
    // Raised grab rails and rubber-ribbed footboards for both seats.
    g.box(steel,[.234,.055,1.427],[s*.323,.29,.257],.025)
    for(let i=0;i<10;i++)g.box(rubber,[.215,.028,.032],[s*.323,.33,.125*i-.34])
    g.box(ink,[.181,.064,.292],[s*.323,.503,.543],.018)
    g.pipe(dark,.025,[[s*.274,.56,.451],[s*.264,1.113,.45],[s*.264,1.099,.691],[s*.264,.7,.836]])
    g.pipe(red,.025,[[s*.316,.431,.964],[s*.351,.706,1.013],[s*.337,.714,1.273],[s*.27,.582,1.416]])
    g.bar(steel,.024,[0,.884,-.462],[s*.196,1.08,-.458])
    g.bar(dark,.029,[s*.189,1.081,-.463],[s*.425,1.099,-.417])
    g.box(red,[.223,.112,.076],[s*.347,1.11,-.536],.037,-.26)
    g.box(steel,[.222,.052,.083],[s*.177,.602,1.392],.02)
    stop.box(0xff3214,[.195,.057,.049],[s*.177,.603,1.423],.02)
  }
  g.bar(steel,.038,[-.333,.542,1.414],[.333,.542,1.414])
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
    },Math.max(4,Math.ceil((b-a)*5)),Math.ceil((to-from)*5)))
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
  // A swept laminated windscreen and faceted lower nose share the dark trim.
  g.profile(0x214764,.501,0,[[-.97,.917],[-.654,1.297],[-.61,1.294],[-.756,.917]],.024)
  g.box(steel,[.546,.026,.061],[0,1.313,-.632],.011)
  g.pipe(dark,.039,[[-.332,.48,-1.13],[-.332,.568,-1.416],[0,.589,-1.517],[.332,.568,-1.416],[.332,.48,-1.13]])
  g.finish(frame,'Windscreen and brush bar')
  shell.finish(frame,'Snowmobile cowl',new T.MeshStandardMaterial({vertexColors:true,metalness:.33,roughness:.215}))
  lights.finish(frame,'Snowmobile lamps',new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}))
  const tail=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
  stop.finish(frame,'Snowmobile brake lights',tail)
  return tail
}

// Keep the two narrow ski grooves separate from the wider, ribbed track.
// All three stamps share the same short history and one draw submission.
function tracks(root:T.Group,ground:(x:number,z:number)=>number) {
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,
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
        float ski=.34*(1.-edge*edge)+.06*runner;
        float bed=.31+.121*tread;
        float shade=mix(ski,bed,mark.w)*(1.-smoothstep(.48,.86,edge));
        // Each ski pushes loose snow outward. The broad belt pushes less
        // to each side, independent of lighting or travel direction.
        float shoulder=mix(mark.x,edge,mark.w);
        float lip=smoothstep(.54,.80,shoulder)*(1.-smoothstep(.80,1.,shoulder))*(1.-.42*mark.w);
        float fade=1.-smoothstep(17.,26.,distanceNow-mark.y);
        vec3 snow=mix(vec3(.065,.165,.26),vec3(.09,.21,.32),mark.w);
        gl_FragColor=vec4(mix(snow,vec3(.94,.985,1.),lip),
          (shade+.14*lip)*fade);
        #include <colorspace_fragment>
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

function powder(root:T.Group){
  const count=76
  const points=new T.BufferGeometry()
  const position=new T.BufferAttribute(new Float32Array(count*3),3)
  points.setAttribute('position',position)
  const rgba=new Uint8Array(16*16*4)
  for(let j=0;j<256;j++) {
    const r=Math.hypot(j%16-7.5,Math.floor(j/16)-7.5)/8
    rgba.set([255,255,255,Math.max(0,1-r)**1.5*255],4*j)
  }
  const map=new T.DataTexture(rgba,16,16)
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  const material=new T.PointsMaterial({map,transparent:true,depthWrite:false,color:0xd8f3ff,size:.27})
  const plume=new T.Points(points,material)
  plume.frustumCulled=false
  plume.name='Powder wake'
  root.add(plume)
  let time=0
  return (dt:number,speed:number,motion:boolean)=>{
    plume.visible=motion&&speed>1.5
    if(!plume.visible){time=0;return}
    time=(time+dt)%1
    const power=T.MathUtils.smoothstep(speed,1.5,16)
    material.opacity=.61*power
    for(let i=0;i<count;i++){
      const t=(time*2+i/count)%1
      const w=Math.sin(i*89.7)
      position.setXYZ(i,w*(.19+t*power*.844),.102+power*t*(1-t)*(1.25+Math.cos(i*33.5)),
        1.176+t*(.53+power*(1.96+Math.sin(i*18.2))))
    }
    position.needsUpdate=true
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
      spray(dt,speed,motion&&!flying)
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
