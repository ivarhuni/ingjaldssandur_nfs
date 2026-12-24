import { Group } from 'three'
import type { Object3D } from 'three'
import type { Kit } from './index'
import { arc, Forge, type Cut } from './forge'
import { band, cradle, gauge, handle, needle, reading, shoe, strut } from './fittings'
import { stock as s } from './paints'
import { openness, thrown } from './stagecraft'

// A launching tube from a length of district-heating pipe, a gramophone's
// brass funnel and the ram of a hay loader. Three rockets lie beside it in
// spring clips. It lies flat on the roof until it is fired.

function rocketShape(f:Forge) {
  // Drawn round the axis it turns about; the nose is a proper ogive.
  const nose:Cut[]=[], n=f.near ? 11 : 4
  for(let i=0;i<=n;i++){
    const t=1-i/n
    nose.push([-.42-.34*t,.090*Math.pow(1-t**1.9,.72),s.attack])
  }
  f.turn([...nose,[-.410,.097,s.brass],[-.378,.097,s.brass],[-.374,.092,s.brass],[-.190,.092,s.cream],[-.120,.092,s.attack],[.130,.092,s.cream],
    [.196,.092,s.cream],[.196,.098,s.steel],[.226,.098,s.steel],[.232,.090,s.steel],[.372,.070,s.ink],[.380,.074,s.brass],[.410,.074,s.brass],[.410,.060,s.brass],[.372,.046,s.soot],[.372,0,s.dark]],{wear:.7})
  // Four pressed fins, folded over at the edge.
  f.around(4,()=>f.at([0,0,.10],()=>f.at([0,0,0],()=>{
    f.plate([[.086,-.10],[.176,.075],[.176,.215],[.086,.150]],.0095,s.attack,{bevel:.003,fillet:[0,.02,.014,0]})
    if(f.near){
      f.plate([[.150,.045],[.1775,.095],[.1775,.216],[.150,.204]],.0110,s.cream,{bevel:.002})
      for(const z of [-.02,.05,.12])for(const y of [-1,1])f.facing([.100,z,y*.0045],[0,0,y],()=>f.rivet(.0048,s.steel))
    }
  },[Math.PI/2,0,0])),Math.PI/4)
  if(f.near){
    for(const a of [0,Math.PI])f.stencil('07',.066,Forge.round(.0922,a+Math.PI/2,.028),s.ink)
    // A filler cap with a mark across it, and the loop of the fuse.
    f.facing([.0915,0,-.285],[1,0,0],()=>f.bolt(.0125,s.brass,s.attack))
    f.tube([[-.074,.022,.330],[-.092,.030,.365],[-.088,.020,.402],[-.062,.010,.408]],.0042,s.rope,{smooth:true})
    f.weld(Array.from({length:17},(_,i)=>[.0915*Math.cos(i*Math.PI/8),.0915*Math.sin(i*Math.PI/8),.2] as const),.0022,s.weld)
  }
}
const charge=(k:Kit, parent:Object3D, x:number, y:number, z:number)=>k.make('Straight rocket',parent,rocketShape,[x,y,z],true)

