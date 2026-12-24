import * as T from 'three'
import type { Car } from '../types'
import type { Bench } from './bench'
import { box, button, cage, clock, dialKnob, drawing, grab, licence, put, rivets, shift, thermos, toggle, turn } from './dash-parts'
import { raw } from './dash-front'
import { Gauge, type DialDress } from './dials'
import { Lever, Pendulum, type Alive } from './motion'
import type { Prints } from './prints'
import { steeringWheel, type Look, type Room, type Seat } from './road'
import { postLine, visorOf } from './shellwork'
import { bagWheel, puffinWheel, rallyWheel, workWheel } from './wheels'
import { alloy, chrome, cloth, enamel, gloss, hide, lamp, leather, mix, printed, shell, through, type P, type Stuff, type Trim } from './trim'

// What makes each car somebody's own: the switches of a rally car, a clock, a
// drawing propped against the windscreen, a radio with a curly cord. The dash
// under it comes from road.ts, the colours from looks.ts.

export interface Place {
  t:Trim, id:Car['id'], r:Room, look:Look, seat:Seat, prints:Prints
  /** The edge of the pad, and the height of the pad under a point. */
  zf:number
  rest(x:number,z:number):number
  /** Where something has to stand to be seen so far to the right: 1 is the edge of a wide picture. */
  across(share:number,z:number):number
}

export function wheelOf(t:Trim, id:Car['id'], look:Look, R:number) {
  switch (id) {
    case 'legacy01': return rallyWheel(t,R,0xffc42a,0x1d4fa8,cloth(0xffc42a))
    case 'lancer': return rallyWheel(t,R,0xe23a26,0xe23a26,cloth(0xb9bdc4))
    case 'legacy03': return bagWheel(t,look,R,{ paint:0x26282b, rough:.62, skin:'hide', deep:.9 })
    case 'corolla': return bagWheel(t,look,R,shell(0x4e4a43,.62),0x24221f)
    case 'lundi': return puffinWheel(t,R)
    case 'toggi': return workWheel(t,R,0xf0ae1c)
    default: return steeringWheel(t,look,R)
  }
}

/** A card that leans against the foot of the windscreen, facing the driver. */
function propped({r,seat,rest,across}:Place, share:number, w:number, h:number, back=.30) {
  // It stands where the pad still leaves it a hand's width under the glass.
  let z=seat.wheel.z-.36
  const x=()=>across(share,z)
  for (let i=0;i<20 && r.house.screen(-1,Math.max(-1,Math.min(1,x()/r.wide)),.18)[2]>z-.02;i++) z+=.01
  const yaw=Math.atan2(seat.eye.x-x(),seat.eye.z-z)*.75
  return turn(-back,yaw,0,[x(),rest(x(),z)+h/2*Math.cos(back)-.002,z-Math.sin(back)*h/2]).multiply(new T.Matrix4().makeRotationZ(-.03))
}
const standing=(p:Place, share:number, z:number, yaw=0)=>{ const x=p.across(share,z); return turn(0,yaw,0,[x,p.rest(x,z)-.001,z]) }

