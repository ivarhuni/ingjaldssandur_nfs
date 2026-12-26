import * as T from 'three'
import { Kit, type ItemModel, type Part } from './item-models'
import { flatten, forged } from './item-models/coat'
import { shade, whenShaded } from './item-models/shade'
import { arc, Forge, type Cut, type Point, type Spot } from './item-models/forge'
import { band, cradle, eyelet, handle, shoe } from './item-models/fittings'
import { stock as s } from './item-models/paints'
import { openness, thrown } from './item-models/stagecraft'
import { waveSheets, waveWater } from './wave-crest'

// The three home specials' models (I9 owns them; item-models holds the
// shared prizes). Metres in the vehicle's frame: +Y up, +Z to the rear.
// Roof parts ride the rails and leave the centre of the roof open, as the
// shared rail mounts do (DESIGN.md: the centre of the screen is the road
// ahead). The crest and the jet wash hang from the root, at road level
// round the car, and show while the item runs (animate with fire 1).

export type HomeModel = 'balebomb' | 'wave' | 'jet'

const sea=0x0f74d8, surf=0x17dce9, foam=0xf4ffff

// A round bale on its side, tied with twine and two painted straps, a fuse at
// the hub of one end, so it can roll: the axis runs along +Z, fuse end at +Z.
// Scale 1 is today's homing bale, 0.724 m in radius (track-machinery hayRoll).
export const baleSize={radius:.724, half:.705} as const
const rnd=(i:number)=>{const x=Math.sin(i*127.1+11.7)*43758.5453;return x-Math.floor(x)}
function bale(f:Forge) {
  const {radius:R,half:H}=baleSize, n=f.near ? 13 : 4
  // Rolled hay is never quite round: it sags between its strings.
  const flank:Cut[]=Array.from({length:n+1},(_,i)=>{const t=i/n*2-1;return [t*(H-.050),R-.006-.020*Math.cos(t*Math.PI*3.5)-.030*t**8,s.hay] as const})
  f.turn([[-H+.012,0],[-H+.012,R*.40,s.stubble],[-H,R*.80,s.stubble],[-H+.012,R*.93,s.stubble],...flank,[H-.012,R*.93,s.hay],[H,R*.80,s.stubble],[H-.012,R*.40,s.stubble],[H-.012,0,s.stubble]],{sides:f.near ? 40 : 13,wear:0})
  for(const z of [-.27,.27])f.turn([[z-.045,R-.012],[z-.045,R+.008,s.attack],[z+.045,R+.008,s.attack],[z+.045,R-.012,s.attack]],{sides:f.near ? 40 : 13,wear:.6})
  if(f.near){
    for(let i=0;i<9;i++){const z=-.60+i*.150;if(Math.abs(Math.abs(z)-.27)>.06)f.turn([[z-.006,R-.02],[z,R-.004,s.rope],[z+.006,R-.02,s.rope]],{sides:36,wear:0})}
    for(const z of [-.27,.27])f.at([0,0,z],()=>f.at([0,R+.012,0],()=>{
      f.block([0,0,0],[.070,.014,.104],s.brass,{bevel:.003})
      f.block([.016,.006,0],[.016,.016,.070],s.steel,{bevel:.003})
    },[0,0,0]))
    // The spiral it was rolled in, and stalks that got away.
    for(const e of [-1,1])f.tube(Array.from({length:44},(_,i)=>{const t=i/43,a=t*Math.PI*7;return [(.10+.50*t)*Math.cos(a),(.10+.50*t)*Math.sin(a),e*(H-.014+.010*Math.sin(t*2.5))] as Point}),.013,s.hay,{sides:5,caps:false})
    for(let i=0;i<110;i++){
      const a=rnd(i)*Math.PI*2, end=i%5===0, e=i%2 ? 1 : -1, z=end ? e*(H-.01) : (rnd(i+400)*2-1)*(H-.06), r=end ? .2+.45*rnd(i+90) : R-.03
      const l=.05+.10*rnd(i+800), w=(rnd(i+33)-.5)*1.6, q=(rnd(i+77)-.5)*1.5
      f.at([r*Math.cos(a),r*Math.sin(a),z],()=>f.block([0,l/2,0],[.0055,l,.0030],i%3 ? s.hay : s.stubble,{bevel:.0004}),end ? [e*(1.1+.3*w),q,a] : [w,q*.5,a-Math.PI/2+q*.6])
    }
  }
  // The hub: a turned plug and a cord.
  f.at([0,0,H],()=>{
    f.turn([[-.03,.085],[.018,.085,s.ink],[.018,.100,s.brass],[.036,.100,s.brass],[.036,.060,s.brass],[.062,.050,s.attack],[.092,.030,s.attack],[.092,0,s.dark]])
    if(f.near)f.around(6,()=>f.facing([.080,0,.036],[0,0,1],()=>f.bolt(.0085,s.steel)))
    f.tube([[0,0,.08],[.010,.012,.14],[-.012,.004,.21],[.004,-.010,.27],[0,0,.32]],.014,s.rope,{smooth:true})
  })
}
// A spitting fuse: thin bright needles every way.
function spark(f:Forge, size:number) {
  const n=f.near ? 11 : 6
  for(let i=0;i<n;i++){
    const long=size*(.45+.62*rnd(i+5))
    f.at([0,0,0],()=>f.turn([[-long*.12,0],[0,size*.045,i%3 ? s.ember : s.core],[long,0,i%3 ? s.ember : s.core]],{sides:4,wear:0}),[i*2.399,i*1.117,0])
  }
  f.ball(size*.12,s.core,{steps:f.near ? 6 : 3})
}

