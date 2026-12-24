import { Group } from 'three'
import type { Kit } from './index'
import { arc, Forge, type Point } from './forge'
import { band, cradle, gauge, handle, needle, reading, shoe } from './fittings'
import { stock as s, type Paint } from './paints'
import { openness, thrown } from './stagecraft'

// A milking carousel that throws paint: six stainless teat cups on a wheel,
// a chain drive with a hand crank, and a wire basket of paint balls that
// feeds it through a ribbed milk hose.

const axis=.170, ring=.076, cup=.0345, pitch=5*Math.PI/180
export function gatling(k:Kit) {
  const left=k.unit('left'), right=k.unit('right')
  k.make('Carousel shoe',left,f=>{
    shoe(f,.225,.70)
    for(const x of [-1,1])f.at([x*.098,0,.215],()=>f.plate([[-.055,.022],[.055,.022],[.022,axis-.030],[-.022,axis-.030]],.012,s.ink,{fillet:[0,0,.020,.020],bevel:.0025}),[0,Math.PI/2,0])
    if(f.near)for(const x of [-1,1])f.facing([x*.104,axis-.052,.215],[x,0,0],()=>f.bolt(.012,s.steel,s.cream))
    f.at([0,0,-.215],()=>f.block([0,.040,0],[.10,.030,.050],s.rubber,{bevel:.006}))
  })
  const head=new Group()
  head.position.set(0,axis-.052,.215)
  left.add(head)
  const inner=(draw:()=>void, f:Forge)=>f.at([0,.052,-.215],draw)
  const block=k.make('Carousel drive',head,f=>inner(()=>{
    // The gear case, a cast bell with a lid of six bolts.
    f.turn([[.060,.050],[.060,.112,s.attack],[.074,.119,s.attack],[.120,.119,s.attack],[.120,.126,s.steel],[.140,.126,s.steel],[.140,.117,s.steel],[.205,.110,s.attack],[.262,.086,s.attack],
      ...arc(.262,.060,.026,Math.PI/2,0,f.near ? 5 : 1,s.attack),[.288,.030,s.attack],[.288,.022,s.steel],[.300,.022,s.steel],[.300,0,s.steel]])
    if(f.near){
      f.around(8,()=>f.facing([.1225,0,.1205],[0,0,-1],()=>f.bolt(.0062,s.steel)),.2)
      for(const a of [.62,Math.PI-.62])f.stencil('6',.056,Forge.round(.1185,a,.098),s.cream)
      f.at([.066,.0905,.168],()=>f.serial(.058,.034,s.brass,s.ink,s.steel),[-Math.PI/2,0,-.62])
    }
    // The hopper the milk hose comes up into.
    f.at([.030,-.082,.165],()=>f.turn([[-.052,.026],[-.052,.044,s.dairy],[-.040,.048,s.dairy],[.010,.040,s.dairy],[.010,.030,s.dairy]]),[-1.15,0,.2])
    // Chain case down the outer side, chain and both sprockets showing.
    f.at([-.128,.004,.115],()=>{
      f.plate([[-.036,-.050],[.120,-.034],[.120,.034],[-.036,.050]],.010,s.ink,{fillet:[.046,.032,.032,.046],bevel:.0025})
      if(!f.near)return
      f.at([0,0,-.010],()=>sprocket(f,.036,14))
      f.at([.088,0,-.010],()=>sprocket(f,.022,9))
      chain(f,.036,.022,.088)
    },[0,-Math.PI/2,0])
    band(f,.072,.1185,1.9)
    // The gauge looks back at the driver.
    f.at([-.040,.118,.150],()=>gauge(f,.031),[-.4,0,0])
    f.rod([-.040,.084,.140],[-.040,.114,.136],.0074,s.brass)
  },f))
  const hand=k.make('Paint needle',block,f=>needle(f,.031),[-.040,.170,-.065],true)
  hand.rotation.order='XYZ'
  // The crank turns with the wheel, one for three.
  const crank=k.make('Carousel crank',head,f=>{
    f.at([0,0,0],()=>f.turn([[-.012,0],[-.012,.015,s.steel],[.016,.015,s.steel],[.022,.009,s.steel],[.022,0,s.steel]]),[0,-Math.PI/2,0])
    f.at([-.014,0,.034],()=>f.plate([[-.012,-.046],[.012,-.046],[.012,.046],[-.012,.046]],.008,s.steel,{fillet:.0115}),[-Math.PI/2,Math.PI/2,0])
    f.at([-.048,0,.068],()=>f.turn([[-.034,0],[-.034,.013,s.ash],...arc(-.006,.0125,.0085,Math.PI*.8,Math.PI*.2,f.near ? 6 : 2,s.ash),[.026,.012,s.ash],[.030,.0068,s.brass],[.040,.0068,s.brass],[.040,0,s.brass]]),[0,Math.PI/2,0])
  },[-.146,.056,-.012],true)

  const spin=k.anchors.spin=k.make('Six-barrel rotor',head,f=>{
    // Two stainless wheels carry six cups with rubber lips.
    f.turn([...arc(-.590,0,.034,Math.PI,Math.PI/2,f.near ? 5 : 2,s.brass),[-.560,.034,s.brass],[-.560,.020,s.brass],[-.040,.020,s.steel],[.060,.022,s.steel],[.060,0,s.steel]],{sides:f.near ? 16 : 5})
    for(const [z,r] of (f.near ? [[-.470,.116],[-.018,.116]] : [[-.470,.116]]) as [number,number][])f.at([0,0,z],()=>wheel(f,r,z<-.5 ? s.brass : s.dairy))
    f.around(6,i=>f.at([ring,0,0],()=>{
      // Black rubber folds out over the rim of each cup, as on the cow.
      const belt=i%2 ? s.cream : s.attack
      if(!f.near)return f.turn([[-.600,0],[-.612,.026,s.pink],[-.612,.044,s.rubber],[-.570,.034,s.rubber],[-.570,cup,s.dairy],[-.300,cup,s.dairy],[-.200,cup,belt],[-.060,.022,s.dairy]],{sides:6})
      f.turn([[-.560,.020],[-.600,.022,s.pink],...arc(-.603,.0345,.0095,-2.2,-5.2,5,s.rubber),[-.576,.0300,s.rubber],[-.566,.0300,s.rubber],[-.566,.0325,s.dairy],[-.530,cup,s.dairy],
        [-.300,cup,s.dairy],[-.296,cup+.002,belt],[-.226,cup+.002,belt],[-.222,cup,s.dairy],[-.080,.0300,s.dairy],[-.056,.020,s.dairy],[.030,.020,s.rubber],[.030,.012,s.rubber]],{sides:16,wear:.5})
      f.at([0,0,-.566],()=>f.turn([[0,.0215],[.001,0,s.dark]],{sides:10,wear:0}))
      if(!f.near)return
      // Each cup has its pulse tube, and paint that missed.
      f.tube([[cup,0,-.12],[cup+.013,.004,-.09],[cup+.010,.010,-.02],[.006,.016,.026]],.0052,s.rubber,{smooth:true,sides:7})
      f.sign([[-.010,-.012],[.012,-.016],[.009,.030+.01*(i%3)],[-.004,.018]],Forge.round(cup,i*1.7,-.530),i%2 ? s.pink : s.milk,2,2)
    }))
  },[0,.052,-.215],true)
  k.mark(left,'muzzle',0,axis+Math.sin(pitch)*.84,.215-Math.cos(pitch)*.84)

  // The basket lies on its side: a wire drum between two pressed ends.
  k.make('Basket shoe',right,f=>{
    shoe(f,.30,.62)
    cradle(f,-.225,.182,.146,.115,s.ink,.018)
    cradle(f,.225,.182,.146,.115,s.ink,.018)
    // The way out: a boot with a clamp for the milk hose.
    f.at([-.105,.062,.02],()=>f.turn([[-.050,.030],[-.050,.040,s.rubber],[.020,.046,s.rubber],[.060,.060,s.rubber],[.060,.050,s.rubber]]),[-.4,Math.PI/2,0])
    f.at([-.135,.075,.02],()=>f.clip(.0415,s.bright),[-.4,Math.PI/2,0])
  })
  const drum=k.make('Ball drum',right,f=>{
    const R=.142, half=.265
    for(const e of [-1,1])f.at([0,0,e*half],()=>{
      f.turn(e<0 ? [[-.020,0],[-.020,.030,s.brass],[-.012,.036,s.brass],[-.010,.060,s.attack],[-.004,.070,s.attack],[-.004,.112,s.attack],[-.012,.122,s.attack],[-.012,R,s.attack],[.018,R,s.attack],[.018,.12,s.attack]]
        : [[-.018,.12],[-.018,R,s.attack],[.012,R,s.attack],[.012,.122,s.attack],[.004,.112,s.attack],[.004,.070,s.attack],[.010,.060,s.attack],[.012,.036,s.brass],[.020,.030,s.brass],[.020,0,s.brass]])
      if(f.near)f.around(6,()=>f.facing([.092,0,e*.004],[0,0,e],()=>f.bolt(.0072,s.steel,undefined,.7)))
    })
    f.around(f.near ? 16 : 6,()=>f.tube([[R-.004,0,-half],[R-.004,0,half]],.0032,s.bright,{sides:f.near ? 5 : 3,caps:false}))
    if(f.near)for(const z of [-.13,0,.13])f.tube(Array.from({length:30},(_,i)=>[(R-.001)*Math.cos(i*Math.PI/15),(R-.001)*Math.sin(i*Math.PI/15),z] as Point),.0030,s.bright,{closed:true,sides:6})
    if(!f.near)f.turn([[-half,.122],[-.09,.128,s.pink],[.09,.124,s.milk],[half,.122,s.pink]],{sides:10,wear:0})
    else for(let j=0;j<6;j++){
      const z=-.222+j*.089
      f.around(5,i=>f.at([.081,0,z+.012*Math.sin(i*2.1+j)],()=>ball(f,.0475,(i+j)%2 ? s.pink : s.milk,.6,9,6)),j*.63)
    }
    f.at([0,0,half+.030],()=>handle(f,.011,.05,s.brass))
  },[0,.182,0],true)
  k.links.push({from:[-.530,.050,.05],to:[.470,.055,.02],r:.0135,paint:s.ribbed})
  k.animate=(seconds,fire=0,charges=3)=>{
    const open=openness(k.act,fire), kick=thrown(k.act,fire)
    head.rotation.x=pitch*open
    head.position.z=.215+.010*open*(fire ? 1+Math.sin(seconds*71) : 0)+.012*kick
    spin.rotation.z=seconds*(.9+fire*17)
    crank.rotation.x=-seconds*(.3+fire*5.7)
    drum.rotation.z=seconds*(.22+fire*2.6)
    hand.rotation.set(-.4,0,0)
    hand.rotateZ(reading(.18+.2*charges+.55*open+.02*Math.sin(seconds*(5+fire*33))))
  }
  k.animate(0)
}