/** A black plate of switches that somebody has screwed to the dash. */
function switchboard(t:Trim, prints:Prints, m:T.Matrix4, w:number, h:number, stuff:Stuff, keys:number, red:number, push:number) {
  box(t,stuff,m,[0,0,0],[w,h,.007],.003)
  for (const x of [-1,1]) for (const y of [-1,1]) t.turn(shift(m,x*(w/2-.007),y*(h/2-.007),.0034),12,[[0,.0036],[.0012,.0032,alloy()],[.0016,0,alloy()]])
  const step=.0245, first=-w/2+.024
  for (let i=0;i<keys;i++) {
    const x=first+i*step, on=[1,0,1,1,0,1][i]===1
    toggle(t,shift(m,x,.004,.0034),on,i<red ? 0xd21d28 : undefined,1.05)
    t.turn(shift(m,x,h/2-.0105,.0034),12,[[0,.0030],[.0008,.0028,alloy()],[.0018,.0018,lamp(on ? 0x4dff8a : 0x6a2a10,on ? .8 : .2)],[.0020,0,lamp(on ? 0x4dff8a : 0x6a2a10,on ? .8 : .2)]])
  }
  // Pictures under them, for who does not read: a light, a wiper, a fan, a pump.
  t.card(printed(prints.paint(24*keys,20,(g,W,H)=>{
    g.fillStyle='#15171a'; g.fillRect(-3,-3,W+6,H+6); g.strokeStyle=g.fillStyle='#f2efe6'; g.lineWidth=2.2
    for (let i=0;i<keys;i++) { g.save(); g.translate(12+24*i,H/2)
      if (i%4===0) { g.beginPath(); g.arc(-2,0,5,-Math.PI/2,Math.PI/2); g.fill(); for (const y of [-5,0,5]) g.fillRect(5,y-1,6,2) }
      else if (i%4===1) { g.beginPath(); g.arc(0,8,13,-2.4,-.75); g.stroke(); g.beginPath(); g.moveTo(0,8); g.lineTo(5,-4); g.stroke() }
      else if (i%4===2) for (let k=0;k<3;k++) { g.rotate(2.094); g.beginPath(); g.ellipse(0,-5,2.6,4.6,0,0,7); g.fill() }
      else { g.beginPath(); g.moveTo(0,-8); g.quadraticCurveTo(8,3,0,7); g.quadraticCurveTo(-8,3,0,-8); g.fill() }
      g.restore() }
  }),.5,.7),shift(m,first+step*(keys-1)/2,-h/2+.011,.0038),step*keys,.0165)
  button(t,shift(m,w/2-.025,.001,.0034),.0125,push,.25)
}

