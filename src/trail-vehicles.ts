import * as T from 'three'
import type { Car, Tune, VehicleModel } from './types'
import { addGround } from './body-ground'
import { trailMarkings } from './trail-vehicles-graphics'
import { makeSnowmobile, tandem, type DriverHero } from './story-machinery-snowmobile'
import { Parts, pivot, type Point, dark, ivory, red, rubber, steel, tau, yellow } from './story-machinery-parts'
import { jack, jackHalf, jackSize } from './trail-jack'

const sides=[-1,1]
const cyan=0x13cee6, blue=0x1256af, ink=0x091421, gold=0xff9318
const track=.566, radius=.35
type Kind='quad'|'six'|'sled'
type Ground=(x:number,z:number)=>number
type TrailModel=VehicleModel & {setLoad(count:number):void}

// A single compound wheel repeated at four or six independent contact points.
// The treads alternate left and right to make rotation easy to see at low speed.
function mudTyre(trim:number) {
  const parts=new Parts(), lathe=[
    [.16,-.121],[.207,-.143],[.272,-.155],[.308,-.137],[.326,-.098],
    [.332,0],[.326,.098],[.308,.137],[.272,.155],[.207,.143],[.16,.121],[.16,-.121]
  ]
  parts.add(rubber,new T.LatheGeometry(lathe.map(([r,x])=>new T.Vector2(r,x)),28).rotateZ(-Math.PI/2))
  for(let i=0;i<18;i++)for(const s of sides) {
    const angle=tau*(i+.15*s)/18
    parts.add(0x202636,new T.BoxGeometry(.168,.037,.054).rotateY(-s*.39).rotateZ(-s*.107)
      .translate(s*.066,.328,0).rotateX(angle))
  }
  parts.bar(ink,.177,[-.113,0,0],[.133,0,0],24)
  parts.bar(steel,.078,[.134,0,0],[.162,0,0],16)
  parts.bar(trim,.049,[.16,0,0],[.171,0,0],12)
  for(const [r,width,color] of [[.181,.014,trim],[.194,.005,steel],[.266,.004,dark]]) {
    parts.add(color,new T.TorusGeometry(r,width,5,28).rotateY(Math.PI/2).translate(.152,0,0))
  }
  for(let i=0;i<6;i++) {
    const a=tau*i/6
    parts.add(steel,new T.BoxGeometry(.025,.137,.038).rotateX(.24).translate(.149,.117,0).rotateX(a))
    parts.bar(dark,.011,[.162,.064*Math.cos(a),.064*Math.sin(a)],[.176,.064*Math.cos(a),.064*Math.sin(a)],6)
  }
  return parts.finish(new T.Group(),'Beadlock rim',new T.MeshStandardMaterial({vertexColors:true,roughness:.635,metalness:.17}))
}

function runningGear(root:T.Group,frame:T.Group,axles:number[],trim:number,hub:T.Mesh,ground?:Ground) {
  const wheels=new T.InstancedMesh(hub.geometry,hub.material,axles.length*2)
  wheels.name='Trail tyres'
  wheels.instanceMatrix.setUsage(T.DynamicDrawUsage)
  wheels.boundingSphere=new T.Sphere(new T.Vector3(0,radius,0),2)
  root.add(wheels)
  const suspension=new Parts()
  for(const z of axles)for(const s of sides) {
    const x=s*track
    suspension.bar(ink,.063,[0,.364,z],[x,.363,z])
    for(const sign of sides) {
      suspension.bar(steel,.027,[s*.215,.32,z+.193*sign],[x,.336,z])
      suspension.bar(dark,.034,[s*.22,.56,z+.126*sign],[x,.423,z])
    }
    suspension.bar(steel,.036,[s*.489,.367,z],[s*.293,.773,z])
    const coil:Point[]=[]
    for(let i=0;i<=45;i++){
      const u=i/45,theta=tau*u*6
      coil.push([s*(.462-.158*u)+.056*Math.cos(theta),.422+.316*u+.028*s*Math.cos(theta),z+.06*Math.sin(theta)])
    }
    suspension.pipe(trim,.014,coil,48)
  }
  suspension.finish(frame,'Wishbones and coilovers')
  const matrix=new T.Matrix4(), euler=new T.Euler(), pos=new T.Vector3()
  let spin=0
  return (distance:number,steer:number,reset=false)=>{
    spin=reset?0:(spin-distance/radius)%tau
    let i=0
    for(const z of axles)for(const s of sides){
      const x=s*track
      pos.set(x,0,z).applyQuaternion(root.quaternion).add(root.position)
      // Read the vertical residual after the common road pitch and roll, so
      // the tandem axle can follow a crest independently of the last pair.
      const lift=ground&&!reset?T.MathUtils.clamp(ground(pos.x,pos.z)+.023-pos.y,-.083,.095):0
      const turn=z===axles[0]?-steer*(.419+s*steer*.04):0
      euler.set(spin,turn,s<0?Math.PI:0,'YXZ')
      matrix.makeRotationFromEuler(euler).setPosition(x,radius+lift,z)
      wheels.setMatrixAt(i++,matrix)
    }
    wheels.instanceMatrix.needsUpdate=true
  }
}

