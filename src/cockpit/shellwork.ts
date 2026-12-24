import * as T from 'three'
import { lap } from './house'
import type { Look, Room, Seat } from './road'
import { alloy, cloth, ease, knit, lamp, mix, outdoors, shell, through, Trim, type P, type Stuff } from './trim'

// The body of a cabin from inside: covers over the pillars, the lining of the
// roof with its visors, and the mirrors. Every cover ends in a rubber seal at
// the glass and overlaps the next one with a dark joint, as pressed parts do.

const turn=(x:number,y:number,z:number,at:P=[0,0,0]) => new T.Matrix4().makeRotationFromEuler(new T.Euler(x,y,z,'YXZ')).setPosition(...at)
const down:P=[0,-1,0], up:P=[0,1,0], back:P=[0,0,1]
const rubber=shell(0x0a0b0c,.62)
const v=(p:P)=>new T.Vector3(p[0],p[1],p[2])

/** A pressed cover between two edges, standing proud of both by deep metres towards the inside. */
function cover(t:Trim, stuff:Stuff, a:(k:number)=>P, b:(k:number)=>P, inside:T.Vector3, deep:number, steps:number, {from=0,to=1,lip=.09,crown=.006,tuck=0,shade}:{from?:number,to?:number,lip?:number,crown?:number,tuck?:number,shade?:(u:number,v:number)=>number}={}) {
  const shape=(q:number)=>{
    // Out of the joint, round the edge, over a soft crown and down again.
    const e=Math.min(q,1-q)/lip
    return e>=1 ? deep+crown*Math.sin(Math.PI*q) : deep*Math.sqrt(1-(1-Math.max(0,e))**2)
  }
  const cuts=[0,.012,.03,.055,.08,.11,.2,.35,.5,.65,.8,.89,.92,.945,.97,.988,1]
  const at=(q:number,k:number):P=>{
    const p=v(a(k)), r=v(b(k)), up2=v(a(Math.min(k+.02,1.02))).sub(v(a(Math.max(k-.02,-.02)))), side=r.clone().sub(p), n=side.clone().cross(up2).normalize(), middle=p.clone().lerp(r,q)
    if (n.dot(inside.clone().sub(middle))<0) n.negate()
    // An end that meets another cover dives in behind it.
    const out=tuck ? ease(0,1,Math.min(k-from,tuck>0 ? to-k : 1)/Math.abs(tuck)) : 1
    return middle.addScaledVector(n,shape(q)*out-.004-.016*(1-out)).toArray() as unknown as P
  }
  const mid=v(at(.5,.5)), way=inside.clone().sub(mid).normalize()
  t.sheet(stuff,cuts.length-1,steps,(u,w)=>at(cuts[Math.round(u*(cuts.length-1))],mix(from,to,w)),{to:[way.x,way.y,way.z],shade,cover:'down'})
}

/** The middle of the pillar at the windscreen: k from its foot to its head, so many metres in front of it. */
export function postLine(r:Room, seat:Seat, s:number) {
  const h=r.house, heart=new T.Vector3(0,r.belt+.16,seat.eye.z-.05)
  return (k:number, out:number):P=>{
    const c=Math.min(1,Math.max(0,k)), [x,y]=h.pane(-1,s>0 ? 1 : 0,c), [u,w]=h.window(0,c), a=v(h.screen(-1,x,y+(k-c)*.9,-.012)), b=v(h.side(s,u,w+(k-c)*.9,-.012)), mid=a.lerp(b,.5)
    return mid.addScaledVector(heart.clone().sub(mid).setY(0).normalize(),out).toArray() as unknown as P
  }
}

/** Where a visor lies folded up, seen from below: X along it, Y up, Z towards the driver. */
export function visorOf(r:Room, hard:boolean, s:number) {
  const h=r.house, long=Math.abs(h.roof(0,1)[2]-h.roof(0,0)[2]), brow=.034/long, deep=hard ? .112 : .150, low=(x:number,u:number)=>{ const [,y,z]=h.roof(x,u); return [y-.026,z] as const }
  const [y0,z0]=low(s*.45,brow), [y1]=low(s*.45,brow+.17/long), wide=r.rail*.74
  return { wide, deep, frame:turn(-Math.atan2(y1-y0,.17)-.02,0,0,[s*r.rail*.475,(y0+y1)/2-(hard ? .006 : .012),z0+deep*.5+.004]) }
}