/** What stands on the dash and what is let into it. Returns nothing: it is all one mesh with the dash. */
export function dressDash(p:Place) {
  const {t,id,r,look,seat,prints,zf,rest,across}=p, b=r.belt
  switch (id) {
    case 'volvo':
      licence(t,prints,propped(p,.315,.084,.053,.34),.084)
      thermos(t,prints,standing(p,1.10,zf-.085,-.5),.150)
      break
    case 'corolla':
      drawing(t,prints,propped(p,.31,.100,.074,.30),.100)
      break
    case 'legacy03': {
      thermos(t,prints,standing(p,1.02,zf-.085,-.5),.150)
      const x=across(.60,zf), at=turn(0,-.10,0,[x,b-.092,zf-.012])
      clock(t,prints,shift(at,.10,-.004,.004),.024,shell(0x202226,.4),'#16100c','#ffcf9a')
      break
    }
    case 'legacy01': {
      const x=across(.83,zf)
      switchboard(t,prints,turn(-.16,-.20,0,[x,b-.102,zf+.013]),.196,.072,alloy(0x1a1c20,.42),6,2,0xd21d28)
      // The trip clock on the pad: how far to the next bend.
      const m=standing(p,1.04,zf-.070,-.34), at=m.clone().multiply(turn(-.14,0,0,[0,.030,0]))
      box(t,shell(0x101113,.45),at,[0,0,-.016],[.116,.052,.040],.005)
      t.card(printed(prints.paint(200,72,(g,W,H)=>{ g.fillStyle='#140604'; g.fillRect(-3,-3,W+6,H+6); g.fillStyle='#ff4a22'; g.font='700 66px "Barlow Condensed","Helvetica Neue",Arial,sans-serif'; g.textBaseline='middle'; g.textAlign='right'; g.fillText('13,5',W-14,H*.55) }),.12,1.7),shift(at,0,.004,.0046),.098,.034)
      for (const s of [-.036,0,.036]) box(t,shell(s ? 0x34373c : 0xd21d28,.4),at,[s,-.0195,.0045],[.022,.006,.005],.0012)
      break
    }
    case 'lancer': {
      const x=across(.83,zf)
      switchboard(t,prints,turn(-.14,-.20,0,[x,b-.104,zf+.012]),.150,.066,{ paint:0x32353a, rough:.20, skin:'woven', deep:.8 },4,1,0xff5a1c)
      clock(t,prints,turn(-.30,-.42,0,[across(.99,zf-.085),rest(across(.99,zf-.085),zf-.085)+.036,zf-.085]),.030,alloy(0xc6ccd3,.24),'#f2efe6','#141414')
      box(t,shell(0x141519,.5),standing(p,.99,zf-.090),[0,.004,0],[.040,.014,.034],.004)
      break
    }
    case 'rover': {
      thermos(t,prints,standing(p,1.02,zf-.080,-.5),.150)
      // Two flaps at the foot of the windscreen let the weather in.
      for (const s of [-1,1]) { const at=turn(-1.25,0,0,[s*.33*r.wide/.75,rest(s*.33,zf-.20)+.006,zf-.20]); box(t,look.top,at,[0,0,0],[.26,.040,.006],.002); for (const e of [-.09,.09]) t.turn(shift(at,e,0,.003),16,[[0,.0060],[.008,.0055,alloy(0xa8adb2,.4)],[.010,0,alloy(0xa8adb2,.4)]]) }
      const gx=across(1.08,zf)
      grab(t,[gx,b-.030,zf+.004],[gx+.20,b-.030,zf+.004],[0,0,.040],shell(0x111214,.6))
      break
    }
    case 'toggi': {
      // The radio everybody on the mountain listens to.
      const m=standing(p,1.02,zf-.085,-.42), at=m.clone().multiply(turn(-.10,0,0,[0,.030,0]))
      box(t,shell(0x17191c,.42),at,[0,0,-.030],[.150,.050,.110],.005)
      box(t,alloy(0x9aa1a9,.3),at,[0,0,.0252],[.144,.0445,.002],.001)
      box(t,shell(0x0b0c0e,.5),at,[-.014,0,.0262],[.108,.0400,.002],.001)
      t.card(printed(prints.paint(104,72,(g,W,H)=>{ g.fillStyle='#1a0c02'; g.fillRect(-3,-3,W+6,H+6); g.fillStyle='#ffa22a'; g.font='800 70px "Barlow Condensed","Helvetica Neue",Arial,sans-serif'; g.textBaseline='middle'; g.textAlign='center'; g.fillText('19',W/2,H*.55) }),.15,1.6),shift(at,-.004,.004,.0275),.036,.025)
      for (let i=0;i<6;i++) box(t,shell(0x030303,.8),at,[-.050,-.012+i*.0048,.0273],[.028,.0018,.001],.0003)
      dialKnob(t,shift(at,.056,-.002,.026),.0135,shell(0x202226,.4),.5)
      break
    }
    case 'lundi': {
      // An egg nobody has hatched yet, in a nest of moss.
      const m=standing(p,1.08,zf-.080), o=put(m,0,0,0), moss:Stuff={ paint:0x6f7f3a, rough:.98, skin:'velour', deep:1 }, egg:Stuff={ paint:0xf0e8d8, rough:.55, skin:'plain', deep:.6 }
      t.sheet((u,q)=>(Math.floor(u*17)+Math.floor(q*5))%3 ? moss : { ...moss, paint:0x8a7a4a },40,12,(u,q)=>{ const a=u*2*Math.PI, e=q*2*Math.PI, k=1+.06*Math.sin(a*9+e*2); return [o[0]+(.034+.0135*k*Math.cos(e))*Math.cos(a),o[1]+.009+.0105*k*Math.sin(e),o[2]+(.034+.0135*k*Math.cos(e))*Math.sin(a)] })
      t.sheet((u,q)=>Math.sin(u*31+q*17)*Math.sin(u*13-q*29)>.72 ? { ...egg, paint:0xb79a78 } : egg,48,34,(u,q)=>{ const a=u*2*Math.PI, e=q*Math.PI, s=Math.sin(e), h=Math.cos(e); return [o[0]+.0225*s*Math.cos(a),o[1]+.031+.031*h*(h>0 ? 1.10 : .92),o[2]+.0225*s*Math.sin(a)] })
      break
    }
  }
}