function wheel(f:Forge, r:number, paint:Paint) {
  f.plate(Array.from({length:f.near ? 30 : 6},(_,i,)=>{const n=f.near ? 30 : 6, a=i*2*Math.PI/n;return [r*Math.cos(a),r*Math.sin(a)] as const}),.013,paint,
    {bevel:.0025,holes:Array.from({length:6},(_,i)=>{const a=(i+.5)*Math.PI/3;return [r*.72*Math.cos(a),r*.72*Math.sin(a),.012] as const})})
}
function sprocket(f:Forge, r:number, teeth:number) {
  f.plate(Array.from({length:teeth*4},(_,i)=>{const a=i*Math.PI*2/(teeth*4), q=r*[.90,.90,1.06,1.06][i%4];return [q*Math.cos(a),q*Math.sin(a)] as const}),.0045,s.steel,{bevel:.0004})
  f.at([0,0,-.004],()=>f.bolt(r*.30,s.brass))
}
/** A roller chain round two wheels. */
function chain(f:Forge, a:number, b:number, apart:number) {
  const way:[number,number,number][]=[], lean=Math.asin((a-b)/apart), top=Math.PI/2-lean
  const line=Math.hypot(apart,0)*Math.cos(lean)
  const total=2*line+a*(2*Math.PI-2*top)+b*2*top, n=38
  for(let i=0;i<n;i++){
    let d=i*total/n
    if(d<line){const t=d/line;way.push([(1-t)*a*Math.cos(top)+t*(apart+b*Math.cos(top)),(1-t)*a*Math.sin(top)+t*b*Math.sin(top),-lean]);continue}
    d-=line
    if(d<b*2*top){const q=top-d/b;way.push([apart+b*Math.cos(q),b*Math.sin(q),q-Math.PI/2]);continue}
    d-=b*2*top
    if(d<line){const t=d/line;way.push([(1-t)*(apart+b*Math.cos(top))+t*a*Math.cos(top),-(1-t)*b*Math.sin(top)-t*a*Math.sin(top),Math.PI+lean]);continue}
    d-=line
    const q=-top-d/a
    way.push([a*Math.cos(q),a*Math.sin(q),q-Math.PI/2])
  }
  way.forEach(([x,y,turn],i)=>f.at([x,y,-.011+(i%2 ? .0012 : 0)],()=>f.block([0,0,0],[.0092,.0062,.0062],i%2 ? s.steel : s.iron,{bevel:.0008}),[0,0,turn]))
}

/** A paint ball: two halves of soft shell and the seam between them. */
export function ball(f:Forge, r:number, paint:Paint, wear=0, sides?:number, steps?:number) {
  const n=steps ?? (f.near ? 14 : 4), other=paint===s.pink ? s.milk : s.pink
  f.turn(Array.from({length:n+1},(_,i)=>{
    const a=Math.PI*i/n, seam=n>6 && i===n/2+1
    return [-r*Math.cos(a),i===0 || i===n ? 0 : r*Math.sin(a),seam ? other : paint] as const
  }),{sides:sides ?? (f.near ? 26 : 7),wear})
}
export function paintball(k:Kit) {
  k.make('Paintball',k.root,f=>ball(f,.18,s.pink),[0,0,0],true)
}
export function snowball(k:Kit) {
  k.make('Snowball',k.root,f=>f.ball(.18,s.snow,{steps:f.near ? 12 : 4}),[0,0,0],true)
}
