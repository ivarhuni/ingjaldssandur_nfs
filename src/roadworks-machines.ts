import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Parts, pivot, dark, steel, yellow, ivory, tau } from './story-machinery-parts'
import { axle, cabin, type Cab, charcoal, contactShade, ease, guards, ink, orange, ram, sides, stack, stairs, tracks, truckPlates, worn } from './roadworks-machines-parts'
import { stone } from './roadworks-site-gravel'

const scoopRelease=.68

export type MachineKind='tracked'|'wheeled'|'hauler'|'truck'|'dozer'|'roller'
// What the mission asks of a rig beyond the dig cycle. slam: the boulder
// stroke (0 to 1); legs: outriggers planted (1); tilt: the bed (0 down, 1
// full); shake: bed or drum jitter (0 to 1); blade: down (1); answer: the
// finisher's horn-answer move (0 to 1); active: the child's machine.
export type Pose={slam:number,legs:number,tilt:number,shake:number,blade:number,answer:number,
  active:boolean,reverse:boolean,fill:number}
type Rig=(time:number,distance:number,steer:number,work:number,load:number,pose:Pose)=>void
export const restPose=():Pose=>({slam:0,legs:0,tilt:-1,shake:0,blade:-1,answer:0,active:false,reverse:false,fill:-1})

function vents(g:Parts,w:number,y:number,z:number,count:number) {
  g.box(ink,[w,count*.085+.04,.052],[0,y,z])
  for(let i=0;i<count;i++)g.box(worn,[w*.945,.024,.069],[0,y+(i-(count-1)*.5)*.085,z])
}

function pin(g:Parts,y:number,z:number,width:number) {
  g.bar(ink,.134,[-width*.5,y,z],[width*.5,y,z],14)
  for(const s of sides)g.bar(steel,.083,[s*width*.5,y,z],[s*(width*.5+.026),y,z],12)
}