/** What is fastened to the shell of the cabin: a cage, handles, gauges on the pillar. */
export function dressCabin(t:Trim, {id,r,look,seat,prints}:Place) {
  const b=r.belt, h=r.house, w=r.wide
  switch (id) {
    case 'legacy01': {
      // A cage of tube follows the pillars, runs under the roof and crosses the doors.
      const tube=enamel(0x7f8a96,.30), roof=(x:number,u:number,drop:number):P=>{ const [X,y,z]=h.roof(x,u); return [X,y-drop,z] }
      for (const s of [-1,1]) {
        const post=postLine(r,seat,s), hoop=(r.post-h.roof(0,0)[2])/(h.roof(0,1)[2]-h.roof(0,0)[2])
        cage(t,[post(-.10,.040),post(.25,.040),post(.60,.040),post(.90,.044),roof(s*.84,.07,.060),roof(s*.86,.22,.056),roof(s*.86,Math.min(.95,hoop+.12),.056)],tube,.0170,[.44,.60])
        const sill=(z:number,y:number):P=>[s*(w-.055),b+y,z]
        cage(t,[sill(r.cowl+.16,-.30),sill(r.cowl+.45,-.19),sill(r.post+.05,-.07)],tube,.0165)
        cage(t,[sill(r.cowl+.16,-.12),sill(r.cowl+.45,-.23),sill(r.post+.05,-.36)],tube,.0165)
        // Gussets where the tubes meet.
        const g=post(.97,.052); t.block(tube,[g[0]-s*.018,g[1]-.012,g[2]+.022],[.032,.032,.004],.0015,turn(0,s*.8,s*.78))
      }
      cage(t,[roof(-.80,.055,.056),roof(-.40,.045,.052),roof(0,.042,.050),roof(.40,.045,.052),roof(.80,.055,.056)],tube,.0165)
      break
    }
    case 'rover': {
      for (const s of [-1,1]) {
        // The window slides: two rails, the edge of the second pane and its finger pull.
        const at=(u:number,q:number,out:number)=>{ const [x,y]=h.window(u,q); return h.side(s,x,y,out) }
        t.tube(alloy(0xa8adb2,.4),k=>at(.56,mix(.01,.99,k),-.012),()=>[.0050,.0090],10,8,[s,0,0],false)
        t.tube(alloy(0xa8adb2,.4),k=>at(mix(.02,.98,k),.035,-.016),()=>[.0050,.0065],30,8,[s,0,0],false)
        t.block(shell(0x111214,.5),at(.52,.30,-.018),[.012,.030,.022],.004)
        const post=postLine(r,seat,s)
        rivets(t,k=>post(mix(.06,.94,k),.0262),[-s*.35,0,1],7,.0040)
      }
      const {frame,wide,deep}=visorOf(r,true,-1), under=frame.clone().multiply(new T.Matrix4().makeRotationX(Math.PI/2))
      licence(t,prints,shift(under,wide*.10,-deep*.06,.0098).multiply(new T.Matrix4().makeRotationZ(-.05)),.098)
      box(t,leather(0x5a3318,.7),under,[wide*.10-.043,0,.0112],[.009,deep*1.02,.0016],.0006)
      break
    }
    case 'toggi': {
      const post=postLine(r,seat,-1), yellow=enamel(0xf0ae1c,.3)
      for (const s of [-1,1]) { const p=postLine(r,seat,s); rivets(t,k=>p(mix(.05,.95,k),.0262),[-s*.35,0,1],8,.0042,yellow) }
      grab(t,post(.28,.018),post(.70,.018),[.026,0,.050],yellow,.0085)
      break
    }
    case 'volvo': {
      // A pencil and a receipt behind the band of the visor.
      const {frame,wide}=visorOf(r,false,-1), under=frame.clone().multiply(new T.Matrix4().makeRotationX(Math.PI/2))
      box(t,{paint:0xf2efe6,rough:.8},under,[wide*.12,-.010,.0100],[.062,.090,.0008],.0003)
      break
    }
  }
}