/** Pillars, header, rails and roof lining, with what hangs from them. */
export function shellwork(t:Trim, r:Room, look:Look, seat:Seat) {
  const {belt:b,cowl,post,deck,wide:w,house:h}=r, hard=look.era==='utility'
  const lining=look.bare ? look.bare : hard ? shell(look.cloth,.5) : knit(look.cloth), pillar=look.post ? look.post : hard ? shell(look.cloth,.45) : look.era==='modern' || look.era==='concept' ? knit(look.cloth) : shell(look.cloth,.62)
  const heart=new T.Vector3(0,b+.16,seat.eye.z-.05)
  // Where the glass ends, a finger inside it.
  const pane=(s:number,k:number):P=>{ const c=Math.min(1,Math.max(0,k)), [x,y]=h.pane(-1,s>0 ? 1 : 0,c); return h.screen(-1,x,y+(k-c)*.9,-.012) }
  const window=(s:number,k:number):P=>{ const c=Math.min(1,Math.max(0,k)), [u,y]=h.window(0,c); return h.side(s,u,y+(k-c)*.9,-.012) }
  const above=(k:number):P=>{ const [x,y]=h.pane(-1,Math.min(1,Math.max(0,k)),1); return h.screen(-1,x+(k<0 ? k : k>1 ? k-1 : 0),y,-.012) }
  const beside=(s:number,k:number):P=>{ const [u,y]=h.window(Math.max(0,k),1); return h.side(s,u+Math.min(0,k),y,-.012) }
  const far=Math.abs(h.roof(0,1)[2]-h.roof(0,0)[2])
  const roof=(x:number,u:number,drop=.026):P=>{ const [X,y,z]=h.roof(x,u); return [X,y-drop,z] }
  for (const s of [-1,1]) {
    // The pillar at the windscreen, its foot behind the dash.
    cover(t,pillar,k=>window(s,k),k=>pane(s,k),heart,.020,34,{from:-.12,to:1.12,shade:(_,k)=>mix(.55,1,ease(0,.2,k))})
    // The rail over the side windows runs back from it.
    cover(t,lining,k=>beside(s,k),k=>roof(s*.885,mix(.0,1,k),.024),heart,.012,40,{from:-.055/far,to:1,lip:.16,crown:.004,tuck:-.090/far})
    // Behind the joint of the three lies the corner of the roof itself: a fan over the edge of both panes.
    {
      const at=(x:number,y:number)=>{ const [px,py]=h.pane(-1,s>0 ? 1-x : x,y); return v(h.screen(-1,px,py,.010)) }, by=(x:number,y:number)=>v(h.side(s,...h.window(x,y),.010)), hub=v(h.roof(s*.70,.09))
      const edge=[at(.24,1),at(.12,1),at(.04,1),at(0,.985),at(0,.93),by(0,.93),by(0,1),by(.05,1),by(.12,1)]
      t.sheet(pillar,edge.length-1,3,(u,q)=>edge[Math.round(u*(edge.length-1))].clone().lerp(hub,q).toArray() as unknown as P,{to:[-s*.6,-1,.8],shade:()=>.8})
    }
    // Behind the driver only the shape matters: it keeps the light out.
    for (const p of h.posts) t.sheet(pillar,8,8,(u,q)=>{ const d=2*u-1; return h.side(s,p.at(d*(p.wide/2+.012),q),q,.008-.050*(1-Math.abs(d)**6)) },{to:[-s,0,0]})
    // Seals: a soft lip that holds the glass, and its shadow line.
    const seal=(k:number,out:number)=>{ const [u,y]=h.window(...lap(Math.min(k,.99999))); return h.side(s,u,y,out) }
    t.tube(rubber,k=>seal(k,-.010),()=>[.0058,.0052],110,8,[s,0,0],false)
    t.sheet(rubber,96,3,(k,q)=>{ const [a,c]=lap(k), [u,y]=h.window(a,c); return h.side(s,mix(u,a,q*.12),mix(y,c,q*.12),mix(.006,-.012,q)) },{to:[-s,0,0]})
    // The foot of the window: the lip the glass slides down behind.
    const sill=(k:number):P=>{ const [u,y]=h.window(k,0); return h.side(s,u,y,-.010) }
    t.sheet(rubber,40,4,(k,q)=>{ const p=sill(k), a=q*Math.PI/2; return [p[0]-s*(.004+.012*Math.sin(a)),p[1]+.004*Math.cos(a)-.012*(1-Math.cos(a)),p[2]] },{to:[-s,.8,0]})
    // The quarter behind the last side window.
    t.sheet(lining,8,10,(u,q)=>{ const [end]=h.window(1,q); return h.side(s,mix(end,1,u),q,-.02) },{to:[-s,0,0]})
    if (s>0) {
      // A handle to hold on to, on two feet.
      const g=(k:number,drop:number,inwards:number):P=>{ const p=h.roof(s*.90,k); return [p[0]-s*inwards,p[1]-drop,p[2]] }
      t.tube(pillar,through([g(.17,.040,.004),g(.18,.062,.022),g(.21,.068,.027),g(.27,.068,.027),g(.30,.062,.022),g(.31,.040,.004)]),(k)=>[.0085,.0065+.001*Math.sin(k*Math.PI)],26,12)
      for (const k of [.17,.31]) t.block(pillar,g(k,.040,.006),[.022,.018,.034],.006)
    }
    // Belt: a guide on the post and the webbing that runs down from it.
    const first=h.posts[0]
    if (first) {
      const slider=h.side(s,first.at(0,.55),.55,-.050), pz=slider[2]
      t.block(shell(0x141517,.5),slider,[.014,.09,.035],.006)
      t.sheet(cloth(0x15161a),3,10,(u,q)=>[mix(slider[0]-s*.010,s*(w-.075),q)-s*.006*Math.sin(q*Math.PI),mix(slider[1]+.02,b-.50,q),pz+mix(-.023,.023,u)+.05*q],{to:[-s,0,0]})
    }
  }
  // The windscreen's own seal, and the header that hangs over it.
  for (const e of [-1,1]) {
    t.tube(rubber,k=>{ const [x,y]=h.pane(e,...lap(Math.min(k,.99999))); return h.screen(e,x,y,-.010) },()=>[.0058,.0052],110,8,[0,0,1],false)
    t.sheet(rubber,96,3,(k,q)=>{ const [a,c]=lap(k), [x,y]=h.pane(e,a,c); return h.screen(e,mix(x,2*a-1,q*.12),mix(y,c,q*.12),mix(.006,-.012,q)) },{to:[0,0,-e]})
  }
  const long=far, brow=.034/long
  cover(t,pillar,k=>above(mix(-.012,1.012,k)),k=>roof(mix(-.93,.93,k),brow,.024),heart,.011,56,{lip:.20,crown:.003,tuck:.055})
  t.sheet(lining,8,8,(u,q)=>{ const [x,y]=h.pane(1,u,q); return h.screen(1,mix(2*u-1,x,.4),mix(1,y,.3),-.03) },{to:[0,0,-1]})
  // The lining itself is stretched over a shallow tray.
  t.sheet(lining,44,34,(u,k)=>{
    const x=mix(-.895,.895,u), q=mix(brow*.8,1,k), e=Math.min(Math.min(u,1-u)*14,k*22,1)
    return roof(x,q,.036-.018*ease(0,1,e))
  },{to:down,shade:(u,k)=>mix(.62,1,ease(0,.10,Math.min(u,1-u)))*mix(.7,1,ease(0,.06,k))})
  if (look.halves) {
    t.tube(pillar,k=>h.screen(-1,0,mix(.02,.99,k),-.012),()=>[.013,.020],14,14,[1,0,0],false)
    for (let i=1;i<6;i++) { const [x,y,z]=h.screen(-1,0,i/6,-.034); t.turn(turn(-.3,0,0,[x,y,z]),12,[[0,.0045],[.002,.0040,alloy()],[.0028,0,alloy()]]) }
  }
  // Visors on their rods, each with a clip and a seam round its edge.
  for (const s of [-1,1]) {
    const {frame,wide,deep}=visorOf(r,hard,s), put=(p:P):P=>{ const q=v(p).applyMatrix4(frame); return [q.x,q.y,q.z] }
    const skin=hard || look.bare ? shell(0x1a1b1d,.55) : knit(look.cloth)
    t.sheet(skin,72,14,(u,q)=>{
      const a=u*2*Math.PI, round=(x:number)=>Math.sign(x)*Math.abs(x)**.30, c=round(Math.cos(a)), e=round(Math.sin(a)), k=1, m=Math.sin(q*Math.PI/2)
      return put([c*k*(wide/2)*Math.pow(m,.35),-.0075*Math.cos(q*Math.PI/2)*1.0-.0008*Math.sin(m*9),e*k*(deep/2)*Math.pow(m,.35)])
    },{to:down})
    t.tube(shell(0x24262a,.5),k=>put([mix(-wide*.52,wide*.52,k),.004,-deep*.5+.007]),.0044,4,10,[0,1,0])
    t.block(shell(0x24262a,.5),put([-s*wide*.50,.004,-deep*.5+.007]),[.022,.016,.020],.005)
    if (s>0) t.block(cloth(0xe9e6dc),put([-.02,-.0085,.01]),[.055,.0012,.028],.0005,frame.clone().setPosition(0,0,0))
  }
  // Reading lamps by the mirror.
  if (!hard) {
    const [,y,z]=roof(0,.20)
    t.block(lining,[0,y-.006,z],[.118,.022,.105],.009)
    t.block(shell(0x2a2b2e,.5),[0,y-.0165,z+.004],[.096,.004,.078],.002)
    for (const s of [-1,1]) {
      t.block(lamp(0xffe9c4,.16),[s*.025,y-.0185,z+.010],[.034,.002,.040],.0009)
      t.block(shell(0x15161a,.4),[s*.025,y-.0185,z-.022],[.020,.003,.010],.0012)
    }
  }
  // The tub below the windows shuts out the road, and a cover hides the boot.
  const tub=shell(0x0b0c0d,.8), floor=b-.66
  t.shade=.25
  t.sheet(tub,4,4,(u,q)=>[mix(-w-.02,w+.02,u),floor,mix(cowl-.1,deck,q)],{to:up})
  t.sheet(tub,4,4,(u,q)=>[mix(-w-.02,w+.02,u),mix(floor,b-.02,q),cowl-.02],{to:back})
  for (const s of [-1,1]) t.sheet(tub,4,4,(u,q)=>[s*(w+.012),mix(floor,b-.004,q),mix(post+.1,deck,u)],{to:[-s,0,0]})
  t.sheet(tub,4,4,(u,q)=>[mix(-w,w,u),mix(floor,b-.004,q),deck-.04],{to:[0,0,-1]})
  t.shade=1
  t.sheet(look.lower,12,6,(u,q)=>[mix(-w,w,u),b-.030+.012*q,mix(Math.min(post+.88,deck-.12),deck-.01,q)],{to:up})
}