function excavator(root:T.Group,tracked:boolean):Rig {
  const hull=new Parts(),color=tracked?yellow:orange
  contactShade(root,0,3.85,tracked?[[1.14,0,.451,1.997]]:[[1.107,-1.274,.408,.497],[1.107,1.274,.408,.497]])
  hull.box(ink,[1.71,.52,3.19],[0,.685,0],.075)
  hull.bar(charcoal,1.016,[0,.816,0],[0,1.087,0],34)
  hull.bar(ink,.92,[0,1.08,0],[0,1.183,0],36)
  const groundRig=tracked?[tracks(root,hull,1.14,1.515,.62,color)]:
    [-1.274,1.274].map(z=>axle(root,hull,z,1.107,.544,.5,z<0,steel))
  let outriggers:((legs:number)=>void)|undefined
  if(!tracked) {
    for(const s of sides) {
      hull.box(ink,[.615,.105,3.87],[s*1.125,1.11,0],.052)
      hull.box(orange,[.62,.055,3.819],[s*1.125,1.174,0])
      for(const d of sides)hull.box(ink,[.2,.26,.3],[s*.846,.695,d*1.768],.03)
    }
    outriggers=legs(root)
  }
  hull.finish(root,'Undercarriage')
  const swivel=pivot(root,'Turntable',0,1.18,0)
  const g=new Parts()
  g.box(dark,[2.68,.21,3.09],[0,.096,.03],.086)
  g.box(color,[2.65,.626,1.65],[0,.461,.892],.125)
  g.box(ink,[2.683,.405,1.205],[0,.633,1.142],.096)
  g.box(color,[2.641,.234,1.216],[0,.895,1.127],.086)
  vents(g,1.15,.646,1.739,3)
  guards(g,.935,.634,1.755)
  g.box(charcoal,[.865,.25,1.346],[.713,1.065,.908],.05)
  g.box(color,[.596,.358,1.109],[.987,.355,-.638],.069)
  for(let i=0;i<8;i++)g.box(ink,[.294,.019,.046],[.961,1.192,.578+i*.112])
  stack(g,1.036,.805,.42,.93)
  const beacon=cabin(swivel,g,-.713,.165,-.587,1.128,1.828,1.878,color,root)
  g.pipe(yellow,.027,[[1.24,.48,-1.095],[1.24,1.215,-1.08],[1.24,1.24,.13],[1.24,1.07,.213]])
  g.box(ink,[.39,.174,.085],[1.038,.429,-1.2],.027)
  g.box(ivory,[.283,.092,.024],[1.038,.429,-1.244])
  g.finish(swivel,'Counterweight and cab')

  // A two-link arm solves for the bucket pivot rather than rotating the
  // entire silhouette. Its teeth stay at gravel level across the cut.
  const boom=pivot(swivel,'Boom',.37,.396,-.45)
  const a=3.08,b=2.42
  g.profile(color,.441,0,[[.148,-.2],[-1.761,.223],[-a-.119,-.152],[-a-.123,.161],[-1.792,.754],[-1.52,.776],[.168,.222]],.035)
  g.profile(ink,.45,0,[[-1.54,.631],[-1.4,.589],[-1.049,.245],[-1.151,.262]],0)
  for(const s of sides)g.pipe(ink,.022,[[.204*s,.288,.134],[s*.205,.835,-1.581],[s*.209,.764,-1.938],[s*.207,.246,-a],[s*.215,-.08,-a]])
  pin(g,0,0,.57)
  pin(g,0,-a,.565)
  g.finish(boom,'Banana boom and delivery lines')
  const ram1=ram(swivel,[.644,.227,-.984],boom,[.271,.192,-1.612],.084)
  const stick=pivot(boom,'Dipper',0,0,-a)
  g.profile(color,.317,0,[[.371,-.169],[-1.03,-.212],[-b-.094,-.107],[-b-.105,.145],[-.133,.289],[.503,.126]],.022)
  g.bar(ink,.05,[.177,.213,.068],[.177,.094,-b+.16])
  pin(g,0,-b,.478)
  g.finish(stick,'Dip arm')
  const ram2=ram(boom,[0,.786,-1.57],stick,[0,.092,.44])
  const scoop=pivot(stick,'Bucket',0,0,-b)
  g.profile(charcoal,1.016,0,[[-.381,.067],[-.452,-.252],[-.421,-.51],[-.196,-.741],[.659,-.734],[.637,-.629],[-.12,-.62],[-.316,-.464],[-.314,.071]],.019)
  for(const s of sides){
    g.profile(worn,.073,s*.524,[[-.404,.073],[-.46,-.497],[-.22,-.738],[.653,-.739],[.185,-.252],[.118,.074]],.012)
    g.bar(ink,.081,[s*.145,.076,-.272],[s*.145,.011,0])
  }
  for(let i=-2;i<=2;i++)g.profile(steel,.104,i*.205,[[.464,-.704],[.93,-.775],[.512,-.797]],.008)
  g.finish(scoop,'Digging bucket and five teeth')
  const ram3=ram(stick,[0,-.216,-.72],scoop,[0,.081,-.303],.054)
  if(tracked) {
    // Keep the pale crown above the sloping side plates as the bucket curls.
    g.add(stone[2],new T.IcosahedronGeometry(1).rotateY(.48).scale(.146,.39,.272).translate(.324,-.26,.421))
    g.add(stone[1],new T.IcosahedronGeometry(1).rotateY(-.32).scale(.247,.209,.24).translate(.012,-.415,.372))
    g.add(stone[3],new T.IcosahedronGeometry(1).rotateY(.64).scale(.144,.263,.19).translate(-.316,-.37,.34))
  } else g.oval(0x876846,[.47,.283,.352],[0,0,0])
  const soil=g.finish(scoop,'Excavated soil')
  if(!tracked)soil.position.set(0,-.488,.047)
  return (time,metres,steer,work,_load,pose)=>{
    beacon(time,pose.active)
    outriggers?.(pose.legs)
    for(const drive of groundRig)drive(metres,steer)
    const inCut=ease(work,.017,.242),dig=ease(work,.227,.475),raise=ease(work,.459,.635)
    const tip=ease(work,.656,.802),back=ease(work,.81,1)
    // The slam: boom high, a fast drop onto the boulder, a rebound.
    const s=pose.slam,lift=ease(s,0,.35)-ease(s,.35,.45)+.32*ease(s,.45,.58)-.32*ease(s,.62,1)
    const drop=ease(s,.35,.45)-ease(s,.6,1)
    // The finisher's answer: the boom rises and the bucket waves.
    const wave=Math.sin(Math.PI*Math.min(1,pose.answer))
    const forward=3.12+1.51*inCut-1.525*dig+1*raise-.985*back+1.2*(lift+drop)+.4*wave
    const y=1.621-.808*inCut+.162*dig+1.56*raise-.914*back+1.9*lift-.15*drop+2.1*wave
    const dz=forward-.45,dy=y-1.576,hyp=Math.hypot(dz,dy)
    const azimuth=Math.atan2(dy,dz)
    const theta=azimuth+Math.acos(T.MathUtils.clamp((a*a+hyp*hyp-b*b)/(2*a*hyp),-1,1))
    const psi=azimuth-Math.acos(T.MathUtils.clamp((b*b+hyp*hyp-a*a)/(2*b*hyp),-1,1))
    swivel.rotation.y=-1.01*(ease(work,.49,.672)-back)
    boom.rotation.x=theta
    stick.rotation.x=psi-theta
    // Curl the teeth up as the stick retracts. At the spoil heap the lip
    // rolls back below the heel, so gravity can carry the load out.
    scoop.rotation.x=-psi+.41*(1-inCut)-.66*dig+1.97*tip-.9*back-.9*(lift+drop)+.7*wave*Math.sin(time*9)
    ram1();ram2();ram3()
    if(tracked) {
      // Each stone has 20 triangles. Release the near crown last, behind the tipped bucket.
      const left=work<.72?3:work<.76?2:work<.8?1:0
      soil.visible=work>=.29&&left>0
      soil.geometry.setDrawRange(0,60*left)
      soil.position.z=.19*(1-dig+ease(work,.656,scoopRelease))
    } else {
      // A giant scoop heaps above the rim.
      const fill=(dig-tip)*(pose.fill>0?pose.fill:1)
      soil.visible=fill>.008
      soil.scale.set(1,Math.max(.01,fill),1)
      if(fill>1)soil.scale.set(1+.15*(fill-1),fill,1+.1*(fill-1))
    }
  }
}