const tubeY=.158, pivotZ=.30, pitch=13*Math.PI/180, scale=.74
export function bazooka(k:Kit) {
  const left=k.unit('left'), right=k.unit('right')
  k.make('Launcher shoe',left,f=>{
    shoe(f,.235,.84)
    // The fork the tube tips on, and the rest its nose lies in.
    for(const x of [-1,1])f.at([x*.106,0,pivotZ],()=>f.plate([[-.050,.022],[.050,.022],[.024,tubeY+.018],[-.024,tubeY+.018]],.013,s.ink,{fillet:[0,0,.022,.022],bevel:.0025}),[0,Math.PI/2,0])
    if(f.near)for(const x of [-1,1])f.facing([x*.1125,tubeY,pivotZ],[x,0,0],()=>f.bolt(.013,s.steel,s.cream))
    cradle(f,-.290,tubeY,.0935,.062)
  })
  const arm=new Group()
  arm.position.set(0,tubeY,pivotZ)
  left.add(arm)
  // It slides on its arm when it kicks.
  const tube=k.make('Launching tube',arm,f=>f.at([0,0,-pivotZ],()=>{
    const funnel=f.near ? 9 : 3
    const horn:Cut[]=Array.from({length:funnel+1},(_,i)=>{const t=1-i/funnel;return [-.655-.135*t,.094+.040*t**2.2,s.brass]})
    f.turn([[-.560,0],[-.560,.074,s.dark],[-.650,.078,s.soot],[-.784,.120,s.brass],...arc(-.788,.1275,.0065,-1.5,-4.4,f.near ? 5 : 1,s.brass),...horn.slice(1),
      [-.630,.092,s.brass],[-.630,.0885,s.steel],[-.400,.0885,s.attack],[-.400,.0885,s.attack],[-.330,.0885,s.cream],[.055,.0885,s.attack],[.125,.0885,s.cream],[.330,.0885,s.attack],
      [.330,.095,s.iron],[.400,.095,s.iron],[.430,.078,s.iron],[.470,.080,s.iron],[.525,.104,s.iron],[.530,.104,s.steel],[.530,.092,s.steel],[.452,.062,s.soot],[.420,0,s.dark]])
    band(f,-.612,.090,.9)
    band(f,.200,.0885,.9)
    band(f,-.430,.0885,.9)
    // Two buffer rods beside it take the blow.
    for(const x of [-1,1]){
      f.rod([x*.104,-.030,-.36],[x*.104,-.030,.17],.0072,s.bright)
      f.at([x*.104,-.030,.02],()=>f.turn([[0,0],[0,.0145,s.ink],[.150,.0145,s.ink],[.156,.010,s.steel],[.156,0,s.steel]]))
      if(f.near)f.at([x*.104,-.030,-.355],()=>f.coil(.0125,.0028,.150,7,s.steel))
    }
    // Pump handle and pressure pipe.
    f.at([-.026,.108,.02],()=>handle(f,.0145,.17,s.brass),[0,0,0])
    for(const z of [-.075,.115])f.rod([-.012,.084,z],[-.026,.110,z],.0062,s.steel)
    if(f.near){
      f.tube([[.038,.080,.27],[.060,.096,.22],[.066,.094,.13],[.066,.090,.05],[.060,.088,-.03]],.0062,s.copper,{smooth:true})
      f.stencil('3',.060,Forge.round(.0886,2.25,.090),s.ink)
      f.stencil('3',.060,Forge.round(.0886,Math.PI-2.25,.090),s.ink)
      f.at([.052,.0733,-.205],()=>f.serial(.052,.028,s.brass,s.ink,s.steel),[-Math.PI/2+.62*0,0,0])
      f.around(10,()=>f.facing([.0885,0,-.330+.035],[1,0,0],()=>f.rivet(.0046,s.steel)),.2)
    }
    // The gauge looks at the driver behind.
    f.at([.052,.112,.045],()=>gauge(f,.036),[-.35,0,0])
    f.rod([.052,.080,.030],[.052,.110,.030],.0078,s.brass)
  }))
  const hand=k.make('Gauge needle',tube,f=>needle(f,.036),[.052,.112,.045-pivotZ],true)
  k.mark(tube,'exhaust',0,0,.53-pivotZ)
  // A wire ring for a sight: it lies down until it is needed.
  const sight=k.make('Folding sight',tube,f=>{
    const n=f.near ? 18 : 7, ring=Array.from({length:n},(_,i)=>[.026*Math.cos(i*2*Math.PI/n),.050+.026*Math.sin(i*2*Math.PI/n),0] as const)
    f.tube(ring,.0032,s.brass,{closed:true})
    f.rod([0,0,0],[0,.026,0],.0036,s.brass)
    f.rod([-.012,0,0],[.012,0,0],.0055,s.steel)
    if(f.near)for(const x of [-1,1])f.rod([x*.008,.050,0],[x*.026,.050,0],.0016,s.brass)
  },[-.045,.092,-.46-pivotZ],true)
  k.mark(left,'muzzle',0,tubeY+Math.sin(pitch)*(.79+pivotZ),pivotZ-Math.cos(pitch)*(.79+pivotZ))
  const ram=strut(k,left,'Launcher ram',.30,.0125)

  const rack=k.make('Rocket tray',right,f=>{
    shoe(f,.56,.66)
    for(const z of [-.235,.215]){
      // One pressed comb carries all three.
      const comb:[number,number][]=[[-.275,.024],[.275,.024],[.275,.070]]
      for(const x of [.178,0,-.178]){
        const n=f.near ? 9 : 4
        for(let i=0;i<=n;i++){const a=-.35-(Math.PI-.70)*i/n;comb.push([x+.0715*Math.cos(a),.108+.0715*Math.sin(a)])}
      }
      comb.push([-.275,.070])
      f.at([0,0,z],()=>f.plate(comb,.014,s.attack,{bevel:.002}))
      // Spring clips that are left standing when a rocket has gone.
      if(f.near)for(const x of [-.178,0,.178])for(const e of [-1,1])f.at([x,.108,z+.013],()=>
        f.strap(Array.from({length:8},(_,i)=>{const a=(e>0 ? 0 : Math.PI)+e*(-.55+i*.17);return [.0735*Math.cos(a),.0735*Math.sin(a)] as const}),.012,.0022,s.steel))
    }
    if(f.near){
      wrapStrap(f)
      f.at([.2,.0265,-.02],()=>f.serial(.07,.040,s.brass,s.ink,s.steel),[-Math.PI/2,0,0])
    }
  })
  const rounds=k.anchors.charges=[-.178,0,.178].map((x,i)=>{
    const r=charge(k,rack,x,.108,i===1 ? -.062 : -.02)
    r.scale.setScalar(scale)
    r.rotation.z=.4+i*.9
    return r
  })
  const pin=.215
  k.links.push({from:[-.56,.05,.22],to:[.50,.05,.22],r:.014,paint:s.braid})
  k.animate=(seconds,fire=0,count=3)=>{
    const open=openness(k.act,fire), kick=thrown(k.act,fire)
    arm.rotation.x=pitch*open+.045*kick
    tube.position.z=.125*kick
    // With one rocket left the sight stays half up and quivers: this one has to count.
    const last=count===1
    sight.rotation.x=-1.45+1.45*Math.max(Math.min(1.1,open*1.25),last ? .40+.05*Math.sin(seconds*17) : 0)
    const c=Math.cos(arm.rotation.x), q=Math.sin(arm.rotation.x), down=-.104
    ram(0,.046,.02,0,tubeY+c*down+q*pin,pivotZ-c*pin+q*down)
    // Pressure falls with every shot and trembles in between.
    hand.rotation.z=reading(.24+.22*count-.30*kick+.012*Math.sin(seconds*7))
    rack.position.y=.004*kick
    // The next rocket jumps in its clips once the last one has gone.
    const ready=k.act.live && k.act.since<.6 ? Math.sin(Math.PI*Math.min(1,Math.max(0,(k.act.since-.26)/.24))) : 0
    for(let i=0;i<3;i++){
      rounds[i].visible=i<count
      rounds[i].position.y=.108+(last ? .0030 : .0012)*Math.sin(seconds*23+i*2)+(i===count-1 ? .034*ready : 0)
    }
  }
  k.animate(0)
}
/** A leather strap with a buckle over the lot. */
function wrapStrap(f:Forge) {
  f.at([0,0,.075],()=>{
    f.block([-.262,.045,0],[.006,.060,.024],s.leather,{bevel:.001})
    f.block([.262,.045,0],[.006,.060,.024],s.leather,{bevel:.001})
    f.block([.267,.060,0],[.005,.026,.032],s.brass,{bevel:.0015})
  })
}

export function rocket(k:Kit) {
  charge(k,k.root,0,0,0)
  k.mark(k.root,'exhaust',0,0,.41)
}