// Held: the bale on the left rail, fuse out to the side, and a blasting box
// on the right rail. Nothing above the centre of the roof.
function baleMount(k:Kit) {
  const scale=.232, y=.040+baleSize.radius*scale
  const left=k.unit('left'), right=k.unit('right')
  k.make('Bale bomb cradle',left,f=>{
    shoe(f,.36,.44)
    // Two bent tines off a hay fork hold it.
    for(const x of [-.10,.10])for(const e of f.near ? [-1,1] : [1])f.tube([[x,.034,0],[x,.036,e*.10],[x,.062,e*.165],[x,.120,e*.196],[x,.170,e*.204]],t=>.0085*(1-.55*t*t),s.steel,{smooth:true})
    if(f.near)f.at([-.12,.0265,.16],()=>f.serial(.060,.034,s.brass,s.ink,s.steel),[-Math.PI/2,0,0])
  })
  const roll=k.make('Bale bomb roll',left,bale,[0,y,0],true)
  roll.scale.setScalar(scale)
  // Axis across the car, the fuse end outwards.
  roll.rotation.y=-Math.PI/2
  const flicker=k.make('Bale bomb spark',left,f=>spark(f,.070),[-(baleSize.half+.33)*scale,y,0],true)
  k.make('Bale bomb plunger',right,f=>{
    shoe(f,.25,.34)
    // Ash boards, dovetailed, with brass corners and two terminals.
    f.block([0,.092,0],[.180,.128,.240],s.ash,{bevel:.004})
    f.block([0,.160,0],[.196,.012,.256],s.attack,{bevel:.003})
    if(f.near){
      for(const x of [-1,1])for(const z of [-1,1])f.block([x*.090,.092,z*.120],[.014,.130,.014],s.brass,{bevel:.002})
      f.at([0,.100,.1212],()=>{f.serial(.082,.044,s.brass,s.ink,s.steel)})
      for(const x of [-1,1])f.facing([x*.060,.166,.090],[0,1,0],()=>{f.hex(.012,.008,s.brass);f.at([0,0,.008],()=>f.turn([[0,.005],[.014,.005,s.steel],[.014,.010,s.brass],[.022,.010,s.brass],[.022,0,s.brass]]))})
      // A coil of bell wire hung on its side.
      for(let i=0;i<3;i++)f.at([-.103-.007*i,.095,0],()=>eyelet(f,.045-.002*i,.0038,i%2 ? s.attack : s.cream),[0,Math.PI/2,0])
    }
    f.at([0,.166,-.010],()=>f.turn([[0,.026],[.008,.026,s.brass],[.014,.017,s.brass],[.030,.017,s.brass],[.030,0,s.dark]]),[-Math.PI/2,0,0])
  })
  const push=k.make('Bale bomb handle',right,f=>{
    f.rod([0,-.09,0],[0,.072,0],.0085,s.bright)
    f.at([0,.074,0],()=>handle(f,.0125,.150,s.brass),[0,Math.PI/2,0])
  },[0,.176,-.010],true)
  k.links.push({from:[-.42,.05,.12],to:[.52,.08,.09],r:.007,paint:s.attack})
  k.animate=(seconds,fire=0)=>{
    const open=openness(k.act,fire)
    // The bale is gone the moment it is thrown; the handle goes down.
    roll.visible=!(k.act.live && k.act.since<9 && k.act.open>.05)
    flicker.visible=roll.visible && open>.02
    flicker.scale.setScalar(.8+.35*Math.abs(Math.sin(23*seconds)))
    flicker.rotation.x=7*seconds
    push.position.y=.176-.066*Math.min(1,Math.max(0,open))+.0015*Math.sin(seconds*9)
  }
  k.animate(0)
}