// Four outrigger legs, one draw. Folded for travel (pads 0.2 m clear of the
// ground), splayed and planted at a stop (pads on the ground).
export const outriggerPlanted=.785, outriggerFolded=1.35
function legs(root:T.Group) {
  const g=new Parts()
  const length=.9
  g.bar(ink,.075,[0,0,0],[0,-length,0],8)
  g.bar(steel,.045,[0,-.15,0],[0,-length+.04,0],8)
  g.bar(orange,.08,[0,-.08,0],[0,-.3,0],8)
  // The pad sits level when the leg is planted at 45 degrees.
  const pad=new Parts()
  pad.box(steel,[.42,.09,.42],[0,0,0],.02)
  pad.box(ink,[.44,.03,.44],[0,-.045,0])
  pad.bar(ink,.05,[0,.02,0],[0,.13,0],8)
  const disc=pad.finish(root,'pad')
  const arm=g.finish(root,'arm')
  root.remove(disc,arm)
  const geometry=mergeGeometries([arm.geometry,disc.geometry.rotateZ(-outriggerPlanted).translate(0,-length,0)])
  const leg=new T.InstancedMesh(geometry,new T.MeshStandardMaterial({vertexColors:true,metalness:.3,roughness:.45,side:T.DoubleSide}),4)
  leg.name='Outrigger legs'
  leg.boundingSphere=new T.Sphere(new T.Vector3(0,.4,0),2.6)
  root.add(leg)
  const m=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler(),at=new T.Vector3(),scale=new T.Vector3()
  let last=-1
  return (planted:number)=>{
    if(planted===last)return
    last=planted
    const angle=outriggerFolded+(outriggerPlanted-outriggerFolded)*ease(planted,0,1)
    let i=0
    // The left legs are the right ones mirrored.
    for(const s of sides)for(const d of sides) {
      e.set(0,0,angle)
      m.compose(at.set(0,0,0),q.setFromEuler(e),scale.set(1,1,1))
      m.premultiply(new T.Matrix4().makeScale(s,1,1)).setPosition(s*.846,.695,d*1.768)
      leg.setMatrixAt(i++,m)
    }
    leg.instanceMatrix.needsUpdate=true
  }
}