/** The height of the rack. */
const rack=.975
function cargo(frame:T.Group) {
  const p=new Parts()
  jack(p,jackSize)
  const lifter=p.finish(frame,'Jack')
  lifter.position.set(-.269,rack+jackHalf*jackSize,1.064)
  for(let n=0;n<5;n++){
    const r=.174+.006*Math.cos(n)
    p.add(n%2===0?0xffd876:gold,new T.TorusGeometry(r,.022,7,27).rotateX(Math.PI/2).translate(.355,1.016+.039*n,.788))
  }
  p.box(blue,[.071,.216,.405],[.355,1.107,.788],.024)
  const rope=p.finish(frame,'Coil of rope')
  p.box(dark,[.518,.213,.335],[.348,1.102,1.273],.028)
  p.box(red,[.526,.099,.349],[.348,1.238,1.273],.026)
  p.pipe(ink,.024,[[.195,1.28,1.273],[.22,1.349,1.273],[.476,1.349,1.273],[.499,1.28,1.273]])
  for(const s of sides)p.box(steel,[.071,.096,.015],[.348+s*.166,1.188,1.447],.005)
  const kit=p.finish(frame,'Toolbox')
  return (count:number)=>{
    lifter.visible=count>=1
    rope.visible=count>=2
    kit.visible=count>=3
  }
}

function seats(frame:T.Group,offset:number,paint:number,trim:number,driverHero?:DriverHero) {
  const cabin=pivot(frame,'Tandem saddle',0,.137,offset)
  const shell=new Parts()
  shell.box(ink,[.43,.175,1.07],[0,.694,.416],.079)
  shell.box(dark,[.448,.193,.59],[0,.785,.786],.089)
  shell.box(ink,[.41,.422,.096],[0,.975,1.016],.043,.089)
  shell.box(paint,[.362,.221,.062],[0,1.033,1.074],.026,.089)
  shell.box(trim,[.301,.037,.032],[0,1.047,1.106],.013)
  shell.bar(steel,.031,[0,.68,-.387],[0,1.128,-.457])
  shell.box(ink,[.192,.098,.097],[0,1.114,-.469],.027)
  for(const s of sides) {
    const x=s*.329
    shell.pipe(dark,.03,[[0,1.074,-.454],[s*.171,1.113,-.478],[s*.427,1.109,-.401]])
    shell.box(paint,[.232,.095,.079],[s*.362,1.136,-.529],.033,-.2)
    shell.box(trim,[.166,.019,.015],[s*.362,1.14,-.572],.003)
    shell.box(dark,[.244,.059,.704],[s*.329,.265,-.099],.024)
    shell.box(steel,[.199,.048,.336],[x,.471,.538],.02)
    shell.pipe(dark,.027,[[x,.502,.475],[s*.268,1.11,.454],[s*.268,1.113,.695],[x,.53,.746]])
    for(let j=0;j<6;j++)shell.box(rubber,[.23,.029,.025],[x,.295,j*.098-.357])
  }
  shell.finish(cabin,'Passenger rails and bars')
  return tandem(cabin,driverHero)
}