// In flight: today's bale size, drawn from instanced pools by the show.
// The roll is centred on its axis, which runs across the road (+X), with
// the fuse at +X. The spark is centred; the shadow and the straw sit on
// the road under and behind the bale.
// One set for the flat enamel and one for the lit paint of High.
type FlightParts={roll:T.BufferGeometry, spark:T.BufferGeometry, shadow:T.BufferGeometry, straw:T.BufferGeometry}
const flightParts:{plain?:FlightParts, fine?:FlightParts}={}
export const sparkReach=baleSize.half+.33
export function baleFlight():FlightParts {
  const {fine}=new Kit('circuit'), grade=fine ? 'fine' : 'plain', made=flightParts[grade]
  if (made) return made
  const cast=(draw:(f:Forge)=>void, shaded=false)=>{
    const g=forged(draw,fine)
    if(shaded)shade([{geometry:g,matrix:new T.Matrix4(),fresh:true}],undefined,.03)
    // The shade is read out of what flattening throws away, and made in steps it lies later.
    if(!fine)whenShaded(()=>{flatten(g)})
    return g
  }
  const roll=cast(f=>f.at([0,0,0],()=>bale(f),[0,Math.PI/2,0]),true)
  // On High the sun draws the shadow; below it a soft dark patch stands in.
  const across=fine ? .12 : .85, along=fine ? .12 : .75
  const shadow=cast(f=>f.at([0,0,0],()=>f.within(new T.Matrix4().makeScale(across,along,1),()=>f.turn([[0,1],[.002,0,s.dark]],{sides:16,wear:0})),[-Math.PI/2,0,0]))
  // Loose straw thrown up behind the bale.
  const straw=cast(f=>{
    for(let i=0;i<(fine ? 54 : 14);i++){
      const l=.07+.13*rnd(i+60), z=.80+2.3*rnd(i+3)**1.4, rise=(z-.6)*.24
      f.at([(rnd(i)-.5)*1.5,.06+(.10+rise)*rnd(i+20)*1.8,z],()=>f.block([0,0,0],[l,.007,.0045],i%3 ? s.hay : s.stubble,{bevel:.0008}),[i*1.3,i*2.1,i*.7])
    }
  })
  const parts={roll,spark:cast(f=>spark(f,.26)),shadow,straw}
  whenShaded(()=>{flightParts[grade]??=parts})
  return parts
}

