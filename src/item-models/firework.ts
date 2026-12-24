import { Group } from 'three'
import type { Kit, Part } from './index'
import { Forge, type Point } from './forge'
import { cradle, shoe, strut, wrap } from './fittings'
import { stock as s } from './paints'
import { openness } from './stagecraft'

// The great rocket for New Year's Eve: a paper tube wound in three colours
// with a stick lashed to it. It lies in a pressed trough. When the fuse is
// lit, the trough stands up.

const R=.190
function paper(f:Forge) {
  // Nose first along -Z.
  const cone=f.near ? 6 : 2
  f.turn([...Array.from({length:cone+1},(_,i)=>{const t=1-i/cone;return [-.560-.440*t,.238*(1-t)**.86,s.crimson] as const}),[-.548,.240,s.brass],[-.530,.236,s.brass],[-.530,R,s.paper],
    [-.500,R+.006,s.brass],[-.470,R+.006,s.brass],[-.470,R,s.brass],[.360,R,s.paper],[.360,R+.006,s.brass],[.392,R+.006,s.brass],[.410,R-.020,s.brass],[.440,.085,s.paper],[.460,.070,s.iron],[.520,.088,s.iron],[.520,.070,s.iron],[.470,.046,s.soot],[.470,0,s.dark]],{wear:0})
  // Three ribbons wound round it from end to end.
  const lanes=f.near ? 9 : 6, twist=2.5
  for(let i=0;i<lanes;i++){
    if(i%3===1)continue
    const a=i*2*Math.PI/lanes, w=2*Math.PI/lanes
    f.sign([[a,-.468],[a+w,-.468],[a+w,.358],[a,.358]],(u,v)=>{
      const q=u+v*twist, c=Math.cos(q), n=Math.sin(q)
      return [[(R+.0014)*c,(R+.0014)*n,v],[c,n,0]]
    },i%3 ? s.navy : s.crimson,f.near ? 4 : 1,f.near ? 16 : 5)
  }
  // A gilt star on the cone, over and over.
  if(f.near)f.around(6,()=>f.at([.182,0,-.660],()=>f.at([0,0,0],()=>f.plate(Array.from({length:10},(_,i)=>{const a=i*Math.PI/5,r=i%2 ? .014 : .034;return [r*Math.cos(a),r*Math.sin(a)] as const}),.004,s.brass,{bevel:.0008}),[0,Math.PI/2-.47,0])),.3)
  // The stick, three lashings of twine, and the fuse.
  f.at([0,-R-.020,.10],()=>f.block([0,0,.14],[.034,.030,1.24],s.ash,{bevel:.004}))
  for(const z of f.near ? [-.34,-.02,.28] : [-.02]){
    f.at([0,0,z],()=>wrap(f,-.022,.022,R+.004))
    if(f.near)f.at([0,-R-.020,z],()=>f.block([0,0,0],[.044,.042,.044],s.rope,{bevel:.006}))
  }
  if(f.near)f.tube([[.020,.010,.470],[.045,.040,.560],[.030,.090,.610],[.060,.130,.590],[.090,.140,.630]] as Point[],.0085,s.guard,{smooth:true})
}