function tipper(root:T.Group,articulated:boolean):Rig {
  const back=articulated?pivot(root,'Articulation joint',0,0,-.75):root
  const offset=articulated?.75:0
  const g=new Parts()
  const color=articulated?yellow:orange,cap=articulated?yellow:0xe05711
  const r=articulated?.793:.588
  const half=articulated?1.098:1.051
  const tyre=articulated?.623:.421
  const tandem=articulated?[.998,2.738]:[1.303,2.663]
  contactShade(root,0,7.12,[-2.455,...tandem].map(z=>[half,z,tyre*.823,.71*r+.12]))
  const front=axle(root,g,-2.455,half,r,tyre,!articulated,articulated?yellow:steel)
  g.box(ink,[1.615,.487,3.652],[0,r+.264,-1.865],.083)
  const beacon=articulated?
    cabin(root,g,0,1.595,-1.884,1.775,1.661,1.801,cap,root):
    cabin(root,g,0,1.22,-2.584,2.413,2.051,2.07,cap,root)
  if(articulated){
    g.profile(yellow,1.974,0,[[-3.679,1.08],[-3.665,1.684],[-3.402,2.089],[-2.692,2.208],[-2.531,1.252]],.064)
    g.box(ink,[1.473,.62,.124],[0,1.451,-3.692],.055)
    vents(g,1.27,1.451,-3.756,5)
    stack(g,1.079,1.14,-1.37,2.19)
    g.bar(charcoal,.391,[0,.593,-.755],[0,1.439,-.755],16)
    for(const s of sides) {
      g.box(yellow,[.682,.155,2.19],[s*half,1.716,-2.415],.064)
      g.bar(ink,.083,[s*.643,.784,-1.225],[s*.482,.781,.201])
      g.pipe(yellow,.036,[[s*1.179,1.773,-3.23],[s*1.179,2.219,-3.203],[s*1.179,2.279,-2.04],[s*1.179,1.789,-1.938]])
    }
    stairs(g,1.26,.592,-1.259,1.151)
  } else {
    g.box(color,[2.439,.689,.854],[0,1.144,-3.275],.062)
    g.box(charcoal,[2.462,.381,.283],[0,.662,-3.642],.039)
    vents(g,1.56,1.169,-3.723,8)
    stack(g,1.023,.75,-1.367,2.63)
    for(const s of sides) {
      g.box(steel,[.474,.471,1.563],[s*.935,.769,-.402],.096)
      for(const d of sides)g.box(dark,[.512,.498,.078],[s*.946,.765,-.392+d*.51])
      g.box(ink,[.573,.119,1.527],[s*1.046,1.233,-2.44],.044)
    }
    stairs(g,1.179,.441,-1.56,.893)
    g.box(0xf7f0db,[1.934,.636,.421],[0,2.198,-1.381],.069)
  }
  for(const s of sides){
    g.box(ink,[.398,.247,.073],[s*.993,1.034,-3.711],.037)
    g.box(ivory,[.302,.132,.018],[s*.967,1.034,-3.759])
    g.box(orange,[.068,.132,.022],[s*1.151,1.034,-3.758])
  }
  g.box(ink,[.94,.284,.23],[0,.817,-3.685],.021)
  g.finish(root,'Truck front frame')
  const rear=tandem.map(z=>axle(back,g,z+offset,half,r,tyre,false,articulated?yellow:steel))
  const floor=articulated?1.759:1.514
  g.box(ink,[1.606,.631,4.372],[0,floor-.49,1.182+offset],.08)
  for(const s of sides){
    g.box(steel,[.54,.09,3.37],[s*1.089,floor-.096,1.913+offset])
    g.box(ink,[.57,.69,.082],[s*half,r*.658,3.497+offset])
    g.box(color,[.503,.082,.021],[s*half,.339,3.547+offset])
  }
  guards(g,.937,floor-.352,3.517+offset,.571)
  g.finish(back,'Tandem bogie and mud flaps')
  const tip=pivot(back,'Tip body',0,floor,3.37+offset)
  const hinge=ram(back,[0,floor-.464,-.368+offset],tip,[0,.033,-2.932],.166)
  const w=articulated?1.422:1.227
  const length=articulated?4.008:4.352
  g.box(worn,[w*2,.15,length+.229],[0,.026,-length*.5+.114],.028)
  g.box(color,[w*2,1.58,.145],[0,.792,-length],.058)
  g.box(color,[w*2,.147,.906],[0,1.55,-length-.348],.052)
  for(const s of sides) {
    g.profile(color,.136,s*w,[[-length,.02],[-length,1.399],[-length+.465,1.257],[.175,1.257],[.225,.085]],.026)
    g.box(ink,[.085,.184,length],[s*(w+.074),.323,-length*.5+.09])
    g.box(color,[.192,.114,length+.26],[s*w,1.259,-length*.5+.105])
    for(let i=0;i<5;i++)g.box(color,[.137,1.146,.091],[s*(w+.117),.652,-length+.213+i*(length-.23)/4],.018)
  }
  g.finish(tip,'Reinforced tipper box')
  const flap=pivot(tip,'Drop gate',0,1.233,.16)
  g.box(color,[2*w-.158,1.148,.102],[0,-.557,0],.034)
  for(const s of sides)g.box(ink,[.101,1.166,.139],[s*w*.814,-.543,.015])
  g.box(ink,[w*1.963,.088,.19],[0,-1.077,.037])
  guards(g,w*.46,-.672,.073,.642)
  for(let i=-2;i<=2;i++)g.box(orange,[.085,.761,.075],[i*w*.293,-.517,.052])
  g.box(ink,[.94,.288,.1],[0,-.317,.1],.025)
  g.finish(flap,'Tailboard')
  truckPlates(root,flap)
  if(articulated) {
    // New stone for the holes: pale and angular, unlike the dark rounded
    // rocks the excavator lifted out.
    g.box(0xa79a88,[w*1.85,.888,length*.925],[0,.449,-length*.512],.113)
    for(let i=0;i<30;i++) {
      const side=Math.sin(i*17.9),z=Math.cos(i*1.39)
      g.add([0xd8d0c2,0xc4baa9,0xe6dfd2,0xb8ad9b][i%4],new T.OctahedronGeometry(.25)
        .scale(1.2,.8,1.3).rotateY(i*.7).rotateX(i*.3).translate(side*w*.66,.93+.24*(1-Math.abs(side*z)),-length*(.5+z*.322)))
    }
  } else {
    // Fine gravel, heaped along the middle of the bed.
    const heap=new T.CylinderGeometry(1,1,length*.9,18,1,false,0,Math.PI).rotateZ(Math.PI/2).rotateY(Math.PI/2)
      .scale(1,.55,1).translate(0,.86,-length*.5)
    g.add(0xd9c7a4,heap)
    g.box(0xcbb791,[w*1.86,.86,length*.92],[0,.43,-length*.51],.1)
    for(let i=0;i<14;i++)g.add(0xe7d8b8,new T.SphereGeometry(.16,6,4).scale(1.4,.5,1.2)
      .translate(Math.sin(i*2.1)*w*.55,1.08+.1*Math.cos(i*3),-length*(.12+.76*i/13)))
  }
  const cargo=g.finish(tip,articulated?'Stone cargo':'Gravel cargo')
  cargo.position.y=.104
  // White reverse lamps either side of the tailboard.
  const lamps=new Parts()
  for(const s of sides)lamps.box(0xffffff,[.2,.12,.04],[s*(w-.12),floor-.5,3.53+offset],.02)
  const reversing=lamps.finish(back,'Reverse lamps',new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}))
  return (time,distance,steer,work,load,pose)=>{
    if(articulated)back.rotation.y=steer*.361
    front(distance,steer)
    for(const turn of rear)turn(distance,steer)
    const lift=pose.tilt>=0?pose.tilt:ease(work,.085,.431)-ease(work,.68,.98)
    const jitter=pose.shake*.035*Math.sin(time*47)
    tip.rotation.x=lift*.909+jitter+.25*Math.sin(Math.PI*Math.min(1,pose.answer))
    flap.rotation.x=-1.489*Math.min(1,lift*1.6)+jitter*3
    hinge()
    cargo.visible=load>.005
    cargo.scale.y=Math.max(.015,load)
    cargo.scale.z=.48+.52*load
    reversing.visible=pose.reverse&&Math.sin(time*5)>-.6
    beacon(time,pose.active)
  }
}