// A curling water wall either side of the car and a bow wave in front:
// the 6 m crest. The profile is x across, y up, from the foot outwards.
const curl:[number,number,number][]=[
  [1.55,0,sea],[2.15,.34,sea],[2.6,.78,surf],[2.92,1.12,surf],[2.98,1.3,foam],[2.7,1.4,foam],[2.4,1.22,surf],
]
// A wooden surfboard lying flat on felt pads, nose forward. It stays below the
// centre notch of the roof, and its nose starts behind the point where the
// sight line to a rival 20 m ahead dips nearest the roof.
const board:Spot[]=[
  [0,-.55],[.075,-.525],[.135,-.462],[.200,-.330],[.250,-.140],[.272,.080],[.268,.320],[.243,.540],[.200,.730],[.140,.880],[.085,.935],[.030,.905],[0,.880],
]
function waveMount(k:Kit) {
  const left=k.unit('left'), right=k.unit('right')
  // The board stands on its rail in two J-hooks, its deck turned to whoever
  // follows, so the road over the middle of the roof stays free.
  const lean=1.01
  k.make('Wave surfboard',left,f=>{
    for (const z of [-.12,.52]) {
      f.block([.04,.010,z],[.34,.020,.060],s.rubber,{bevel:.004})
      f.tube([[.205,.130,z],[.207,.060,z],[.180,.028,z],[.120,.030,z],[-.095,.360,z],[-.108,.385,z]],.011,s.zinc,{smooth:f.near})
      f.rod([-.060,.020,z],[-.050,.286,z],.008,s.zinc)
    }
    const outline:Spot[]=[...board,...board.slice(1,-1).reverse().map(([x,z]):Spot=>[-x,z])].map(([x,z])=>[x,-z] as Spot)
    const smooth=(scale:number):Spot[]=>outline.map(([x,z])=>[x*scale,(z+.19)*(1-(1-scale)*.36)-.19])
    f.at([.040,.272,0],()=>f.at([0,0,0],()=>{
      // A cedar core between two glassed skins, with a rolled rail.
      f.plate(smooth(1),.052,s.speed,{bevel:.016,fillet:.05})
      f.at([0,0,.0262],()=>f.plate(smooth(.80),.002,s.cream,{bevel:.0006,fillet:.04,wear:0}))
      f.at([0,0,.0276],()=>f.plate(smooth(.72),.002,s.speed,{bevel:.0006,fillet:.04,wear:0}))
      f.block([0,-.15,.0292],[.020,1.26,.0016],s.ash,{bevel:.0004})
      if(f.near)for(const x of [-1,1])f.block([x*.062,-.16,.0290],[.010,1.10,.0016],s.guard,{bevel:.0004})
      if(f.near)f.at([0,.22,.0292],()=>f.stencil('66',.110,(u,v)=>[[u,-v,0],[0,0,1]],s.ink))
      // Leash plug and a pad for the feet.
      if(f.near){
        f.at([.10,-.80,.0285],()=>f.turn([[0,.018],[.003,.018,s.brass],[.003,.010,s.brass],[.001,0,s.dark]]))
        for(let i=0;i<5;i++)f.block([0,-.56-.040*i,.0300],[.24-.022*i,.026,.005],s.rubber,{bevel:.0015})
      }
      // Two leather straps with buckles hold it to the hooks.
      for(const z of f.near ? [.12,-.52] : []){
        f.block([0,z,.0315],[.52,.034,.0035],s.leather,{bevel:.001})
        f.at([.12,z,.0345],()=>{f.block([0,0,0],[.040,.046,.004],s.brass,{bevel:.0015});f.block([.004,0,.002],[.006,.036,.005],s.steel,{bevel:.001})})
      }
    },[-Math.PI/2,0,0]),[0,0,-lean])
  })
  // The oar he rows home with when the wave has gone.
  k.make('Wave oar',right,f=>{
    for(const z of [-.20,.30]){
      f.block([0,.016,z],[.14,.032,.050],s.rubber,{bevel:.005})
      if(f.near)f.at([0,.052,z],()=>f.clip(.0195,s.bright,.022))
    }
    f.at([0,.052,0],()=>f.turn([[-.80,0],[-.80,.018,s.rubber],[-.68,.020,s.rubber],[-.68,.017,s.ash],[.36,.0175,s.ash],[.44,.014,s.ash],[.44,0,s.ash]],{sides:f.near ? 14 : 5}))
  },[0,0,0])
  k.make('Wave oar blade',right,f=>f.at([0,.052,.62],()=>{
    f.plate([[-.014,.24],[-.060,.10],[-.066,-.16],[-.040,-.215],[.040,-.215],[.066,-.16],[.060,.10],[.014,.24]],.014,s.speed,{bevel:.004,fillet:[0,.05,.03,.03,.03,.03,.05,0]})
    f.plate([[-.066,-.150],[-.0395,-.2155],[.0395,-.2155],[.066,-.150]],.0155,s.cream,{bevel:.003})
    if(f.near)f.rod([0,.24,0],[0,-.08,0],.008,s.ash)
  },[-Math.PI/2,0,.62]))
  const crest=k.fine ? k.add('Wave crest',k.root,waveSheets,waveWater()) : k.part('Wave crest',k.root,k.lit(()=>{
    const stations=[-4.2,-3.2,-2.2,-1.1,0,1.1,2.2]
    for (const s of [-1,1]) for (let i=1;i<stations.length;i++) for (let j=1;j<curl.length;j++) {
      // Taper the wall towards the bow and the tail.
      const height=(z:number)=>.55+.45*Math.min(1,(z+4.4)/2,(2.6-z)/1.6)
      const point=(z:number,c:number):[number,number,number]=>[s*curl[c][0],curl[c][1]*height(z),z]
      const a=stations[i-1], b=stations[i]
      const [p,q,r,t]=s>0 ? [point(a,j-1),point(b,j-1),point(b,j),point(a,j)] : [point(b,j-1),point(a,j-1),point(a,j),point(b,j)]
      k.face(curl[j][2],p,q,r,t)
      k.face(curl[j][2],t,r,q,p)
    }
    // The bow: a low foam arc joining the walls ahead of the nose.
    for (let i=0;i<8;i++) {
      const arc=(n:number,r:number,y:number):[number,number,number]=>{
        const a=Math.PI*(n/8)
        return [-Math.cos(a)*r,y,-4.2-Math.sin(a)*.9*r/1.6]
      }
      k.face(surf,arc(i,1.55,0),arc(i+1,1.55,0),arc(i+1,1.2,.55),arc(i,1.2,.55))
      k.face(foam,arc(i,1.2,.55),arc(i+1,1.2,.55),arc(i+1,.9,.62),arc(i,.9,.62))
    }
  }),0,0,0)
  crest.visible=false
  k.animate=(seconds,fire=0,level=1)=>{
    crest.visible=fire>0
    if(k.fine)waveWater().uniforms.seconds.value=seconds
    // fire is 1 while it runs, more for a hot one: a wider crest, further ahead.
    crest.scale.set(fire*(1+.5*(level-1)),fire*(1+.08*Math.sin(9*seconds)),fire)
  }
}