function panels(frame:T.Group,bed:boolean,front:number,rear:number,paint:number,trim:number,car:Car) {
  const metal=new Parts(),shell=new Parts(),glow=new Parts(),stop=new Parts()
  const nose=front-.297,tail=rear+.322
  metal.box(ink,[.468,.227,tail-nose-.149],[0,.428,(tail+nose)*.5],.083)
  metal.box(dark,[.423,.313,1.354],[0,.617,front+.645],.057)
  metal.box(steel,[.486,.048,1.583],[0,.308,front+.539],.02)
  metal.box(ink,[.706,.287,.268],[0,.738,nose+.101],.061)
  metal.box(dark,[.347,.214,.12],[0,.776,nose+.008],.032)
  metal.box(ink,[.203,.167,.091],[0,.816,nose-.062],.039)
  for(let n=0;n<6;n++)metal.box(steel,[.616,.012,.286],[0,.46+.026*n,front+.758])
  for(let i=0;i<4;i++)metal.box(ink,[.312,.021,.057],[0,.679+i*.041,nose-.035])
  shell.profile(paint,.609,0,[[nose-.016,.852],[front-.156,.996],[front+.264,1.033],
    [front+.586,.891],[front+.771,.634],[front+.427,.555],[front+.053,.603]],.039)
  shell.profile(dark,.201,0,[[front-.144,1.007],[front+.24,1.048],[front+.318,1.015],[front+.091,.996]],.009)
  for(const i of [-1,0,1])shell.box(ink,[.238,.024,.043],[0,.942+i*.052,front-.195+i*.049],.008,.72)
  metal.pipe(dark,.039,[[-.558,.68,nose],[-.446,.588,nose-.082],[0,.435,nose-.111],[.446,.588,nose-.082],[.558,.68,nose]])
  for(const s of sides){
    const x=s*track
    metal.bar(steel,.021,[x,.556,front],[s*.409,.637,nose-.063])
    metal.bar(steel,.043,[s*.195,.34,front-.179],[s*.27,.514,nose-.072])
    metal.bar(dark,.047,[s*.273,.47,front+.024],[s*.273,.774,front+.506])
    metal.bar(steel,.028,[s*.259,.782,front+.493],[s*.273,.373,front+1.258])
    // Stepped flare over the front contact patch, with the lower dark lip
    // rising towards the lamps and a two-colour diagonal racing flash.
    for(let n=0;n<3;n++){
      const strip=new T.BoxGeometry(.069,.011,.298)
      strip.rotateY(s*.34).translate(s*(.435+n*.086),.978,front-.05)
      shell.add(n===0?ivory:trim,strip)
    }
    shell.profile(ink,.423,x,[[front-.407,.775],[front-.254,.866],[front+.273,.856],
      [front+.452,.529],[front+.38,.506],[front+.247,.785],[front-.219,.804]],.019)
    shell.profile(paint,.493,s*.484,[[front-.396,.816],[front-.244,.951],[front+.148,.945],
      [front+.398,.817],[front+.267,.799],[front-.198,.862]],.026)
    shell.profile(trim,.028,s*.751,[[front-.169,.881],[front+.144,.904],[front+.259,.856],
      [front+.003,.862]],.004)
    shell.profile(ivory,.019,s*.754,[[front-.256,.911],[front+.096,.926],[front+.12,.916],
      [front-.236,.899]],.002)
    metal.box(ink,[.282,.137,.108],[s*.355,.826,nose-.046],.051)
    glow.box(0xfffcdf,[.21,.069,.087],[s*.356,.841,nose-.064],.028)
    glow.box(cyan,[.236,.017,.08],[s*.355,.789,nose-.071],.006)
    glow.box(gold,[.056,.028,.072],[s*.503,.831,nose-.065],.008)
    shell.profile(paint,.038,s*.33,[[front-.043,.754],[front+.394,.832],[front+.45,.675],
      [front+.434,.536],[front+.297,.557]],.025)
    shell.profile(trim,.012,s*.388,[[front+.132,.745],[front+.359,.805],[front+.44,.728],
      [front+.248,.639]],.004)
    // Plastic mudguards and rear spray flaps clear the full pair of axles.
    const start=bed?rear-.787:rear
    shell.profile(dark,.443,x,[[start-.475,.459],[start-.334,.83],[rear+.283,.817],
      [rear+.383,.337],[rear+.338,.321],[rear+.239,.758],[start-.286,.774],[start-.426,.451]],.009)
    shell.profile(paint,.479,s*.509,[[start-.353,.833],[start-.103,.933],[rear+.218,.894],
      [rear+.32,.798],[start-.069,.831]],.018)
    if(!bed)for(let i=0;i<3;i++) {
      const slat=new T.BoxGeometry(.104,.012,.206)
      slat.rotateY(-s*.32).rotateX(.097).translate(s*(.429+i*.102),.933,rear+.074)
      shell.add(i===0?ivory:trim,slat)
    }
    shell.profile(trim,.021,s*.766,[[start-.253,.84],[start-.074,.893],[rear+.166,.868],
      [rear+.091,.843]],.003)
    metal.bar(steel,.058,[s*.268,.579,tail-.338],[s*.268,.568,tail+.019],16)
    metal.bar(ink,.044,[s*.268,.568,tail+.019],[s*.268,.568,tail+.026],16)
    stop.box(0xff2814,[.188,.052,.033],[s*.458,.742,tail+.005],.015)
    stop.box(0xfa4331,[.061,.097,.033],[s*.525,.696,tail+.005],.016)
    metal.box(ink,[.297,.181,.113],[s*.478,.716,tail-.043],.045)
  }
  metal.box(ink,[.651,.308,.132],[0,.655,tail-.051],.038)
  metal.box(steel,[.474,.185,.044],[0,.63,tail+.018],.019)
  metal.bar(steel,.03,[-.544,.467,tail-.043],[.544,.467,tail-.043])
  if(bed) {
    metal.box(dark,[1.407,.088,1.149],[0,.932,1.044],.025)
    for(let i=-4;i<=4;i++)metal.box(steel,[.032,.019,.92],[i*.151,.979,1.047])
    metal.box(ink,[1.387,.179,.073],[0,1.063,tail+.048],.026)
    metal.box(paint,[1.246,.075,.04],[0,1.061,tail+.093],.017)
    for(const s of sides) {
      metal.box(ink,[.087,.171,1.155],[s*.666,1.058,1.045],.018)
      metal.pipe(steel,.021,[[s*.637,1.09,.592],[s*.637,1.188,.655],[s*.637,1.188,1.454],[s*.637,1.09,1.521]])
      for(let i=0;i<4;i++)metal.box(paint,[.024,.092,.162],[s*.709,1.055,.642+.247*i],.013)
    }
  } else {
    metal.pipe(dark,.026,[[-.598,.931,.729],[-.587,.957,1.06],[0,.955,1.107],[.587,.957,1.06],[.598,.931,.729]])
    for(let i=-2;i<=2;i++)metal.bar(steel,.019,[i*.221,.917,.741],[i*.221,.934,1.049])
  }
  metal.finish(frame,'Trail chassis and rack')
  shell.finish(frame,'Eldur racing panels',new T.MeshStandardMaterial({vertexColors:true,roughness:.248,metalness:.27}))
  glow.finish(frame,'Trail headlights',new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}))
  const brake=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
  stop.finish(frame,'Trail stop lights',brake)
  trailMarkings(frame,car,nose-.111,tail+.048,.63)
  return brake
}