/** The inside mirror hangs from the windscreen. Its glass is a surface of its own. */
export function mirrorArm(t:Trim, r:Room, seat:Seat):{at:T.Vector3} {
  const [,y,z]=r.house.screen(-1,-.07,.84,-.006), at=new T.Vector3(0,y-.050,z+.078), black=shell(0x0c0d0f,.38)
  // Never so far to the side that it leaves the picture.
  at.x=Math.min(-.052,seat.eye.x+.68*(seat.eye.z-at.z))
  // A foot on the glass, a ball, a stalk and another ball in the housing.
  t.turn(turn(-.45,0,0,[at.x,y,z]),28,[[-.004,.020],[.004,.019,black],[.011,.012,black],[.014,0,black]])
  t.tube(black,through([[at.x,y-.004,z+.010],[at.x,y-.014,z+.030],[at.x,at.y+.016,at.z-.020]]),(k)=>[.0062+.0022*Math.abs(2*k-1)**3,.0062+.0022*Math.abs(2*k-1)**3],14,12,[1,0,0],false)
  const place=turn(.06,-.28,0,[at.x,at.y,at.z]), put=(x:number,yy:number,zz:number):P=>{ const q=new T.Vector3(x,yy,zz).applyMatrix4(place); return [q.x,q.y,q.z] }
  const round=(a:number,ww:number,hh:number,p:number):[number,number]=>{ const c=Math.cos(a), s=Math.sin(a), k=1/Math.pow(Math.pow(Math.abs(c),p)+Math.pow(Math.abs(s),p),1/p); return [c*k*ww,s*k*hh] }
  t.sheet(black,64,12,(u,q)=>{ const e=q*Math.PI/2, m=Math.pow(Math.cos(e)+1e-6,.45), [x,yy]=round(u*2*Math.PI,.1235,.0335,6); return put(x*m,yy*m,-.026*Math.sin(e)) })
  t.sheet(black,64,4,(u,q)=>{ const a=q*Math.PI/2, [x,yy]=round(u*2*Math.PI,.1235-.0065*Math.sin(a),.0335-.0065*Math.sin(a),6.5); return put(x,yy,.0052*Math.sin(a*2)) },{to:[0,0,1]})
  // The tab that dips it.
  t.block(black,put(.004,-.038,-.006),[.020,.012,.008],.003,turn(.06,-.28,0))
  return {at}
}

