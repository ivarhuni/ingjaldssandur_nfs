import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { fastNormals } from './fast-normals'
import { bend, bolts, door, drum, headlamp, joint, ladder, lamp, louvres, mudguard, pipework, rail, strip } from './machine-details'
import { Machined as Parts, settle } from './machine-parts'
import { Parts as Plain, pivot, dark, steel, yellow, ivory, tau, type Point } from './story-machinery-parts'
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

const bright=0xdce8ef, black=0x131722, seam=0x141c26
// Handrails and warning paint are yellow, except on what is yellow already.
const loud=(color:number)=>color===yellow?ink:yellow
const mirror=(p:Point[],s:number)=>p.map(([x,y,z]):Point=>[x*s,y,z])

function excavator(root:T.Group,tracked:boolean):Rig {
  const hull=new Parts(),color=tracked?yellow:orange
  contactShade(root,0,3.85,tracked?[[1.14,0,.451,1.997]]:[[1.107,-1.274,.408,.497],[1.107,1.274,.408,.497]])
  // A cast frame with four legs, the slewing ring and its circle of bolts.
  if(tracked) {
    hull.box(ink,[1.34,.32,1.46],[0,.735,0],.05)
    for(const d of sides)hull.box(ink,[1.86,.25,.40],[0,.655,d*.66],.04)
    for(const d of sides)hull.box(charcoal,[.62,.18,.05],[0,.74,d*.745],.012)
  } else {
    hull.box(ink,[.90,.46,3.62],[0,.735,0],.035)
    for(const d of sides) {
      hull.box(ink,[1.80,.23,.29],[0,.695,d*1.768],.03)
      hull.box(orange,[.90,.16,.06],[0,.735,d*1.835],.012)
      for(const s of sides)headlamp(hull,[s*.30,.735,d*1.872],d,.16,.085)
    }
  }
  hull.bar(charcoal,.90,[0,.86,0],[0,1.02,0],56)
  hull.bar(ink,.80,[0,1.02,0],[0,1.12,0],56)
  for(let i=0;i<30;i++) {
    const t=tau*i/30
    hull.bar(steel,.019,[.855*Math.cos(t),1.02,.855*Math.sin(t)],[.855*Math.cos(t),1.045,.855*Math.sin(t)],6)
  }
  const groundRig=tracked?[tracks(root,hull,1.14,1.515,.62,color)]:
    [-1.274,1.274].map(z=>axle(root,hull,z,1.107,.544,.5,z<0,steel))
  let outriggers:((legs:number)=>void)|undefined
  if(!tracked) {
    for(const s of sides) {
      for(const d of sides)mudguard(hull,ink,s*1.107,.54,.544,d*1.274,.598,-4,184,s)
      // Between the wheels: a tank on one side, a tool box on the other, and the way up.
      if(s>0)drum(hull,ink,[.93,.79,0],.20,1.02,steel)
      else { hull.box(orange,[.42,.40,1.06],[-.90,.79,0],.02); door(hull,orange,-1.108,-1,[.62,.96],[-.46,.46]) }
      ladder(hull,s*1.20,.42,.94,0,.46,3,s)
    }
    outriggers=legs(root)
  }
  hull.finish(root,'Undercarriage')
  const swivel=pivot(root,'Turntable',0,1.18,0)
  const g=new Parts()
  const tail=(k:number):[number,number][]=>[[-1.31+k,.98],[-1.31+k,1.44],[-1.20+k*.8,1.62-k*.5],[-.98+k*.5,1.74-k],[-.60,1.80-k],[.60,1.80-k],[.98-k*.5,1.74-k],[1.20-k*.8,1.62-k*.5],[1.31-k,1.44],[1.31-k,.98]]
  g.slab(ink,.17,.075,[[-1.30,-1.42],[-1.22,-1.50],[1.22,-1.50],[1.30,-1.42],[1.30,1.30],[1.10,1.52],[-1.10,1.52],[-1.30,1.30]],.012)
  // The counterweight is one casting, rounded behind, with two eyes to lift it by.
  g.slab(color,.66,.50,tail(0),.045)
  g.slab(ink,.055,.150,tail(.03),.006)
  for(const s of sides)g.pipe(steel,.020,[[s*.52,.84,1.36],[s*.52,.93,1.38],[s*.52,.93,1.48],[s*.52,.84,1.50]],10)
  guards(g,.70,.47,1.858,.50)
  for(const s of sides)g.box(0xe13623,[.13,.07,.03],[s*1.10,.30,1.735],.008)
  // Engine bay: panels with gaps, louvres that breathe on the right, a raised lid with a grid over the fan.
  g.box(ink,[2.56,.60,.98],[0,.46,.52],.02)
  g.box(color,[2.60,.075,.99],[0,.795,.52],.030)
  g.box(color,[1.52,.10,.80],[.10,.870,.53],.040)
  g.box(seam,[1.06,.012,.52],[.06,.925,.53],.004)
  for(let i=0;i<9;i++)g.box(worn,[1.02,.014,.020],[.06,.936,.31+i*.055],.003)
  door(g,color,1.288,1,[.19,.745],[.05,.985],1)
  louvres(g,[1.322,.50,.47],.56,.30,7,'x',1,color)
  door(g,color,-1.288,-1,[.19,.745],[.40,.985],-1)
  louvres(g,[-1.322,.50,.68],.34,.26,6,'x',-1,color)
  // Tank and tool box ahead on the right, stepped to climb, with a grip plate on top.
  g.box(color,[.60,.70,1.40],[1.00,.50,-.74],.035)
  g.box(ink,[.54,.018,1.30],[1.00,.858,-.74],.005)
  for(let i=0;i<9;i++)g.box(worn,[.48,.009,.022],[1.00,.870,-1.29+i*.137],.003)
  door(g,color,1.300,1,[.22,.80],[-1.36,-.76],1)
  g.bar(ink,.055,[1.12,.85,-.24],[1.12,.915,-.24],20)
  g.bar(bright,.062,[1.12,.915,-.24],[1.12,.935,-.24],20)
  g.box(ink,[.46,.03,.18],[1.00,.36,-1.51],.008)
  g.box(ink,[.46,.03,.14],[1.00,.62,-1.49],.008)
  lamp(g,[.84,.95,-1.33],-1,.062)
  const above=loud(color)
  rail(g,above,[[1.26,.86,-1.36],[1.26,1.22,-1.34],[1.26,1.24,-1.24],[1.26,1.24,-.28],[1.26,1.22,-.18],[1.26,.86,-.16]])
  g.bar(above,.014,[1.26,1.05,-1.35],[1.26,1.05,-.17],10)
  rail(g,above,[[.76,.86,-1.38],[.76,1.12,-1.40],[.76,1.16,-1.46],[.76,.86,-1.47]],.015)
  stack(g,1.036,.80,.62,1.0)
  // Cheeks that hold the foot of the boom, and the hoses that climb over it.
  for(const s of sides) {
    g.profile(ink,.050,.37+s*.265,[[-.10,.14],[-.24,.50],[-.38,.56],[-.54,.55],[-.66,.46],[-1.06,.30],[-1.10,.14]],.010)
    g.bar(ink,.10,[.37+s*.24,.396,-.45],[.37+s*.335,.396,-.45],24)
    g.bar(steel,.055,[.37+s*.33,.396,-.45],[.37+s*.35,.396,-.45],18)
    g.bar(ink,.085,[.37+s*.18,.227,-.984],[.37+s*.42,.227,-.984],22)
  }
  for(let i=0;i<4;i++)g.pipe(black,.019,[[.22+i*.10,.18,.0],[.22+i*.10,.44,.02],[.22+i*.10,.74,-.10],[.22+i*.10,.80,-.34],[.22+i*.10,.70,-.58]],14)
  const beacon=cabin(swivel,g,-.713,.165,-.587,1.128,1.828,1.878,color,root)
  g.finish(swivel,'Counterweight and cab')

  // A two-link arm solves for the bucket pivot rather than rotating the
  // entire silhouette. Its teeth stay at gravel level across the cut.
  const boom=pivot(swivel,'Boom',.37,.396,-.45)
  const a=3.08,b=2.42
  // Two webs between wider flanges, as a welded box beam is made. The curve is the plate roller's.
  const under=bend([[.148,-.2],[-.86,.045],[-1.72,.205],[-2.45,.075],[-a-.119,-.152]]), over=bend([[.168,.222],[-.72,.545],[-1.52,.770],[-2.18,.612],[-a-.123,.161]])
  g.profile(color,.375,0,[...under,...over.slice().reverse()],.004)
  strip(g,color,.435,0,under,.020,1)
  strip(g,color,.435,0,over,.020,-1)
  for(const s of sides) {
    // A doubler where the cylinder pushes, weld beads, and the eye of the push rod.
    g.profile(color,.014,s*.196,[[-1.10,.20],[-1.36,.62],[-1.62,.69],[-1.96,.58],[-2.02,.30],[-1.62,.215]],.004)
    g.pipe(steel,.007,over.map(([z,y]):Point=>[s*.190,y-.012,z]),26)
    g.pipe(steel,.007,under.map(([z,y]):Point=>[s*.190,y+.012,z]),26)
    pipework(g,[[s*.13,.34,.06],[s*.13,.53,-.45],[s*.13,.78,-1.16],[s*.13,.845,-1.62],[s*.13,.70,-2.10],[s*.13,.38,-2.70],[s*.13,.215,-3.0]],2,.052,[1,0,0],[1,2,4,5],.0125)
    g.profile(ink,.028,s*.062,[[-1.40,.74],[-1.50,.87],[-1.64,.87],[-1.76,.72]],.004)
    g.box(0xe13623,[.010,.055,.20],[s*.206,.42,-2.35],.002)
  }
  g.bar(ink,.088,[-.375,.192,-1.612],[.375,.192,-1.612],26)
  g.bar(steel,.045,[-.40,.192,-1.612],[.40,.192,-1.612],18)
  lamp(g,[-.275,.60,-1.02],-1,.055)
  g.box(ink,[.10,.02,.05],[-.235,.515,-1.00],.004)
  joint(g,0,0,.47,.15)
  joint(g,0,-a,.46,.14)
  g.finish(boom,'Banana boom and delivery lines')
  const push=sides.map(s=>ram(swivel,[.37+s*.31,.227,-.984],boom,[s*.31,.192,-1.612],.078))
  const stick=pivot(boom,'Dipper',0,0,-a)
  const lower=bend([[.371,-.169],[-.35,-.205],[-1.03,-.212],[-1.75,-.165],[-b-.094,-.107]],10), upper=bend([[.503,.126],[.18,.215],[-.133,.289],[-1.2,.228],[-b-.105,.145]],10)
  g.profile(color,.255,0,[...lower,...upper.slice().reverse()],.004)
  strip(g,color,.312,0,lower,.017,1)
  strip(g,color,.312,0,upper,.017,-1)
  for(const s of sides) {
    g.pipe(steel,.006,upper.map(([z,y]):Point=>[s*.130,y-.010,z]),22)
    g.profile(color,.012,s*.134,[[.34,-.12],[.42,.10],[.06,.20],[-.36,.20],[-.42,-.16],[-.1,-.165]],.003)
    pipework(g,[[s*.165,.11,.02],[s*.165,.12,-.55],[s*.165,.10,-1.20],[s*.165,.07,-1.75]],2,.040,[0,1,0],[1,2],.011)
    g.profile(ink,.026,s*.062,[[-.58,-.17],[-.64,-.275],[-.80,-.275],[-.88,-.17]],.004)
    g.profile(ink,.026,s*.062,[[.30,.10],[.38,.17],[.52,.16],[.55,.02]],.004)
  }
  g.box(ink,[.10,.05,.20],[0,.262,-.42],.01)
  joint(g,0,-b,.40,.105)
  g.finish(stick,'Dip arm')
  const ram2=ram(boom,[0,.786,-1.57],stick,[0,.092,.44],.082)
  const scoop=pivot(stick,'Bucket',0,0,-b)
  // A rolled shell between two thick cheeks, with a bolted lip, wear strips and five teeth in their holders.
  const shell=bend([[-.381,.067],[-.452,-.252],[-.421,-.51],[-.196,-.741],[.20,-.742],[.659,-.734]],18), lining=bend([[-.330,.071],[-.398,-.250],[-.366,-.488],[-.168,-.690],[.20,-.692],[.637,-.690]],18)
  g.profile(charcoal,.990,0,[...shell,...lining.slice().reverse()],.004)
  for(const x of [-.34,0,.34])strip(g,ink,.075,x,shell.slice(5),.014,1)
  g.bar(ink,.034,[-.52,.060,-.362],[.52,.060,-.362],16)
  for(const s of sides){
    g.profile(charcoal,.034,s*.508,[[-.404,.080],[-.472,-.262],[-.440,-.520],[-.205,-.756],[.653,-.752],[.560,-.62],[.185,-.252],[.118,.062]],.006)
    // The cutter along the open edge has been to the stone often enough to shine.
    g.profile(steel,.026,s*.534,[[.653,-.752],[.700,-.735],[.250,-.232],[.180,.070],[.118,.062],[.185,-.252],[.560,-.62]],.005)
    bolts(g,[s*.546,-.55,.50],[s*.546,-.06,.17],4,[s,0,0],.017)
    g.profile(ink,.040,s*.150,[[-.420,-.03],[-.405,.115],[-.300,.155],[-.12,.115],[.085,.050],[.085,-.050],[-.05,-.085],[-.30,-.12],[-.44,-.14]],.008)
    g.bar(ink,.088,[s*.110,0,0],[s*.205,0,0],24)
    g.bar(steel,.046,[s*.200,0,0],[s*.222,0,0],18)
    g.bar(ink,.062,[s*.110,.081,-.303],[s*.205,.081,-.303],20)
  }
  g.box(steel,[1.055,.040,.190],[0,-.735,.595],.010)
  for(let i=-2;i<=2;i++) {
    g.profile(charcoal,.092,i*.215,[[.500,-.690],[.690,-.698],[.745,-.722],[.745,-.768],[.690,-.780],[.520,-.782]],.008)
    g.profile(steel,.070,i*.215,[[.720,-.712],[.930,-.758],[.930,-.772],[.720,-.782]],.006)
    g.bar(steel,.011,[i*.215-.056,-.742,.700],[i*.215+.056,-.742,.700],8)
  }
  g.finish(scoop,'Digging bucket and five teeth')
  const ram3=ram(stick,[0,-.216,-.72],scoop,[0,.081,-.303],.056)
  const load=new Plain()
  if(tracked) {
    // Keep the pale crown above the sloping side plates as the bucket curls.
    load.add(stone[2],new T.IcosahedronGeometry(1).rotateY(.48).scale(.146,.39,.272).translate(.324,-.26,.421))
    load.add(stone[1],new T.IcosahedronGeometry(1).rotateY(-.32).scale(.247,.209,.24).translate(.012,-.415,.372))
    load.add(stone[3],new T.IcosahedronGeometry(1).rotateY(.64).scale(.144,.263,.19).translate(-.316,-.37,.34))
  } else load.oval(0x876846,[.47,.283,.352],[0,0,0])
  const soil=load.finish(scoop,'Excavated soil',new T.MeshStandardMaterial({vertexColors:true,roughness:.92}))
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
    for(const reach of push)reach()
    ram2();ram3()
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
  g.bar(ink,.075,[0,0,0],[0,-length*.62,0],18)
  g.bar(orange,.084,[0,-.08,0],[0,-.26,0],18)
  g.bar(ink,.082,[0,-length*.62+.03,0],[0,-length*.62-.02,0],18)
  g.bar(steel,.050,[0,-.15,0],[0,-length+.04,0],16)
  g.bar(ink,.090,[0,0,-.085],[0,0,.085],20)
  // The pad sits level when the leg is planted at 45 degrees.
  const pad=new Parts()
  pad.box(steel,[.42,.045,.42],[0,.0225,0],.012)
  pad.box(ink,[.44,.045,.44],[0,-.0375,0],.012)
  for(const d of [-.14,.14]) {
    pad.profile(ink,.022,d*.55,[[-.13,.04],[-.05,.13],[.05,.13],[.13,.04]],.004)
    pad.box(ink,[.30,.05,.018],[0,.06,d],.004)
  }
  pad.bar(steel,.030,[-.12,.09,0],[.12,.09,0],14)
  const disc=pad.finish(root,'pad')
  const arm=g.finish(root,'arm')
  root.remove(disc,arm)
  const geometry=mergeGeometries([arm.geometry,disc.geometry.rotateZ(-outriggerPlanted).translate(0,-length,0)])
  const leg=new T.InstancedMesh(geometry,arm.material,4)
  leg.name='Outrigger legs'
  leg.boundingSphere=new T.Sphere(new T.Vector3(0,.4,0),2.6)
  root.add(leg)
  const m=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler(),at=new T.Vector3(),scale=new T.Vector3(1,1,1)
  let last=-1
  return (planted:number)=>{
    if(planted===last)return
    last=planted
    const angle=outriggerFolded+(outriggerPlanted-outriggerFolded)*ease(planted,0,1)
    let i=0
    // The left legs are the right ones turned about.
    for(const s of sides)for(const d of sides) {
      e.set(0,s<0?Math.PI:0,angle,'YZX')
      leg.setMatrixAt(i++,m.compose(at.set(s*.846,.695,d*1.768),q.setFromEuler(e),scale))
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
  const front=axle(root,g,-2.455,half,r,tyre,!articulated,articulated?yellow:ivory)
  // Two rails with cross members, seen through every gap.
  for(const s of sides)g.box(ink,[.10,.30,3.70],[s*.44,r+.24,-1.85],.012)
  for(const z of [-3.4,-2.1,-1.1,-.3])g.box(ink,[.80,.18,.10],[0,r+.22,z],.012)
  g.box(charcoal,[.62,.62,1.10],[0,r+.34,-2.75],.08)
  g.bar(charcoal,.17,[0,r+.16,-2.2],[0,r+.10,-1.2],22,.13)
  g.bar(steel,.045,[0,r+.08,-1.25],[0,r+.02,-.1],14)
  const beacon=articulated?
    cabin(root,g,0,1.595,-1.884,1.775,1.661,1.801,cap,root):
    cabin(root,g,0,1.22,-2.584,2.413,2.051,2.07,cap,root)
  if(articulated){
    // A bonnet that falls away so the driver sees the ground, with its lid lines, grille and breathing sides.
    const lid=bend([[-3.72,1.60],[-3.62,1.86],[-3.34,2.03],[-2.70,2.15]],8)
    g.profile(yellow,1.62,0,[[-3.68,1.14],[-3.735,1.36],...lid,[-2.62,2.13],[-2.60,1.24]],.040)
    for(const s of sides) {
      strip(g,ink,.016,s*.42,lid,.014,-1)
      louvres(g,[s*.862,1.66,-3.08],.62,.40,7,'x',s,yellow)
      g.box(seam,[.006,.012,.90],[s*.852,1.36,-3.12],.001)
      g.bar(ink,.014,[s*.868,1.42,-2.76],[s*.868,1.52,-2.76],8)
    }
    louvres(g,[0,1.50,-3.785],1.12,.50,8,'z',-1,yellow)
    g.box(ink,[2.24,.32,.34],[0,1.00,-3.60],.045)
    for(const s of sides) {
      headlamp(g,[s*.80,1.05,-3.785],-1,.30,.17)
      g.bar(ink,.055,[s*.42,.90,-3.78],[s*.42,.90,-3.88],16)
      // Wide guards over the front wheels, a deck with a grip and a rail to hold.
      mudguard(g,yellow,s*half,.68,r,-2.455,.895,-6,186,s)
      g.box(ink,[.66,.050,.96],[s*1.13,1.655,-1.25],.012)
      for(let i=0;i<7;i++)g.box(worn,[.58,.010,.020],[s*1.13,1.684,-1.63+i*.127],.003)
      g.box(ink,[.48,.42,.62],[s*1.10,1.30,-1.12],.04)
      rail(g,ink,[[s*1.40,1.68,-1.70],[s*1.40,2.18,-1.70],[s*1.40,2.22,-1.58],[s*1.40,2.22,-.98],[s*1.40,2.18,-.86],[s*1.40,1.68,-.86]])
      g.bar(ink,.013,[s*1.40,1.95,-1.70],[s*1.40,1.95,-.86],9)
      g.bar(ink,.083,[s*.643,.784,-1.225],[s*.482,.781,-.45],20)
      g.bar(bright,.046,[s*.482,.781,-.45],[s*.44,.781,.201],16)
      drum(g,ink,[s*.62,1.24,-.62],.15,.42,steel)
    }
    stack(g,1.10,1.68,-1.52,1.70)
    // The joint in the middle: two forks round a post.
    g.bar(charcoal,.30,[0,.62,-.755],[0,1.42,-.755],36)
    g.bar(steel,.16,[0,.57,-.755],[0,1.47,-.755],26)
    for(const y of [.72,1.32])g.slab(charcoal,.12,y,[[-.42,-1.35],[.42,-1.35],[.36,-.62],[.20,-.44],[-.20,-.44],[-.36,-.62]],.012)
    for(let i=0;i<3;i++)g.pipe(black,.024,[[-.12+i*.12,1.42,-1.30],[-.12+i*.12,1.62,-.95],[-.12+i*.12,1.60,-.55],[-.12+i*.12,1.36,-.25]],12)
    stairs(g,1.33,.52,-1.16,1.06)
  } else {
    // A square nose with pressed panels, slats and a deep bumper.
    g.box(color,[2.44,.66,.34],[0,1.15,-3.51],.050)
    g.box(color,[2.30,.060,.30],[0,1.515,-3.515],.020)
    louvres(g,[0,1.20,-3.70],1.22,.40,6,'z',-1,color)
    g.box(bright,[1.30,.022,.014],[0,1.435,-3.712],.004)
    g.box(ink,[2.47,.34,.34],[0,.68,-3.60],.050)
    g.box(seam,[1.30,.13,.03],[0,.62,-3.775],.008)
    g.box(ink,[2.30,.10,.22],[0,.46,-3.56],.030)
    for(const s of sides) {
      headlamp(g,[s*.94,1.02,-3.70],-1,.32,.19)
      headlamp(g,[s*.86,.70,-3.775],-1,.17,.10)
      g.box(orange,[.050,.17,.05],[s*1.155,1.02,-3.70],.012)
      g.bar(steel,.012,[s*.70,1.60,-3.72],[s*.70,1.60,-3.76],8)
      mudguard(g,ink,s*1.03,.46,r,-2.455,.675,-4,184,s)
      ladder(g,s*1.19,.44,1.06,-3.24,.32,3,s)
      // A door that goes down over the steps, and a wind deflector behind the pillar.
      door(g,color,s*1.205,s,[1.26,1.62],[-3.42,-2.44],1)
      g.profile(ink,.020,s*1.235,[[-3.46,1.70],[-3.40,2.95],[-3.30,2.95],[-3.33,1.70]],.004)
      drum(g,s>0?steel:ink,[s*.93,.79,-.42],s>0?.27:.20,s>0?1.35:.80,s>0?ink:steel)
      if(s<0)for(const z of [.10])g.box(ink,[.42,.36,.30],[s*.93,.79,z],.02)
      // Horns on the roof.
      g.bar(bright,.018,[s*.42,3.50,-2.92],[s*.42,3.50,-3.20],16,.020)
      g.bar(bright,.020,[s*.42,3.50,-3.20],[s*.42,3.50,-3.36],18,.055)
      g.bar(ink,.014,[s*.42,3.42,-3.05],[s*.42,3.50,-3.05],8)
      // A rail along the side to keep bicycles out.
      for(const y of [.62,.82])g.box(steel,[.030,.085,1.0],[s*1.20,y,.42],.008)
    }
    stack(g,1.023,.95,-1.37,2.30)
    // Behind the cab: a spare wheel lying in its cradle and the tank for the tipping gear.
    g.box(ink,[1.90,.08,.40],[0,1.30,-1.32],.012)
    drum(g,ink,[-.70,1.62,-1.32],.21,.30,steel)
    g.bar(black,.46,[.10,1.42,-1.34],[.10,1.64,-1.34],36)
    g.bar(worn,.27,[.10,1.41,-1.34],[.10,1.655,-1.34],28)
    for(const s of sides)g.box(ink,[.07,.95,.06],[s*.98,1.75,-1.30],.012)
    g.box(ink,[2.03,.07,.06],[0,2.22,-1.30],.012)
    for(let i=-3;i<=3;i++)g.box(ink,[.022,.88,.022],[i*.26,1.76,-1.30],.004)
  }
  g.box(ink,[.92,.27,.05],[0,.817,articulated?-3.772:-3.778],.008)
  g.finish(root,'Truck front frame')
  const rear=tandem.map(z=>axle(back,g,z+offset,half,r,tyre,false,articulated?yellow:ivory))
  const floor=articulated?1.759:1.514
  for(const s of sides) {
    g.box(ink,[.13,.34,4.42],[s*.46,floor-.34,1.18+offset],.014)
    // Springs or walking beams, chocks and the stop the body comes down on.
    const middle=(tandem[0]+tandem[1])/2+offset
    if(articulated)g.profile(charcoal,.15,s*.72,[[tandem[0]+offset-.2,r-.10],[tandem[0]+offset-.2,r+.12],[middle-.25,r+.30],[middle+.25,r+.30],[tandem[1]+offset+.2,r+.12],[tandem[1]+offset+.2,r-.10],[middle,r+.02]],.03)
    else for(let i=0;i<7;i++)g.box(charcoal,[.085,.022,1.55-i*.17],[s*.66,r+.30-i*.026,middle],.005)
    g.bar(ink,.11,[s*.44,r+.22,middle],[s*.82,r+.22,middle],24)
    g.box(black,[.20,.07,.30],[s*.55,floor-.135,-.4+offset],.012)
    for(const z of tandem) {
      mudguard(g,ink,s*half,articulated?.62:.48,r,z+offset,r+.095,articulated?(z===tandem[0]?62:8):(z===tandem[0]?48:4),articulated?(z===tandem[0]?176:116):(z===tandem[0]?176:132),s)
    }
    // A rubber flap with a weight along its foot, and the lamps on their beam.
    g.box(black,[.57,.62,.018],[s*half,r*.70,3.53+offset],.004)
    g.box(steel,[.50,.045,.028],[s*half,r*.70-.27,3.535+offset],.006)
    g.box(ink,[.62,.17,.10],[s*(half-.12),floor-.53,3.49+offset],.014)
    for(const [i,hex] of ([[-1,0xe13623],[0,0xe13623],[1,orange]] as const)) {
      g.bar(ink,.062,[s*(half-.12)+i*.165-.02,floor-.53,3.53+offset],[s*(half-.12)+i*.165-.02,floor-.53,3.555+offset],20)
      g.bar(hex,.052,[s*(half-.12)+i*.165-.02,floor-.53,3.55+offset],[s*(half-.12)+i*.165-.02,floor-.53,3.568+offset],20,.046)
    }
    g.bar(ink,.10,[s*.36,floor-.02,3.37+offset],[s*.62,floor-.02,3.37+offset],24)
    g.bar(steel,.055,[s*.60,floor-.02,3.37+offset],[s*.66,floor-.02,3.37+offset],18)
  }
  for(const z of [-.75,.3,1.3,2.4,3.42])g.box(ink,[.84,.20,.11],[0,floor-.36,z+offset],.012)
  g.box(ink,[2*half+.30,.14,.12],[0,floor-.66,3.44+offset],.014)
  guards(g,.44,floor-.36,3.50+offset,.52)
  drum(g,ink,[-.72,floor-.62,-.62+offset],.16,.56,steel)
  g.finish(back,'Tandem bogie and mud flaps')
  const tip=pivot(back,'Tip body',0,floor,3.37+offset)
  const hinge=ram(back,[0,floor-.464,-.368+offset],tip,[0,.033,-2.932],.166)
  const w=articulated?1.422:1.227
  const length=articulated?4.008:4.352
  // The body: a floor on bearers, sides with box ribs and a rolled top, a canopy that shields the cab.
  g.box(worn,[w*2,.05,length+.229],[0,.076,-length*.5+.114],.008)
  for(const s of sides)g.box(ink,[.14,.20,length+.10],[s*.46,-.045,-length*.5+.05],.014)
  for(let i=0;i<7;i++)g.box(color,[w*2-.05,.10,.10],[0,.005,-length+.18+i*(length-.10)/6],.012)
  g.box(color,[w*2,1.52,.045],[0,.80,-length],.010)
  for(let i=-2;i<=2;i++)g.box(color,[.13,1.34,.10],[i*w*.38,.78,-length-.055],.018)
  g.box(color,[w*2+.06,.16,.16],[0,1.52,-length-.02],.035)
  g.box(color,[w*2,.045,.98],[0,1.585,-length-.46],.012)
  for(let i=-2;i<=2;i++)g.box(color,[.10,.075,.92],[i*w*.40,1.640,-length-.45],.014)
  g.box(color,[w*2+.02,.13,.06],[0,1.575,-length-.94],.018)
  for(const s of sides) {
    g.profile(color,.045,s*w,[[-length,.04],[-length,1.44],[-length+.465,1.257],[.175,1.257],[.225,.085]],.006)
    g.box(ink,[.085,.17,length-.05],[s*(w+.050),.150,-length*.5+.06],.018)
    g.box(color,[.155,.125,length+.22],[s*(w+.012),1.262,-length*.5+.105],.030)
    for(let i=0;i<7;i++) {
      const z=-length+.17+i*(length-.16)/6
      g.profile(color,.105,s*(w+.075),[[z-.060,.235],[z-.050,1.200],[z+.050,1.200],[z+.060,.235]],.014)
    }
    // Amber reflectors, a step to look in by and the hinge of the gate.
    for(const t of [.18,.5,.82])g.box(orange,[.010,.045,.105],[s*(w+.096),.150,-length*t],.003)
    if(!articulated||s>0)for(let i=0;i<4;i++)g.box(steel,[.060,.026,.30],[s*(w+.155),.32+i*.26,-length+.46],.006)
    g.profile(ink,.050,s*(w-.02),[[-.02,1.18],[.02,1.36],[.20,1.33],[.24,1.18],[.16,1.12]],.008)
    g.bar(steel,.034,[s*(w-.08),1.233,.16],[s*(w+.06),1.233,.16],16)
    g.bar(ink,.045,[s*(w+.03),.10,.13],[s*(w+.03),.40,.17],14)
  }
  if(articulated)for(const s of sides)g.box(0xe13623,[.012,.10,.42],[s*(w+.142),.72,-length*.5],.002)
  g.finish(tip,'Reinforced tipper box')
  const flap=pivot(tip,'Drop gate',0,1.233,.16)
  g.box(color,[2*w-.110,1.148,.045],[0,-.557,-.02],.010)
  g.box(color,[2*w-.10,.13,.11],[0,-.060,.020],.030)
  g.box(ink,[2*w-.10,.10,.13],[0,-1.085,.025],.020)
  for(let i=-3;i<=3;i++)g.box(color,[.095,.92,.075],[i*w*.292,-.572,.030],.016)
  for(const s of sides) {
    g.box(ink,[.085,1.166,.125],[s*(w-.09),-.543,.012],.018)
    g.bar(steel,.030,[s*(w-.15),-1.085,.05],[s*(w-.02),-1.085,.05],16)
  }
  guards(g,w*.52,-.80,.090,.50)
  g.box(ink,[.90,.25,.04],[0,-.317,.125],.010)
  g.finish(flap,'Tailboard')
  truckPlates(root,flap)
  const heapOf=new Plain()
  if(articulated) {
    // New stone for the holes: pale and angular, unlike the dark rounded
    // rocks the excavator lifted out.
    heapOf.box(0xa79a88,[w*1.85,.80,length*.925],[0,.449,-length*.512],.113)
    for(let i=0;i<150;i++) {
      const u=(i*.61803)%1,v=(i*.41421)%1,side=2*u-1,z=2*v-1,big=.13+.17*((i*.7548)%1)
      const crown=.92+.34*(1-side*side)*(1-z*z*.8)
      heapOf.add([0xd8d0c2,0xc4baa9,0xe6dfd2,0xb8ad9b][i%4],new T.IcosahedronGeometry(big)
        .scale(1.15,.80,1.25).rotateY(i*.7).rotateX(i*.3).rotateZ(i*1.1).translate(side*w*.80,crown-.03,-length*(.51+z*.41)))
    }
  } else {
    // Fine gravel, heaped along the middle of the bed and raked by the loader's bucket.
    const nx=28,nz=52,heap=new T.PlaneGeometry(w*1.90,length*.94,nx,nz).rotateX(-Math.PI/2)
    const p=heap.attributes.position
    for(let i=0;i<p.count;i++) {
      const x=p.getX(i)/(w*.95),z=p.getZ(i)/(length*.47),grain=Math.sin(i*12.9898)*43758.5453
      p.setY(i,.70+.44*(1-x*x)*(1-z**6)*(1+.12*Math.sin(z*7+1))+.030*(grain-Math.floor(grain)))
    }
    fastNormals(heap)
    heapOf.add(0xcdb993,heap.toNonIndexed().translate(0,0,-length*.5))
    for(let i=0;i<120;i++) {
      const u=(i*.61803)%1*2-1,v=(i*.41421)%1*2-1,y=.70+.44*(1-u*u)*(1-v**6)*(1+.12*Math.sin(v*7+1))
      heapOf.add([0xe7d8b8,0xb9a57f,0xd9c7a4][i%3],new T.IcosahedronGeometry(.028+.035*((i*.7548)%1)).rotateY(i).rotateX(i*.4).translate(u*w*.92,y+.01,-length*(.5+v*.46)))
    }
  }
  const cargo=heapOf.finish(tip,articulated?'Stone cargo':'Gravel cargo',new T.MeshStandardMaterial({vertexColors:true,roughness:.94}))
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
  if(dozer) {
    g.box(ink,[1.10,.42,3.10],[0,.78,-.05],.05)
    g.box(ink,[1.94,.20,.34],[0,.66,.55],.03)
    // Decks over the tracks, with a grip plate and the tank and battery box behind.
    for(const s of sides) {
      g.box(color,[.66,.055,2.30],[s*1.02,1.075,.36],.020)
      g.box(color,[.60,.34,.62],[s*1.03,1.27,1.12],.035)
      door(g,color,s*1.335,s,[1.13,1.41],[.88,1.36],1)
      for(let i=0;i<8;i++)g.box(worn,[.56,.009,.020],[s*1.02,1.107,-.68+i*.135],.003)
      g.box(ink,[.20,.026,.42],[s*1.22,.98,-.40],.006)
      g.box(ink,[.05,.34,.50],[s*.585,1.20,-.55],.010)
    }
    g.box(color,[2.20,.42,.42],[0,1.24,1.44],.050)
    louvres(g,[0,1.24,1.665],1.10,.26,5,'z',1,ink)
    // The long nose: a thin lid, sides that open, a deep radiator guard.
    const lid=bend([[-1.60,1.78],[-1.30,1.88],[-.60,1.925],[.10,1.93]],8)
    g.profile(color,1.13,0,[[-1.62,1.02],[-1.64,1.60],...lid,[.12,1.02]],.030)
    strip(g,ink,.30,0,lid.slice(1),.012,-1)
    for(const s of sides) {
      door(g,color,s*.590,s,[1.14,1.70],[-1.50,-.78],1)
      louvres(g,[s*.612,1.44,-1.16],.44,.34,7,'x',s,color)
      door(g,color,s*.590,s,[1.14,1.70],[-.74,-.10],-1)
      g.bar(ink,.075,[s*.50,.93,-1.185],[s*1.00,1.653,-1.185],20)
      g.bar(ink,.10,[s*.80,1.653,-1.185],[s*1.00,1.653,-1.185],24)
    }
    g.box(ink,[1.22,.92,.10],[0,1.36,-1.66],.022)
    for(let i=0;i<11;i++)g.box(yellow,[1.02,.024,.050],[0,.99+i*.074,-1.705],.006)
    for(const s of sides)g.box(yellow,[.075,.86,.060],[s*.535,1.36,-1.71],.012)
    lamp(g,[-.40,2.02,-1.48],-1,.060)
    lamp(g,[.40,2.02,-1.48],-1,.060)
    g.bar(ink,.060,[-.28,1.90,-1.18],[-.28,2.06,-1.18],22)
    g.bar(steel,.066,[-.28,2.06,-1.18],[-.28,2.09,-1.18],22)
    for(const s of sides)rail(g,ink,[[s*1.24,1.10,-.30],[s*1.24,1.72,-.30],[s*1.24,1.78,-.22],[s*1.24,1.78,.06],[s*1.24,1.72,.12],[s*1.24,1.10,.12]])
    // The ripper behind: a frame on two links and three shanks with replaceable points.
    g.box(ink,[1.50,.22,.20],[0,.86,2.20],.030)
    for(const s of sides) {
      g.box(ink,[.10,.14,.72],[s*.42,.78,1.88],.020)
      g.bar(ink,.062,[s*.24,1.22,1.62],[s*.24,.98,2.00],18)
      g.bar(bright,.036,[s*.24,.98,2.00],[s*.24,.92,2.14],14)
    }
    for(const x of [-.58,0,.58]) {
      g.profile(charcoal,.070,x,[[2.13,1.10],[2.31,1.10],[2.34,.56],[2.24,.32],[2.08,.24],[2.16,.40],[2.20,.60]],.008)
      g.profile(steel,.052,x,[[2.13,.33],[2.06,.17],[1.99,.13],[2.05,.27]],.005)
    }
  } else {
    g.box(ink,[1.16,.34,3.10],[0,.86,.60],.05)
    g.box(ink,[1.80,.30,1.10],[0,.90,-.05],.05)
    // The engine lid lifts in one piece: round shoulders, a sloping tail and vents along both sides.
    const lid=bend([[z-.86,1.86],[z-.30,1.93],[z+.40,1.88],[z+.80,1.70],[z+.93,1.44]],10)
    g.profile(color,1.70,0,[[z-.88,1.12],...lid,[z+.95,1.12]].reverse() as [number,number][],.055)
    for(const s of sides) {
      louvres(g,[s*.915,1.52,z-.20],.84,.36,8,'x',s,color)
      g.box(seam,[.008,.012,1.70],[s*.906,1.215,z],.001)
      door(g,color,s*.905,s,[1.26,1.64],[z+.32,z+.72],1)
      mudguard(g,ink,s*1.015,.50,.664,1.461,.735,6,174,s)
      g.box(ink,[.34,.045,.90],[s*1.02,1.16,.18],.010)
      strip(g,ink,.014,s*.52,lid,.012,-1)
    }
    louvres(g,[0,1.36,z+1.02],1.16,.36,7,'z',1,ink)
    g.box(ink,[1.98,.26,.20],[0,.92,z+.96],.045)
    for(const s of sides)for(const [i,hex] of ([[0,0xe13623],[1,orange]] as const)) {
      g.bar(ink,.060,[s*(.50+i*.17),.95,z+1.05],[s*(.50+i*.17),.95,z+1.075],20)
      g.bar(hex,.050,[s*(.50+i*.17),.95,z+1.07],[s*(.50+i*.17),.95,z+1.088],20,.044)
    }
  }
  const beacon=cabin(root,g,0,1.381,dozer?.667:.021,1.661,1.481,1.756,color,root)
  stack(g,dozer?.30:.62,dozer?1.86:1.84,dozer?-.62:z+.30,dozer?.98:.80)
  if(!dozer)guards(g,.80,1.16,2.60,.36)
  if(dozer) {
    const rocker=pivot(root,'Push frame',0,.548,.587)
    const arms=sides.map(s=>ram(root,[s*.903,1.653,-1.185],rocker,[s*1.135,.628,-2.87],.086))
    g.finish(root,'Dozer engine and cab')
    // Push arms outside the tracks with a brace each, a rolled mouldboard with box ribs behind, bolted edges.
    for(const s of sides) {
      g.box(color,[.19,.25,2.86],[s*1.400,.010,-1.46],.030)
      g.bar(ink,.15,[s*1.28,0,0],[s*1.52,0,0],26)
      g.bar(steel,.070,[s*1.50,0,0],[s*1.545,0,0],18)
      g.bar(ink,.075,[s*1.400,.10,-1.55],[s*1.400,.46,-2.55],20)
      g.bar(bright,.045,[s*1.400,.44,-2.50],[s*1.400,.56,-2.84],16)
      g.box(ink,[.16,.20,.24],[s*1.400,.16,-1.52],.024)
      g.profile(ink,.050,s*1.135,[[-2.82,.52],[-2.80,.74],[-3.00,.76],[-3.02,.50]],.008)
      g.profile(color,.060,s*1.640,[[-3.300,-.430],[-3.285,.20],[-3.215,.880],[-2.86,.830],[-2.80,.30],[-2.88,-.40]],.012)
      g.box(steel,[.20,.36,.030],[s*1.555,-.255,-3.235],.006,.10)
      bolts(g,[s*1.51,-.33,-3.25],[s*1.51,-.15,-3.232],2,[0,0,-1],.018)
    }
    const face=bend([[-3.215,-.434],[-3.030,-.15],[-2.985,.20],[-3.020,.52],[-3.190,.870]],14), rear=bend([[-3.165,-.434],[-2.980,-.15],[-2.935,.20],[-2.970,.52],[-3.140,.880]],14)
    g.profile(color,3.222,0,[...face,...rear.slice().reverse()],.004)
    g.box(color,[3.222,.17,.16],[0,-.26,-2.95],.024)
    g.box(color,[3.222,.17,.16],[0,.62,-2.95],.024)
    for(let i=-4;i<=4;i++)g.profile(color,.060,i*.355,[[-3.02,-.32],[-2.92,-.05],[-2.90,.40],[-3.00,.74],[-2.84,.66],[-2.78,.20],[-2.82,-.24]],.008)
    g.box(steel,[3.369,.215,.040],[0,-.345,-3.235],.006,.265)
    for(let i=-7;i<=7;i++)g.bar(ink,.022,[i*.21,-.330,-3.250],[i*.21,-.336,-3.276],6)
    // A spill guard on top, so that nothing falls over the edge on the driver.
    g.box(color,[3.30,.045,.12],[0,.890,-3.150],.012)
    for(let i=0;i<13;i++)g.box(ink,[.024,.17,.024],[(i-6)*.24,.985,-3.150],.004)
    g.box(ink,[2.95,.030,.040],[0,1.075,-3.150],.008)
    guards(g,1.42,.70,-3.150,.30,-1)
    g.finish(rocker,'Curved blade and wear strip')
    return (time,distance,steer,work,_load,pose)=>{
      beacon(time,pose.active)
      rig(distance,steer)
      const down=pose.blade>=0?pose.blade:ease(work,.016,.146)-ease(work,.759,.983)
      rocker.rotation.x=.154*(1-down)+.35*Math.sin(Math.PI*Math.min(1,pose.answer))
      for(const update of arms)update()
    }
  }
  stairs(g,1.13,.36,.10,.92)
  for(const s of sides)rail(g,loud(color),[[s*1.16,1.18,.48],[s*1.16,1.86,.48],[s*1.16,1.92,.42],[s*1.10,1.96,.30]],.017)
  g.finish(root,'Compactor and cab')
  const fork=pivot(root,'Drum pivot',0,0,-.393)
  for(const s of sides){
    // The yoke: a cut plate with a stiffened edge, rubber mounts round the drum's motor.
    g.profile(yellow,.085,1.185*s,[[-1.84,.62],[-1.86,1.04],[-1.70,1.14],[-.50,1.17],[-.14,1.46],[.14,1.20],[-.22,.62],[-.62,.52]],.012)
    g.profile(yellow,.030,1.242*s,[[-1.82,1.00],[-1.83,1.075],[-1.70,1.115],[-.50,1.145],[-.16,1.42],[-.10,1.36],[-.46,1.075],[-1.66,1.045]],.006)
    g.bar(ink,.300,[s*1.225,.857,-1.027],[s*1.262,.857,-1.027],36)
    g.bar(charcoal,.230,[s*1.258,.857,-1.027],[s*1.330,.857,-1.027],32,.190)
    g.bar(steel,.113,[s*1.325,.857,-1.027],[s*1.363,.857,-1.027],24)
    for(let i=0;i<8;i++) {
      const t=tau*i/8
      g.bar(steel,.020,[s*1.260,.857+.262*Math.cos(t),-1.027+.262*Math.sin(t)],[s*1.282,.857+.262*Math.cos(t),-1.027+.262*Math.sin(t)],6)
    }
    for(const y of [.70,.80])g.pipe(black,.018,[[s*1.30,.857,-1.00],[s*1.34,y+.10,-.72],[s*1.30,y+.30,-.40],[s*1.10,1.18,-.10]],12)
    // Scrapers of rubber on both sides of the drum, held by springs.
    for(const d of sides)g.box(black,[1.02,.10,.030],[s*.52,.945,-1.027+d*.885],.006,d*-.35)
  }
  g.box(yellow,[2.44,.20,.10],[0,1.05,-1.93],.024)
  g.box(yellow,[2.30,.18,.16],[0,1.06,-.10],.024)
  g.box(ink,[1.10,.30,.46],[0,.98,.02],.05)
  for(const s of sides)headlamp(g,[s*.62,1.055,-1.99],-1,.20,.11)
  guards(g,1.00,1.05,-1.990,.30,-1)
  g.finish(fork,'Scraper and yoke')
  const barrel=pivot(fork,'Drum',0,.858,-1.027)
  // A thick shell polished by the road, sunk ends with a web and the round weights of the vibrator.
  g.round(0x9dabaf,[[-.90,.800],[-1.045,.806],[-1.063,.818],[-1.063,.842],[-1.050,.854],[1.050,.854],[1.063,.842],[1.063,.818],[1.045,.806],[.90,.800]],64)
  for(const s of sides) {
    g.round(charcoal,[[.905,.805],[.900,.40],[.94,.36],[.98,.30],[1.05,.28],[1.05,.0005]],44,s)
    for(let i=0;i<10;i++) {
      const a=tau*i/10, y=.52*Math.sin(a),z=.52*Math.cos(a)
      g.bar(steel,.026,[s*.898,y,z],[s*.925,y,z],6)
      g.add(charcoal,new T.BoxGeometry(.12,.40,.030).translate(s*.955,.60,0).rotateX(a+tau/20))
    }
  }
  g.box(worn,[2.09,.004,.030],[0,.8535,0],.001)
  g.finish(barrel,'Steel drum and seam')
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
  settle(root,['Block tread','Steel drum and seam'])
  return {root,update,kind,cab:root.userData.cab as Cab}
}
