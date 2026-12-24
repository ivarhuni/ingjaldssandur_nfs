import type { Kit } from './index'
import { Forge, type Cut } from './forge'
import { band, cradle, lens, shoe } from './fittings'
import { stock as s } from './paints'

// The milk lorry that never came back: a stainless tank with a nose, two
// tail fins and a bell of copper. The car rides it standing.

const y=.752
function express(f:Forge) {
  const n=f.near ? 9 : 4
  const nose:Cut[]=Array.from({length:n+1},(_,i)=>{const t=1-i/n;return [-1.720-.950*t,.560*(1-t**1.75)**.78,s.speed]})
  f.at([0,y,0],()=>{
    f.turn([...nose,[-1.700,.585,s.brass],[-1.640,.585,s.brass],[-1.636,.574,s.brass],[-1.20,.600,s.dairy],[-1.10,.604,s.speed],[-.98,.606,s.speed],[-.30,.612,s.dairy],[-.22,.612,s.speed],[-.06,.610,s.speed],[.46,.580,s.dairy],
      [.52,.572,s.speed],[.66,.540,s.speed],[.66,.500,s.steel],[.74,.470,s.straw],[.80,.470,s.violet],[.86,.440,s.blued],...Array.from({length:f.near ? 6 : 2},(_,i)=>{const t=(i+1)/(f.near ? 6 : 2);return [.86+.26*t,.440+.150*t**.7,s.copper] as Cut}),
      [1.135,.592,s.copper],[1.135,.560,s.copper],[.98,.430,s.soot],[.90,.20,s.soot],[.90,0,s.dark]],{sides:f.near ? 48 : 14,wear:.5})
    if(!f.near)return
    // Seams of the tank, each with its row of rivets.
    for(const [z,r] of [[-1.60,.5755],[-1.13,.6030],[-.95,.6065],[-.33,.6120],[-.03,.6095],[.43,.5820],[.62,.5490]])f.around(24,()=>f.facing([r,0,z],[1,0,0],()=>f.rivet(.011,s.steel)),z)
    for(const z of [-.78,-.50,.20])f.weld(Array.from({length:33},(_,i)=>{const r=z<0 ? .609 : .596;return [r*Math.cos(i*Math.PI/16),r*Math.sin(i*Math.PI/16),z] as const}),.006,s.weld)
    for(const a of [.18,Math.PI-.18])f.stencil('1944',.17,Forge.round(.6115,a,-.62),s.ink)
    // The bell is stiffened with hoops, and cooled by pipes.
    for(const [z,r] of [[.93,.512],[1.02,.560]])band(f,z,r-.004,1.2,s.steel,.030)
    f.around(10,()=>f.tube([[.500,0,.70],[.522,0,.78],[.500,0,.88],[.545,0,.98],[.592,0,1.08]],.0125,s.copper,{smooth:true,sides:6}),.2)
    // Filler lid with its wheel nut on top of the nose end.
    f.facing([0,.590,-1.40],[0,1,-.06],()=>{
      f.turn([[-.02,.120],[.020,.120,s.dairy],[.032,.134,s.steel],[.046,.134,s.steel],[.054,.110,s.dairy],[.066,.030,s.dairy],[.090,.030,s.brass],[.090,0,s.brass]])
      f.around(6,()=>f.facing([.124,0,.046],[0,0,1],()=>f.bolt(.011,s.brass)))
    })
  })
  // Portholes of thick glass either side.
  for(const e of [-1,1])f.at([e*.585,y+.06,-1.42],()=>lens(f,.150,s.brass,s.glass,.6),[0,e*Math.PI/2,0])
  // Two tail fins, folded at the edge, with a cream flash.
  for(const a of [66,114])f.at([0,y,0],()=>f.at([0,0,0],()=>{
    f.plate([[.52,-.36],[.775,.52],[.775,1.02],[.50,.70]],.042,s.speed,{bevel:.010,fillet:[0,.09,.05,0]})
    if(f.near){
      f.plate([[.640,.18],[.7795,.56],[.7795,1.015],[.640,.86]],.047,s.cream,{bevel:.004})
      for(const z of [-.16,.08,.32,.56])for(const t of [-1,1])f.facing([.600,z,t*.021],[0,0,t],()=>f.rivet(.011,s.steel))
    }
  },[Math.PI/2,0,0]),[0,0,a*Math.PI/180])
  // A grab rail along each flank.
  if(f.near)for(const e of [-1,1]){
    f.tube([[e*.40,y+.46,-1.05],[e*.455,y+.52,-1.00],[e*.455,y+.52,.10],[e*.40,y+.44,.16]],.016,s.bright)
    for(const z of [-.70,-.30])f.rod([e*.38,y+.44,z],[e*.455,y+.52,z],.012,s.bright)
  }
}