/**
 * A door mirror as the driver sees it: a shell in the car's paint, a dark foot
 * and a frame. Returns the place of its glass, which faces the driver.
 */
export function doorMirror(t:Trim, r:Room, s:number, paint:number):T.Matrix4 {
  const [mx,my,mz]=r.house.side(s,.108,.13,.012), frame=turn(-.05,-s*.27,0,[mx+s*.168,my+.052,mz+.024])
  const put=(p:P):P=>{ const q=new T.Vector3(...p).applyMatrix4(frame); return [q.x,q.y,q.z] }
  const coat=outdoors(paint,.2), dark=outdoors(0x1b1d20,.5), rounded=(a:number,ww:number,hh:number,taper=.10):[number,number]=>{
    const c=Math.cos(a), q=Math.sin(a), k=1/Math.pow(Math.pow(Math.abs(c),3.2)+Math.pow(Math.abs(q),3.2),1/3.2)
    // The outer end is a little slimmer than the one beside the door.
    return [c*k*ww,q*k*hh*(1-taper*s*c)]
  }
  t.sheet((u)=>Math.sin(u*2*Math.PI)<-.42 ? dark : coat,56,18,(u,q)=>{
    const e=q*Math.PI/2, [x,y]=rounded(u*2*Math.PI,.110,.068), k=Math.pow(Math.cos(e)+1e-6,.72)
    return put([x*k,y*k,.020-.092*Math.sin(e)])
  })
  const face=new T.Vector3(0,0,1).transformDirection(frame)
  // The rim runs in under the edge of the glass, which is the same at both ends.
  t.sheet(dark,56,4,(u,q)=>{ const a=q*Math.PI/2, [x,y]=rounded(u*2*Math.PI,mix(.110,.097,Math.sin(a)),mix(.068,.0565,Math.sin(a)),.10*(1-q)); return put([x,y,.020+.004*Math.sin(a*2)-.008*q*q]) },{to:[face.x,face.y,face.z]})
  t.tube(dark,through([[mx-s*.01,my-.012,mz-.01],[mx+s*.05,my+.004,mz+.002],[mx+s*.10,my+.018,mz+.006]]),(k)=>[mix(.030,.020,k),mix(.020,.016,k)],12,18)
  // A lamp in the shell blinks amber.
  t.block({...outdoors(0xff8a1e,.25)},put([s*.060,.020,-.052]),[.050,.006,.030],.003,frame.clone().setPosition(0,0,0))
  return frame.multiply(new T.Matrix4().makeTranslation(0,0,.0135))
}