/** What moves by itself, each a mesh of its own. */
export function lively(bench:Bench, {id,r,seat,look,across,zf,rest}:Place, dress:DialDress):Alive[] {
  const out:Alive[]=[], b=r.belt
  if (id==='legacy01') {
    // The tall lever of the hydraulic brake: it comes back whenever the tail goes out.
    const group=new T.Group(), z=seat.wheel.z-.075, x=across(.80,z)
    group.position.set(x,b-.46,z-.02)
    bench.root.add(group)
    bench.add('Handbrake',t=>{
      const red=enamel(0xd21d28,.22)
      t.tube(alloy(0xb9c0c8,.26),k=>[0,.35*k,.03*k*k],k=>[mix(.0105,.0085,k),mix(.0105,.0085,k)],14,14,[1,0,0],false)
      t.tube(u=>u>.16 && u<.24 ? alloy(0xd5dbe2,.2) : { paint:0x17181b, rough:.95, skin:'velour', deep:.7 },k=>[0,.33+.115*k,.027+.018*k],k=>{ const q=.0142+.0022*Math.sin(k*Math.PI*3); return [q,q] },20,18,[1,0,0])
      t.turn(turn(-Math.PI/2+.15,0,0,[0,.445,.0455]),24,[[0,.0120],[.0040,.0118,red],[.0065,.0090,red],[.0072,0,red]])
      t.block(shell(0x1a1c20,.45),[0,.01,-.02],[.046,.05,.10],.008)
    },group,'moving')
    out.push(new Lever(group,f=>Math.min(1,f.slide*1.7)+(f.brake ? .10 : 0),(g,at)=>{ g.rotation.x=.42*at },5.5,.55))
  }
  if (id==='lancer') {
    // Two round eyes on the pillar: how hard the engine blows, and how far the slide has charged.
    const post=postLine(r,seat,-1)
    for (const [i,k] of [.40,.66].entries()) {
      const mount=new T.Group(), p=post(k,.066)
      mount.position.set(...p)
      mount.lookAt(seat.eye.x,seat.eye.y-.02,seat.eye.z)
      bench.root.add(mount)
      let blow=0
      out.push(new Gauge(bench,mount,dress,{ top:4, step:1, parts:2, hot:i ? undefined : 3.4, picture:i ? 'skid' : 'fan' },.0265,(q,dt)=>{
        if (i) return q.drift
        blow+=((q.brake ? .08 : Math.min(1,.20+q.rpm/8200)+(q.boost ? .10 : 0))-blow)*(1-Math.exp(-dt*(q.brake ? 9 : 3.2)))
        return blow
      }))
    }
  }
  if (id==='toggi') {
    // The microphone hangs on its curly cord and never hangs still.
    const group=new T.Group(), x=across(.975,zf+.004), at=new T.Vector3(x,rest(x,zf-.03)-.020,zf+.016)
    group.position.copy(at)
    bench.root.add(group)
    bench.add('Microphone',t=>{
      const black=shell(0x141518,.5)
      t.tube(black,k=>[.0052*Math.sin(k*70),-.060*k,.0052*Math.cos(k*70)],.0016,150,6,[0,1,0])
      t.block(black,[0,-.082,.004],[.040,.052,.024],.008)
      for (let i=0;i<5;i++) t.block(shell(0x040405,.8),[0,-.070-i*.0050,.0162],[.026,.0020,.0012],.0004)
      t.block(shell(0xd21d28,.4),[-.0212,-.080,.004],[.005,.026,.012],.0018)
    },group,'moving')
    out.push(new Pendulum(group,.16,.5,2.2))
  }
  return out
}

