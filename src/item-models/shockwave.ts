import { Group } from 'three'
import type { Kit } from './index'
import { Forge } from './forge'
import { eyelet, gauge, needle, reading } from './fittings'
import { stock as s } from './paints'
import { openness } from './stagecraft'

// A road rammer hung under the tail: a cast sole on two rams and one great
// spring. It draws itself up, shivering, and slams the road. It hides
// neither lamps nor plate. The beam it hangs from is at y = 0.

const sole=-.105
export function shockwave(k:Kit) {
  const bridge=k.unit('bridge')
  k.make('Rammer beam',bridge,f=>{
    // A box beam with plated ends, two arms forward to the chassis.
    f.at([0,0,0],()=>f.plate([[-.055,-.036],[.055,-.036],[.055,.036],[-.055,.036]],1.00,s.attack,{bevel:.006,fillet:.012}),[0,Math.PI/2,0])
    for(const x of [-1,1]){
      f.block([x*.503,0,0],[.012,.094,.132],s.ink,{bevel:.003})
      if(f.near)for(const y of [-.024,.024])f.facing([x*.51,y,.034],[x,0,0],()=>f.bolt(.0085,s.steel,s.cream))
      // The ram's body.
      f.at([x*.30,.006,0],()=>f.turn([[-.105,.012],[-.105,.026,s.steel],[-.092,.034,s.steel],[-.078,.034,s.ink],[.052,.034,s.ink],[.058,.028,s.ink],[.074,.026,s.steel],[.074,0,s.steel]]),[-Math.PI/2,0,0])
      if(f.near){
        f.at([x*.30,.050,.040],()=>f.gland(.0085,s.steel,s.brass),[0,0,0])
        f.tube([[x*.30,.050,.058],[x*.28,.058,.094],[x*.20,.060,.100],[x*.12,.050,.070],[x*.085,.040,.050]],.0085,s.braid,{smooth:true})
      }
      // Hazard slashes on the back of the beam, laid on by brush.
      if(f.near)for(let i=0;i<4;i++)f.sign([[x*(.385+i*.030),-.034],[x*(.385+i*.030)+x*.014,-.034],[x*(.385+i*.030)+x*.034,.034],[x*(.385+i*.030)+x*.020,.034]],(u,v)=>[[u,v,.0562],[0,0,1]],s.cream,1,1)
    }
    // The spring's seat, the accumulator and its valve block.
    f.at([0,-.036,0],()=>f.turn([[-.012,0],[-.012,.080,s.steel],[0,.086,s.steel],[.010,.086,s.steel],[.010,0,s.steel]]),[-Math.PI/2,0,0])
    f.at([.0,.030,.030],()=>f.block([0,.014,0],[.17,.052,.060],s.alloy,{bevel:.004}))
    if(f.near){
      for(const x of [-.055,0,.055])f.facing([x,.044,.061],[0,0,1],()=>{f.hex(.013,.012,s.brass);f.at([0,0,.012],()=>f.turn([[0,.007],[.018,.007,s.steel],[.018,0,s.steel]]))})
      f.stencil('8',.052,(u,v)=>[[.235+u,-v,.0562],[0,0,1]],s.cream)
      f.at([-.225,0,.0565],()=>f.serial(.072,.040,s.brass,s.ink,s.steel))
    }
    for(const x of [-1,1])f.at([x*.42,.046,-.02],()=>eyelet(f,.018,.005))
    f.at([.118,.066,.045],()=>gauge(f,.028),[-.25,0,0])
  })
  // Two arms go forward into the chassis, as a tow bar does.
  k.make('Rammer arms',bridge,f=>{
    for(const x of [-1,1])f.at([x*.36,.004,-.17],()=>f.plate([[-.17,-.028],[.12,-.028],[.12,.028],[-.17,.012]],.016,s.ink,{bevel:.003,fillet:.010}),[0,Math.PI/2,0])
  })
  const hand=k.make('Rammer needle',bridge,f=>needle(f,.028),[.118,.066,.045],true)
  const spring=k.make('Rammer spring',bridge,f=>f.at([0,0,0],()=>f.coil(.062,.0095,.10,3.6,s.steel),[Math.PI/2,0,0]),[0,-.046,0],true)
  const foot=new Group()
  bridge.add(foot)
  k.make('Rammer sole',foot,f=>{
    // A sole with turned-up toes, ribbed on top, polished by the road below.
    const toe:[number,number][]=[[-.160,.046],[-.150,.018],[-.120,0],[.120,0],[.150,.018],[.160,.046],[.148,.048],[.139,.026],[.114,.014],[-.114,.014],[-.139,.026],[-.148,.048]]
    f.at([0,0,0],()=>f.plate(toe,.94,s.iron,{bevel:.003,edge:s.iron}),[0,Math.PI/2,0])
    f.block([0,.0205,0],[.86,.014,.20],s.attack,{bevel:.003})
    if(f.near)for(const x of [-.40,-.17,.17,.40])f.at([x,.030,0],()=>f.plate([[-.090,0],[.090,0],[.040,.026],[-.040,.026]],.010,s.attack,{bevel:.002}),[0,Math.PI/2,0])
    for(const x of [-1,1]){
      f.at([x*.30,.024,0],()=>f.turn([[0,.030],[.012,.030,s.steel],[.020,.0145,s.steel],[.155,.0145,s.bright],[.155,0,s.bright]]),[-Math.PI/2,0,0])
      if(f.near)f.facing([x*.30,.034,.030],[0,1,0],()=>f.bolt(.0075,s.steel))
    }
    f.at([0,.026,0],()=>f.turn([[0,.076],[.010,.076,s.steel],[.014,.050,s.steel],[.014,0,s.steel]]),[-Math.PI/2,0,0])
    if(f.near)f.at([0,.0278,.095],()=>f.at([0,0,0],()=>f.serial(.05,.018,s.brass,s.ink,s.steel),[-Math.PI/2,0,0]))
  })
  k.mark(bridge,'emitter',0,-.1,0)
  k.animate=(seconds,fire=0)=>{
    const open=openness(k.act,fire), falling=k.act.live && k.act.speed<-.2
    // Up against the spring while it gathers; then down on the road, once, hard.
    const gather=fire>0 || (k.act.live && open>.02 && !falling) ? .034*open+.0025*open*Math.sin(seconds*140) : 0
    const slam=falling ? .165*Math.sin(Math.PI*Math.min(1,Math.max(0,open)))**.5 : 0
    foot.position.y=sole+gather-slam+.0014*Math.sin(seconds*31)
    spring.scale.y=Math.max(.2,(-.046-(foot.position.y+.038))/.10)
    hand.rotation.set(-.25,0,0)
    hand.rotateZ(reading(.30+.68*open+.012*Math.sin(seconds*9)))
  }
  k.animate(0)
}