const scale=.50, y=.150, pivotZ=.30
export function firework(k:Kit) {
  const left=k.unit('left'), right=k.unit('right')
  k.make('Trough shoe',left,f=>{
    shoe(f,.235,.74)
    for(const x of [-1,1]){
      f.at([x*.104,0,pivotZ],()=>f.plate([[-.045,.022],[.045,.022],[.020,.082],[-.020,.082]],.012,s.ink,{fillet:[0,0,.018,.018],bevel:.0025}),[0,Math.PI/2,0])
      if(f.near)f.facing([x*.110,.064,pivotZ],[x,0,0],()=>f.bolt(.011,s.steel,s.cream))
    }
  })
  const arm=new Group()
  arm.position.set(0,.064,pivotZ)
  left.add(arm)
  k.make('Trough',arm,f=>f.at([0,-.064,-pivotZ],()=>{
    // Bent sheet, with a lip, on two ribs; a brass plate at its foot takes the fire.
    const n=f.near ? 9 : 4, r=.108
    f.at([0,y,-.045],()=>{
      f.turn([[-.300,r],[-.300,r+.004,s.attack],[.300,r+.004,s.attack],[.300,r,s.attack],[-.300,r,s.steel]],{from:-Math.PI+.22,to:-.22,sides:n*3})
      if(f.near)for(const e of [.22,Math.PI-.22])f.rod([(r+.002)*Math.cos(-e),(r+.002)*Math.sin(-e),-.300],[(r+.002)*Math.cos(-e),(r+.002)*Math.sin(-e),.300],.0052,s.steel)
    })
    cradle(f,-.22,y,r+.004,.055,s.ink,.014)
    cradle(f,.13,y,r+.004,.055,s.ink,.014)
    f.at([0,y,.262],()=>f.turn([[0,0],[0,.100,s.brass],[.008,.100,s.brass],[.008,0,s.brass]]))
    if(f.near)f.around(6,()=>f.facing([.082,0,0],[0,0,-1],()=>f.rivet(.005,s.steel)))
  }))
  const shell=k.make('Midnight firework',arm,paper,[0,y-.064,-.030-pivotZ],true)
  shell.scale.setScalar(scale)
  k.anchors.charges=[shell]
  // Where the fuse burns. The show throws its sparks from here.
  const spark=(z:number,size:number)=>{
    const star:Part=k.make('Sparkler',shell,f=>{
      const n=f.near ? 5 : 3
      for(let i=0;i<n;i++)f.at([0,0,0],()=>f.turn([[-.050,0],[0,.008,s.ember],[.050,0,s.ember]],{sides:3,wear:0}),[i*2.1,i*1.3,0])
    },[.090,.140,z],true)
    star.scale.setScalar(size)
    return star
  }
  const stars=[spark(.632,.8),spark(.650,.5)]
  k.mark(left,'muzzle',0,.80,pivotZ+.1).rotation.set(-Math.PI/2,0,0)
  k.mark(left,'exhaust',0,.20,pivotZ+.1).rotation.x=Math.PI/2
  const ram=strut(k,left,'Trough ram',.26,.012)

  // The rest of the box: a crate of ash with brass corners, straw, and small ones for later.
  k.make('Rocket crate',right,f=>{
    shoe(f,.30,.52)
    for(const x of [-1,1])for(const h of f.near ? [.052,.092,.132] : [.092])f.block([x*.125,h,0],[.014,f.near ? .034 : .114,.440],s.ash,{bevel:.002})
    for(const z of [-1,1])for(const h of f.near ? [.052,.092,.132] : [.092])f.block([0,h,z*.213],[.236,f.near ? .034 : .114,.014],s.ash,{bevel:.002})
    f.block([0,.080,0],[.236,.060,.412],s.hay,{bevel:.012})
    if(f.near){
      for(const x of [-1,1])for(const z of [-1,1]){
        f.block([x*.127,.092,z*.215],[.018,.124,.018],s.brass,{bevel:.002})
      }
      f.at([0,.092,.2215],()=>f.stencil('31',.058,(u,v)=>[[u,-v,0],[0,0,1]],s.ink))
      f.tube([[-.05,.120,.02],[.02,.128,.09],[.07,.120,.02],[.01,.126,-.05],[-.04,.128,.04],[.03,.134,.06]] as Point[],.0052,s.guard,{smooth:true})
    }
    const small:[number,number,number][]=[[-.072,.130,.2],[.002,.138,-.1],[.074,.130,.12]]
    small.forEach(([x,h,turn],i)=>f.at([x,h,.02],()=>{
      f.turn([[-.195,0],[-.140,.036,[s.crimson,s.navy,s.guard][i]],[-.140,.027,s.brass],[-.128,.027,s.brass],[.060,.027,[s.paper,s.crimson,s.paper][i]],[.070,.022,s.brass],[.070,0,s.dark]],{wear:0})
      if(f.near)for(const z of [-.09,-.03,.03])f.turn([[z,.0275],[z,.0282,[s.crimson,s.paper,s.navy][i]],[z+.022,.0282,[s.crimson,s.paper,s.navy][i]],[z+.022,.0275,s.paper]],{wear:0})
    },[-.10,turn*.6,0]))
  })
  k.links.push({from:[-.55,.05,.20],to:[.55,.05,.20],r:.008,paint:s.guard})
  k.animate=(seconds,fire=0,count=fire>0 ? 0 : 1)=>{
    const open=openness(k.act,fire)
    arm.rotation.x=1.28*open+.006*Math.sin(seconds*8)
    const c=Math.cos(arm.rotation.x), q=Math.sin(arm.rotation.x)
    ram(.040,.040,-.12,.040,.064+c*.012+q*.17,pivotZ-c*.17+q*.012)
    shell.visible=count>0
    for(const [i,star] of stars.entries()){
      star.visible=open>.3 || !k.act.live
      star.rotation.z=seconds*(i ? -3.24 : 2.52)
    }
  }
  k.animate(0)
}

export function fireworkRocket(k:Kit) {
  k.make('New Year rocket',k.root,paper,[0,0,0],true)
  k.mark(k.root,'exhaust',0,0,.52)
}