function compact(root:T.Group,dozer:boolean):Rig {
  const g=new Parts(),color=dozer?yellow:orange
  contactShade(root,dozer?-.145:0,dozer?3.86:4.71,dozer?[[1.015,0,.482,1.57]]:[[1.015,1.461,.398,.596],[0,-1.42,1.38,.58]])
  const rig=dozer?tracks(root,g,1.015,1.19,.671,color):axle(root,g,1.461,1.015,.664,.455,false,yellow)
  const x=dozer?1.118:1.009
  const z=dozer?-.642:1.547
  g.box(ink,[1.866,.45,3.537],[0,.884,dozer?0:.545],.1)
  g.profile(color,1.852,0,[[z-.981,1],[z-.934,1.569],[z-.717,1.917],[z+.674,1.918],[z+.889,1.68],[z+.933,1.008]],.053)
  g.box(color,[2.192,.218,dozer?3.141:2.998],[0,1.308,dozer?0:.874],.06)
  const beacon=cabin(root,g,0,1.381,dozer?.667:.021,1.661,1.481,1.756,color,root)
  stack(g,.688,1.617,z+(dozer?-.171:.293),1.218)
  for(const s of sides){
    g.bar(color,.039,[x*s,1.415,z-.465],[x*s,1.972,z-.465])
    g.bar(color,.039,[x*s,1.415,z+.467],[x*s,1.972,z+.467])
    g.bar(color,.039,[x*s,1.972,z-.465],[x*s,1.972,z+.467])
    g.box(ink,[.051,.344,1.164],[s*.949,1.623,z-.087])
    for(let i=0;i<6;i++)g.box(worn,[.06,.31,.038],[s*.974,1.617,z-.54+i*.18])
  }
  guards(g,.697,1.16,dozer?1.819:2.549)
  vents(g,1.397,1.507,dozer?-1.617:2.503,6)
  if(dozer) {
    const rocker=pivot(root,'Push frame',0,.548,.587)
    const arms=sides.map(s=>ram(root,[s*.903,1.653,-1.185],rocker,[s*1.135,.628,-2.87],.086))
    g.finish(root,'Dozer engine and cab')
    for(const s of sides) {
      g.bar(dark,.117,[s*1.356,0,0],[s*1.356,.036,-2.94])
      g.bar(yellow,.102,[s*1.356,.012,-1.687],[s*1.356,.567,-2.927])
      g.profile(color,.11,s*1.629,[[-3.224,-.429],[-3.274,-.41],[-3.185,.844],[-2.801,.804],[-2.844,-.321]])
    }
    g.profile(color,3.223,0,[[-3.206,-.434],[-3.003,-.224],[-2.968,.304],[-3.129,.811],
      [-2.877,.811],[-2.759,.316],[-2.781,-.274],[-2.907,-.441]],.021)
    g.box(steel,[3.369,.181,.132],[0,-.392,-3.216],.019,.265)
    for(let i=-7;i<=7;i++)g.bar(ink,.027,[i*.21,-.376,-3.319],[i*.21,-.376,-3.263],6)
    g.box(yellow,[3.392,.108,.215],[0,.799,-3.043],.029)
    guards(g,1.362,.689,-3.153,.404,-1)
    g.finish(rocker,'Curved blade and wear strip')
    return (time,distance,steer,work,_load,pose)=>{
      beacon(time,pose.active)
      rig(distance,steer)
      const down=pose.blade>=0?pose.blade:ease(work,.016,.146)-ease(work,.759,.983)
      rocker.rotation.x=.154*(1-down)+.35*Math.sin(Math.PI*Math.min(1,pose.answer))
      for(const update of arms)update()
    }
  }
  stairs(g,1.106,.337,.123,1.009)
  g.finish(root,'Compactor and cab')
  const fork=pivot(root,'Drum pivot',0,0,-.393)
  for(const s of sides){
    g.profile(yellow,.154,1.18*s,[[-1.803,.523],[-1.799,1.104],[-.427,1.173],
      [-.122,1.483],[.16,1.184],[-.24,.605]],.049)
    g.bar(ink,.251,[s*1.23,.857,-1.027],[s*1.31,.857,-1.027],18)
    g.bar(steel,.113,[s*1.31,.857,-1.027],[s*1.363,.857,-1.027],12)
  }
  g.box(ink,[2.566,.232,.159],[0,.936,-1.975],.026)
  guards(g,.865,.96,-2.058,.461,-1)
  g.finish(fork,'Scraper and yoke')
  const barrel=pivot(fork,'Drum',0,.858,-1.027)
  g.bar(0x9dabaf,.854,[-1.063,0,0],[1.063,0,0],40)
  for(const s of sides) {
    g.bar(worn,.798,[s*1.063,0,0],[s*1.076,0,0],36)
    g.bar(dark,.531,[s*1.076,0,0],[s*1.098,0,0],26)
    for(let i=0;i<10;i++) {
      const a=tau*i/10, y=.656*Math.sin(a),z=.656*Math.cos(a)
      g.bar(steel,.045,[s*1.076,y,z],[s*1.113,y,z],7)
    }
  }
  g.box(worn,[2.101,.009,.047],[0,.855,0])
  g.finish(barrel,'Steel drum and seam',new T.MeshStandardMaterial({vertexColors:true,roughness:.386,metalness:.429}))
  return (time,distance,steer,_work,_load,pose)=>{
    beacon(time,pose.active)
    rig(distance,steer)
    fork.rotation.y=-steer*.298
    barrel.rotation.x=-distance/.854
    // The vibrating drum shakes three centimetres, enough to see from the
    // drive camera; the cab stays still.
    fork.position.y=.03*Math.sin(time*57)*pose.shake
    fork.position.x=.012*Math.sin(time*43)*pose.shake
  }
}

export function makeRoadMachine(kind:MachineKind) {
  const root=new T.Group()
  root.name='Road crew · '+kind
  const pose=kind==='tracked'||kind==='wheeled'?excavator(root,kind==='tracked'):
    kind==='hauler'||kind==='truck'?tipper(root,kind==='hauler'):compact(root,kind==='dozer')
  let time=0,distance=0
  const rest=restPose()
  function update(dt:number,speed:number,steer:number,work:number,load=1,extra?:Partial<Pose>) {
    time+=dt
    distance+=speed*dt
    pose(time,distance,T.MathUtils.clamp(steer,-1,1),T.MathUtils.clamp(work,0,1),T.MathUtils.clamp(load,0,1),
      extra?{...rest,...extra}:rest)
  }
  update(0,0,0,0)
  return {root,update,kind,cab:root.userData.cab as Cab}
}