export function ride(k:Kit) {
  const left=k.unit('left'), under=k.unit('underbody')
  const saddle=k.mark(under,'saddle',0,1.48,0)
  under.position.y=-saddle.position.y
  k.make('Ride cradle',left,f=>{
    shoe(f,.30,.70)
    cradle(f,-.18,.185,.165,.10,s.ink,.022)
    cradle(f,.18,.185,.165,.10,s.ink,.022)
  })
  k.make('Saddle',under,f=>{
    // Four rubber shoes on a frame of tractor drawbar carry the car.
    for(const e of [-1,1]){
      f.at([e*.62,1.400,0],()=>f.plate([[-1.25,-.040],[1.25,-.040],[1.25,.040],[-1.25,.040]],.070,s.ink,{bevel:.008,fillet:.02}),[0,Math.PI/2,0])
      for(const z of [-1.05,1.05]){
        f.block([e*.66,1.452,z],[.34,.050,.42],s.rubber,{bevel:.012})
        f.at([e*.55,1.32,z*.62],()=>f.plate([[-.05,-.16],[.05,-.16],[.09,.05],[-.09,.05]],.050,s.steel,{bevel:.006}),[0,Math.PI/2,e*.55])
      }
      if(f.near)for(const z of [-1.18,-.92,.92,1.18])f.facing([e*.50+e*.0,1.401,z],[-e,0,0],()=>f.bolt(.020,s.steel,s.attack))
    }
    for(const z of [-.62,.62])f.at([0,1.392,z],()=>f.plate([[-.62,-.030],[.62,-.030],[.62,.030],[-.62,.030]],.060,s.ink,{bevel:.007}))
    // Stub wings that open once the tank is under the floor.
    for(const e of [-1,1])f.at([0,y+.02,0],()=>f.at([0,0,0],()=>{
      f.plate([[.50,-.50],[1.30,.52],[1.30,.96],[.50,.62]],.052,s.speed,{bevel:.012,fillet:[0,.14,.06,0]})
      if(f.near)f.plate([[1.05,.215],[1.3045,.545],[1.3045,.955],[1.05,.860]],.057,s.cream,{bevel:.004})
    },[Math.PI/2,0,0]),[0,e<0 ? Math.PI : 0,e*.10].map((v,i)=>i===1 ? 0 : i===2 ? (e<0 ? Math.PI-.10 : .10) : v) as [number,number,number])
  })
  const hull=k.make('Sunburst express',k.root,express,[0,0,0],true)
  k.mark(hull,'exhaust',0,y,1.135)
  // A single casting follows the active datum. No reparenting on fire.
  k.animate=(seconds,fire=0)=>{
    const flying=fire>0
    left.visible=!flying
    under.visible=flying
    hull.position.copy(flying ? under.position : left.position)
    hull.rotation.x=0
    hull.scale.setScalar(flying ? 1 : .27*left.scale.x)
    if (flying) hull.position.z+=.018*Math.sin(seconds*29)
    else hull.position.y+=(.185-.27*y+.002*Math.sin(seconds*9))*left.scale.x
  }
  k.act.leaves=true
  k.animate(0)
}