/** How each of the five tractors is finished: the same iron, five owners. */
export interface TractorDress { coat:Stuff, plate:Stuff, metal:Stuff, rim:Stuff, mark:Stuff, spoke:Stuff, knobs:readonly [number,number,number] }
export function tractorDress(id:string, paint:number):TractorDress {
  const steel=alloy(0xd5dbe2,.2), hard=shell(0x0b0b0d,.30), cream=shell(0xf0e6cd,.35), suede:Stuff={ paint:0x17181b, rough:.96, skin:'velour', deep:.7 }
  const plain:TractorDress={ coat:enamel(paint), plate:shell(0x101114,.42), metal:steel, rim:hard, mark:cream, spoke:alloy(0xc9d0d8,.26), knobs:[0x101114,0xd7282c,0xd7282c] }
  switch (id) {
    case 'massey-rally': return { ...plain, coat:{ paint:0x1c1d20, rough:.62, skin:'enamel', deep:1 }, plate:alloy(0x9aa1a9,.34), rim:suede, mark:cloth(0xffc42a), spoke:alloy(0x2a2d32,.36), knobs:[0xffc42a,0xf4f2ea,0xffc42a] }
    case 'massey-rod': return { ...plain, metal:chrome(), plate:gloss(0x0b0c0f,.10), rim:gloss(0xf2ead6,.16), mark:gloss(0xd21d28,.12), spoke:chrome(), knobs:[0xf4f2ea,0x101114,0xf4f2ea] }
    case 'massey-super': return { ...plain, plate:raw, rim:suede, mark:cloth(0xe8edf2), spoke:alloy(0xb3121f,.26), knobs:[0xb9c0c8,0x1d4fa8,0xb9c0c8] }
    case 'massey-max': return { ...plain, coat:gloss(0x0f1013,.12), plate:gloss(0x08090b,.10), metal:chrome(0xf0c14a,.12), rim:hide(0x121316,.44), mark:enamel(0xf0c14a), spoke:chrome(0xf0c14a,.14), knobs:[0xf0c14a,0xe91815,0xf0c14a] }
    default: return plain
  }
}

