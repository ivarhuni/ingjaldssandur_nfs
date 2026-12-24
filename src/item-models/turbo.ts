import { Group, Vector3 } from 'three'
import type { Kit, Part } from './index'
import { arc, Forge } from './forge'
import { band, cradle, eyelet, shoe } from './fittings'
import { stock as s } from './paints'
import { openness } from './stagecraft'

// Two small turbines from milk pipe and tractor turbochargers. Carried, the
// petals are shut and cold. Fired, the links lift each one off its shoe, the
// petals open like a flower and the nozzle turns outwards.

const height=.152, link=.074, low=.20, high=.92, petals=9, petalR=.088

function body(f:Forge) {
  // The mouth: a polished lip that rolls into a dark duct.
  f.turn([[-.300,.030],[-.300,.086,s.dark],[-.372,.088,s.soot],...arc(-.430,.1045,.0145,-2.1,-Math.PI*1.5,f.near ? 7 : 2,s.bright).map(([z,r,p])=>[z,r,p] as const),
    [-.410,.120,s.bright],[-.404,.1235,s.speed],[-.300,.129,s.speed],[-.170,.130,s.speed],[-.030,.127,s.speed],[-.030,.121,s.speed],
    [-.004,.118,s.dairy],[.050,.114,s.dairy],[.050,.119,s.speed],[.170,.112,s.speed],[.176,.103,s.speed],[.215,.099,s.straw],[.250,.095,s.violet],[.268,.100,s.steel],[.286,.100,s.steel],[.286,.082,s.steel],[.150,.074,s.soot],[.150,0,s.dark]])
  // A cream belt with the works number.
  f.turn([[-.262,.129],[-.262,.1308,s.cream],[-.196,.1312,s.cream],[-.196,.129,s.cream]],{wear:.6})
  if(f.near){
    for(const a of [.45,Math.PI-.45])f.stencil('52',.050,Forge.round(.1312,a,-.229),s.ink)
    // Rows of rivets hold the skin to its ribs.
    for(const [z,r] of [[-.392,.1240],[-.176,.1300],[-.044,.1272],[.158,.1128]])f.around(12,()=>f.facing([r,0,z],[1,0,0],()=>f.rivet(.0052,s.steel)),z*9)
    // Cooling slots in the hot half.
    f.around(12,()=>f.at([.1150,0,.024],()=>f.block([0,0,0],[.004,.012,.036],s.dark,{bevel:.0012})),.13)
    f.weld(Array.from({length:19},(_,i)=>[.0995*Math.cos(i*Math.PI/9),.0995*Math.sin(i*Math.PI/9),.196] as const),.0028,s.weld)
  }
  band(f,-.017,.120,.75)
  band(f,.262,.095,2.2,s.steel,.016)
  // Fuel rail with its burners.
  const n=26
  if(f.near)f.tube(Array.from({length:n},(_,i)=>[.134*Math.cos(i*2*Math.PI/n),.134*Math.sin(i*2*Math.PI/n),.088] as const),.0066,s.copper,{closed:true})
  if(f.near)f.around(6,()=>{
    f.rod([.100,0,.096],[.137,0,.088],.0088,s.brass)
    f.facing([.137,0,.088],[1,0,-.2],()=>f.hex(.0105,.010,s.brass))
  },.4)
  // Starter, igniter and the lead between them.
  f.at([.082,-.075,-.02],()=>f.turn([[-.075,0],[-.075,.022,s.ink],[-.066,.028,s.ink],[.040,.028,s.ink],[.046,.022,s.alloy],[.075,.020,s.alloy],[.075,0,s.alloy]]))
  if(f.near){
    f.at([-.062,.112,-.010],()=>{
      f.block([0,0,0],[.060,.034,.086],s.ink,{bevel:.004})
      f.at([0,.0172,0],()=>f.serial(.050,.030,s.brass,s.ink,s.steel),[-Math.PI/2,0,Math.PI/2])
    },[0,0,.5])
    f.tube([[-.060,.128,.030],[-.050,.142,.066],[-.024,.140,.098],[-.006,.118,.120]],.0052,s.attack,{smooth:true})
    f.tube([[.088,-.060,.055],[.120,-.045,.080],[.133,-.018,.088]],.0064,s.braid,{smooth:true})
  }
  if(f.near)f.at([0,.139,-.120],()=>eyelet(f,.017,.0044),[0,Math.PI/2,0])
}