export function makeTrailVehicle(kind:Kind,car:Car,tune:Tune,ground?:Ground,driverHero?:DriverHero,airborne?:()=>boolean):TrailModel {
  if(kind==='sled')return Object.assign(makeSnowmobile(tune,ground,driverHero,airborne),{setLoad:()=>{}})
  const bed=kind==='six'
  const front=bed?-1.186:-.786,rear=bed?1.186:.786
  const paint=bed?gold:cyan,trim=bed?yellow:blue
  const root=new T.Group()
  root.name=bed?'Eldur · 6×6':'Eldur · 4×4'
  const frame=pivot(root,'Trail suspension',0,.672)
  const shell=pivot(frame,'Trail chassis',0,-.672)
  const hub=mudTyre(trim)
  const wheels=runningGear(root,shell,bed?[front,rear-.787,rear]:[front,rear],trim,hub,ground)
  const {adult,junior,select}=seats(shell,bed?-.504:-.096,paint,trim,driverHero)
  const helmets=[adult,junior]
  const tail=panels(shell,bed,front,rear,paint,trim,car)
  const setLoad=bed?cargo(shell):()=>{}
  setLoad(0)
  const axles=addGround(root,1.48,bed?3.163:2.329,{...tune,neon:false},
    {x:track,z:front,radius,width:.31},{x:track,z:rear,radius,width:.31})
  const lamps:VehicleModel['lamps']={
    frame:shell,front:[.356,.841,front-.409],rear:[.458,.742,rear+.346],
    halfWidth:.768,exhaust:[.268,.568,rear+.352],paint:new T.Color(paint),
    brake:false,boosting:false,emission:new T.Vector4()
  }
  let travel=0
  function resetMotion() {
    select()
    frame.rotation.set(0,0,0)
    frame.position.y=.672
    for(const h of helmets)h.rotation.set(0,0,0)
    lamps.brake=lamps.boosting=false
    lamps.emission.set(0,0,0,0)
    tail.color.setScalar(.68)
    travel=0
    wheels(0,0,true)
  }
  resetMotion()
  return {
    root,axles,lamps,resetMotion,setLoad,
    update(dt,speed,steer,brake,boost,motion=true) {
      select()
      if(dt<=0)return
      wheels(speed*dt,steer)
      travel=(travel+speed*dt)%200
      const f=motion?T.MathUtils.smoothstep(Math.abs(speed),.8,17):0
      const ease=motion?-Math.expm1(-dt*9):1
      const pitch=brake?-.059:boost?.036:0
      frame.rotation.x+=(pitch*f-frame.rotation.x)*ease
      frame.rotation.z+=(-steer*.129*f-frame.rotation.z)*ease
      frame.position.y+=(.672+f*.013*Math.sin(4.7*travel)-frame.position.y)*ease
      for(const h of helmets) {
        h.rotation.y+=(-steer*.38-h.rotation.y)*ease
        h.rotation.z=-frame.rotation.z*.67
      }
      lamps.brake=brake
      lamps.boosting=boost
      lamps.emission.x=+brake
      tail.color.setScalar(brake?2.5:.68)
    }
  }
}