/** The one thing each of them carries on the brow over the dials, between the sheep and the bottle. at is its foot. */
export function onTheBrow(t:Trim, id:string, prints:Prints, at:P) {
  const m=turn(0,0,0,at), up=turn(-Math.PI/2,0,0,at)
  switch (id) {
    case 'massey-rally': {
      // Two clocks side by side: the time of day, and the time that counts.
      box(t,shell(0x141519,.5),m,[0,.006,0],[.090,.012,.026],.004)
      for (const s of [-1,1]) clock(t,prints,turn(-.22,0,0,[at[0]+s*.0235,at[1]+.030,at[2]+.002]),.0185,s<0 ? alloy(0xc6ccd3,.24) : enamel(0xffc42a),s<0 ? '#0f0f10' : '#f2efe6',s<0 ? '#fff3dc' : '#141414')
      break
    }
    case 'massey-rod': {
      // A plug out of the first engine, chromed, on a foot of walnut.
      const c=chrome(), white=gloss(0xf4f2ea,.1)
      t.turn(up,30,[[0,.0190],[.003,.0190,leather(0x4a2814,.35)],[.010,.0160,leather(0x4a2814,.35)],[.012,0,leather(0x4a2814,.35)]])
      t.turn(up,6,[[.030,.0128],[.041,.0128,c],[.043,.0105,c]])
      t.turn(up,30,[[.012,.0060],[.030,.0062,c],[.030,.0105,c],[.043,.0100,c],[.046,.0074,white],[.066,.0060,white],[.068,.0034,c],[.074,.0040,c],[.077,.0028,c],[.078,0,c]])
      for (let i=0;i<5;i++) t.turn(up,24,[[.0135+i*.0032,.0064],[.0143+i*.0032,.0070,c],[.0151+i*.0032,.0064,c]])
      break
    }
    case 'massey-super': {
      // A red cover over the button that must not be pressed.
      const face=turn(-.55,0,0,[at[0],at[1]+.016,at[2]])
      box(t,alloy(0x9aa1a9,.34),face,[0,0,-.010],[.060,.044,.026],.004)
      button(t,shift(face,0,-.002,.0032),.0130,0xe91815,.35)
      for (const s of [-1,1]) box(t,enamel(0xffc42a),face,[s*.0235,-.002,.010],[.003,.036,.016],.0012)
      break
    }
    case 'massey-max': {
      // The cup itself.
      const g=chrome(0xf0c14a,.12)
      t.turn(up,36,[[0,.0170],[.008,.0165,gloss(0x0b0c0f)],[.010,.0135,gloss(0x0b0c0f)],[.012,.0100,g],[.016,.0036,g],[.026,.0034,g],[.030,.0080,g],[.040,.0165,g],[.058,.0195,g],[.060,.0205,g],[.0605,.0190,g],[.044,.0150,g],[.036,0,g]])
      for (const s of [-1,1]) t.tube(g,through([[at[0]+s*.0170,at[1]+.040,at[2]],[at[0]+s*.0300,at[1]+.043,at[2]],[at[0]+s*.0310,at[1]+.055,at[2]],[at[0]+s*.0200,at[1]+.0565,at[2]]]),.0017,16,8,[0,0,1])
      break
    }
    default: {
      // Cottongrass from the bog, in a tin that once held coffee.
      const tin=printed(prints.paint(160,72,(g,w,h)=>{ g.fillStyle='#1d5f8a'; g.fillRect(-3,-3,w+6,h+6); g.fillStyle='#f2ead6'; g.fillRect(-3,h*.30,w+6,h*.42); g.fillStyle='#b3202a'; for (let i=0;i<4;i++) { g.beginPath(); g.moveTo(i*40+20,h*.36); g.lineTo(i*40+32,h*.66); g.lineTo(i*40+8,h*.66); g.fill() } }),.4)
      t.sheet(tin,30,2,(u,v)=>{ const a=u*2*Math.PI; return [at[0]+.0155*Math.sin(a),at[1]+.034*v,at[2]+.0155*Math.cos(a)] })
      t.turn(up,30,[[.034,.0158],[.0352,.0162,alloy()],[.0358,.0150,alloy()],[.030,.0148,alloy(0x6a6f75,.5)],[.030,0,shell(0x1c140c,.95)]])
      for (const [x,z,h,lean] of [[-.004,.002,.074,-.016],[.005,-.003,.086,.010],[.000,.005,.062,.020],[-.002,-.005,.080,-.004]] as const) {
        const stem=through([[at[0]+x,at[1]+.030,at[2]+z],[at[0]+x+lean*.4,at[1]+h*.7,at[2]+z],[at[0]+x+lean,at[1]+h,at[2]+z+.003]]), e=stem(1)
        t.tube({paint:0x55702f,rough:.7},stem,.0009,8,6,[0,0,1])
        t.sheet({ paint:0xf8f5ec, rough:.98, skin:'velour', deep:1 },14,10,(u,v)=>{ const a=u*2*Math.PI, q=v*Math.PI, k=1+.12*Math.sin(a*5+q*3), r=.0062*Math.sin(q)*k; return [e[0]+r*Math.cos(a),e[1]-.002+.0088*Math.cos(q)*(q>Math.PI/2 ? .7 : 1),e[2]+r*Math.sin(a)] })
      }
    }
  }
}