export function turbo(k:Kit) {
  const flames:Part[]=k.anchors.flames=[], poses:((open:number,seconds:number,fire:number)=>void)[]=[]
  for(const side of [-1,1]){
    const unit=k.unit(side<0 ? 'left' : 'right')
    k.make('Turbine shoe',unit,f=>{
      shoe(f,.205,.56)
      for(const z of [-.20,.13])for(const x of [-1,1])f.block([x*.076,.036,z],[.012,.034,.030],s.zinc,{bevel:.002})
    })
    const links=[-.20,.13].map(z=>k.make('Turbine link',unit,f=>{
      if(!f.near)return f.block([0,0,link/2],[.13,.020,link],s.steel)
      for(const x of [-1,1]){
        f.at([x*.066,0,0],()=>f.plate([[-.011,-.011],[link+.011,-.011],[link+.011,.011],[-.011,.011]],.007,s.steel,{fillet:.0108,bevel:.0015}),[0,-Math.PI/2,0])
        f.rod([x*.055,0,0],[x*.088,0,0],.006,s.bright)
      }
      f.rod([-.070,0,link],[.070,0,link],.0055,s.bright)
    },[0,.040,z],true))
    const nacelle=new Group()
    nacelle.position.set(0,height,0)
    unit.add(nacelle)
    k.make('Turbine',nacelle,f=>{
      body(f)
      f.at([0,-height,0],()=>{
        cradle(f,-.155,height,.130,.070,s.ink,.018)
        cradle(f,.020,height,.111,.070,s.ink,.018)
      })
    })
    const fan=k.make('Turbine fan',nacelle,f=>{
      f.turn([...arc(-.030,0,.030,Math.PI,Math.PI/2,f.near ? 6 : 2,s.bright).map(([z,r,p])=>[z*1.5-.01,r,p] as const),[.030,.030,s.steel],[.030,0,s.steel]])
      if(f.near)f.at([.0108,0,-.058],()=>f.ball(.0065,s.attack,{steps:4}))
      f.around(f.near ? 13 : 5,()=>f.at([.057,0,.004],()=>f.block([0,0,0],[.060,.0032,.038],s.bright,{bevel:.0009}),[.72,0,0]))
    },[0,0,-.362],true)
    // The nozzle swings on a ball joint. Its flame points where it points.
    const jet=k.mark(nacelle,side<0 ? 'exhaust' : 'secondExhaust',0,0,.284)
    const aim=new Vector3(side*.24,.05,1).normalize(), straight=new Vector3(0,0,1)
    k.make('Nozzle ring',jet,f=>f.turn([[-.030,.080],[-.030,.092,s.steel],[-.012,.096,s.blued],[.010,.0955,s.blued],[.010,.080,s.violet],[-.030,.078,s.soot]]))
    k.make('Nozzle plug',jet,f=>f.turn([[-.040,.052],[.010,.050,s.violet],[.070,.026,s.blued],[.110,0,s.blued]]),[0,0,0],true)
    const leaves:Part[]=[]
    for(let i=0;i<petals;i++){
      const ray=new Group()
      ray.rotation.z=i*2*Math.PI/petals
      jet.add(ray)
      leaves.push(k.make('Nozzle petal',ray,f=>f.at([-petalR,0,0],()=>{
        const w=Math.PI/petals*1.12, n=f.near ? 3*petals : 2*petals
        if(!f.near)return f.turn([[0,petalR],[.118,petalR-.014,s.straw]],{from:-w,to:w,sides:n})
        f.turn([[0,petalR-.004],[0,petalR,s.bright],[.060,petalR-.001,s.bright],[.086,petalR-.006,s.straw],[.106,petalR-.011,s.violet],[.118,petalR-.014,s.blued],[.119,petalR-.018,s.steel],
          [.070,petalR-.009,s.soot],[0,petalR-.004,s.soot]],{from:-w,to:w,sides:n})
        if(f.near)f.block([petalR+.0035,0,.036],[.007,.012,.060],s.speed,{bevel:.0015})
      }),[petalR,0,.008],true))
    }
    const flame=k.make('Boost flame',jet,f=>{
      f.turn([[.010,.058],[.050,.070,s.core],[.110,.058,s.core],[.190,.034,s.core],[.300,0,s.fire]],{sides:f.near ? 18 : 8,wear:0})
    },[0,0,0],true)
    flame.visible=false
    flames.push(flame)
    poses.push((open,seconds,fire)=>{
      const angle=low+(high-low)*open
      links.forEach(l=>{l.rotation.x=-angle})
      nacelle.position.y=height+link*(Math.sin(angle)-Math.sin(low))
      nacelle.position.z=link*(Math.cos(angle)-Math.cos(low))
      nacelle.rotation.x=.03*open
      // Blown back a finger's width, and it shivers at full song.
      nacelle.position.x=fire*.0016*Math.sin(seconds*91+side)
      jet.quaternion.setFromUnitVectors(straight,aim)
      jet.quaternion.slerp(still,1-Math.min(1,Math.max(0,open)))
      const flare=-.20+.52*open+(fire ? .02*Math.sin(seconds*37+side) : 0)
      for(const leaf of leaves)leaf.rotation.y=flare
      fan.rotation.z=side*seconds*(1.1+fire*41)
    })
  }
  k.links.push({from:[-.60,.06,.10],to:[.60,.06,.10],r:.013,paint:s.braid})
  k.animate=(seconds,fire=0)=>{
    const open=openness(k.act,fire)
    poses.forEach(p=>p(open,seconds,fire))
    flames.forEach((flame,i)=>{
      flame.visible=fire>0
      flame.scale.z=1+.15*Math.sin(43*seconds+i*2)
    })
  }
  k.animate(0)
}
const still=new Group().quaternion