// Two ram jets from exhaust silencers, long and slim, a spike in each mouth.
// Carried they are shut and cold. Running they rise on their struts and the
// tail irons open. The wash: bars of light that stream back over the 12 m
// behind the car.
const jetY=.158, irons=7
function jetMount(k:Kit) {
  const flames:Part[]=[], poses:((open:number,seconds:number,fire:number,level:number,kick:number)=>void)[]=[]
  for (const side of [-1,1]) {
    const rail=k.unit(side<0 ? 'left' : 'right')
    k.make('Jet shoe',rail,f=>{
      shoe(f,.215,.60)
      for(const z of [-.18,.16])for(const x of [-1,1])f.at([x*.074,0,z],()=>f.plate([[-.030,.022],[.030,.022],[.012,.074],[-.012,.074]],.010,s.ink,{fillet:[0,0,.011,.011],bevel:.002}),[0,Math.PI/2,0])
    })
    const pod=new T.Group()
    rail.add(pod)
    k.make('Jet pod',pod,f=>{
      f.turn([[-.330,.070],[-.420,.080,s.soot],[-.505,.098,s.bright],...arc(-.505,.1035,.0055,-1.7,-4.4,f.near ? 4 : 1,s.bright),[-.470,.1115,s.bright],[-.466,.1125,s.speed],[-.300,.118,s.speed],[-.300,.1195,s.cream],[-.262,.1195,s.cream],[-.262,.118,s.cream],[-.020,.118,s.speed],
        [.060,.112,s.speed],[.060,.104,s.speed],[.090,.101,s.dairy],[.180,.099,s.dairy],[.180,.104,s.steel],[.200,.104,s.steel],[.200,.097,s.steel],[.290,.092,s.straw],[.350,.090,s.violet],[.372,.088,s.blued],[.372,.080,s.steel],[.250,.070,s.soot],[.250,0,s.dark]])
      f.turn([[-.560,0],[-.470,.030,s.steel],[-.380,.056,s.attack],[-.330,.060,s.steel],[-.330,0,s.dark]],{sides:f.near ? 22 : 7})
      cradle(f,-.18,0,.120,.070,s.ink,.016)
      cradle(f,.16,0,.103,.070,s.ink,.016)
      band(f,-.030,.1182,.8)
      band(f,.110,.101,2.3,s.steel,.015)
      if(f.near){
        for(const a of [.5,Math.PI-.5])f.stencil('24',.066,Forge.round(.1183,a,-.160),s.ink)
        for(const [z,r] of [[-.440,.1137],[-.075,.1180],[.045,.1138]])f.around(12,()=>f.facing([r,0,z],[1,0,0],()=>f.rivet(.0050,s.steel)))
        f.around(3,()=>f.at([.083,0,-.40],()=>f.block([0,0,0],[.046,.0045,.090],s.steel,{bevel:.0015})),.5)
        // A scoop on its back, and the fuel pipe.
        f.at([0,.112,-.195],()=>f.plate([[-.030,-.004],[.030,-.004],[.022,.026],[-.022,.026]],.085,s.speed,{bevel:.003}))
        f.at([0,.123,-.2385],()=>f.block([0,0,0],[.034,.016,.002],s.dark,{bevel:.0004}))
        f.tube([[.050,.100,-.10],[.062,.108,-.02],[.058,.104,.08],[.050,.094,.15],[.036,.090,.20]],.0060,s.copper,{smooth:true})
        f.weld(Array.from({length:17},(_,i)=>[.0975*Math.cos(i*Math.PI/8),.0975*Math.sin(i*Math.PI/8),.201] as Point),.0026,s.weld)
      }
      // One pressed fin outwards.
      f.at([0,0,.10],()=>f.plate([[.100,-.13],[.162,.10],[.162,.19],[.092,.14]],.010,s.speed,{bevel:.003,fillet:[0,.02,.014,0]}),[Math.PI/2,0,0])
    })
    const leaves:Part[]=[]
    for(let i=0;i<irons;i++){
      const ray=new T.Group()
      ray.rotation.z=i*2*Math.PI/irons
      ray.position.z=.366
      pod.add(ray)
      leaves.push(k.make('Jet iron',ray,f=>f.at([-.084,0,0],()=>{
        const w=Math.PI/irons*1.12
        if(!f.near)return f.turn([[0,.084],[.110,.070,s.steel]],{from:-w,to:w,sides:irons*2})
        f.turn([[0,.080],[0,.084,s.steel],[.050,.082,s.straw],[.080,.077,s.violet],[.110,.070,s.blued],[.111,.066,s.steel],[.060,.074,s.soot],[0,.080,s.soot]],{from:-w,to:w,sides:irons*3})
      }),[.084,0,0],true))
    }
    // The show looks for the flame .5 m up and .55 m back of this frame.
    const mouth=new T.Group()
    mouth.position.set(0,-.5,.46-.55)
    pod.add(mouth)
    flames.push(k.make('Jet afterburner',mouth,f=>f.at([0,.5,.55],()=>{
      const cuts:[number,number][]=[[-.02,.056],[.10,.070],[.24,.034],[.38,.056],[.54,.024],[.68,.040],[.84,.014],[.98,0]]
      f.turn(cuts.map(([z,r],i)=>[z,r,i<4 ? s.core : s.fire] as Cut),{sides:f.near ? 18 : 7,wear:0})
    }),[0,0,0],true))
    poses.push((open,seconds,fire,level,kick)=>{
      pod.position.set(fire>0 ? .0015*Math.sin(seconds*97+side) : 0,jetY+.050*open,-.028*open*(1-.4*kick))
      pod.rotation.x=.035*open
      const flare=-.10+(.40+.04*level)*open
      for(const leaf of leaves)leaf.rotation.y=flare
    })
  }
  for (const flame of flames) flame.visible=false
  k.anchors.flames=flames
  k.links.push({from:[-.58,.055,.08],to:[.58,.055,.08],r:.013,paint:s.braid})
  const wash=k.make('Jet wash chevrons',k.root,f=>{
    // Four pairs of thin bars 3 m apart, low over the road, pointing back.
    for (let n=0;n<4;n++) for (const e of [-1,1]) {
      const z=n*3
      f.tube([[e*1.5,.10,z],[e*.75,.10,z+.45],[e*.05,.10,z+.88]],t=>.008+.016*Math.sin(Math.PI*t),n%2 ? s.fire : s.ember,{sides:5})
    }
  },[0,0,0],true)
  wash.visible=false
  k.animate=(seconds,fire=0,level=1)=>{
    const open=openness(k.act,Math.min(1,fire))
    poses.forEach(p=>p(open,seconds,fire,level,thrown(k.act,0)))
    wash.visible=fire>0
    for (let i=0;i<2;i++) {
      flames[i].visible=fire>0
      flames[i].scale.set(1,1,fire*(1+.12*Math.sin(47*seconds+2*i)))
    }
    // Behind the rear bumper, streaming back and repeating every 3 m.
    // fire is 1 while it burns, more for a hot one: a longer, wider wash.
    const length=fire*(1+.5*(level-1))
    wash.scale.set(fire,fire,length)
    wash.position.z=2.4+length*((seconds*18)%3)
  }
  k.animate(0)
}

const draw:Record<HomeModel,(k:Kit)=>void> = {balebomb:baleMount, wave:waveMount, jet:jetMount}

// As item-models build(): geometry is shared per name, each part leased.
export function homeModel(kind:HomeModel):ItemModel {
  const kit=new Kit('circuit')
  kit.root.name=kind
  draw[kind](kit)
  kit.settle()
  const { root, act, anchors, animate, parts }=kit
  root.updateMatrixWorld()
  return { root, act, anchors, animate, parts, rig:p=>kit.rig(p), dispose:()=>kit.dispose() }
}
