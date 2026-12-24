import * as T from 'three'
import type { Cabin, Glasshouse } from '../cabin-glass'
import { mix, type P, type Pane } from './trim'

// Where the inside of a car meets its outside. The body hands over the real
// surfaces of its cabin; the lining, the seals and the light follow them.

const clamp=(x:number,a=0,b=1) => Math.min(b,Math.max(a,x))
const smooth=(x:number) => { const t=clamp(x); return t*t*(3-2*t) }

/** Once round the edge of a unit square: along the foot, up, back along the head, down. */
export const lap=(k:number):readonly [number,number] => {
  const q=4*(k-Math.floor(k)), f=q-Math.floor(q)
  return q<1 ? [f,0] : q<2 ? [1,f] : q<3 ? [1-f,1] : [0,1-f]
}

/** A plain cabin from its measurements, for the shells that are built by hand. */
export function plainHouse(c:Cabin, wide:number, rail:number):Glasshouse {
  const head=c.height-.050, foot=(e:number)=>e<0 ? c.cowl : c.deck, top=(e:number)=>e<0 ? c.roofF : c.roofR
  const share=(z:number,v:number)=>(z-mix(c.cowl,c.roofF,v))/(mix(c.deck,c.roofR,v)-mix(c.cowl,c.roofF,v))
  const back=c.pillar+.3>c.roofR
  return {
    side:(s,u,v,out=0)=>[s*(mix(wide,rail,v)+out),mix(c.belt,head,v),mix(mix(c.cowl,c.deck,u),mix(c.roofF,c.roofR,u),v)],
    roof:(x,u)=>[x*rail,head+.018*(1-x**4),mix(c.roofF,c.roofR,u)+(2*u-1)*(1-x*x)*.02],
    screen:(e,x,v,out=0)=>[x*mix(wide,rail,v),mix(c.belt,head,v)+(1-x**4)*.018*v,mix(foot(e),top(e),v)+e*((1-x*x)*.02+out)],
    window:(u,v)=>[mix(.035,back ? share(c.pillar,v) : .955,u),mix(.05,.93,v)],
    pane:(e,u,v)=>[(u*2-1)*(e<0 ? .95 : .86),mix(e<0 ? .06 : .16,.93,v)],
    posts:back ? [] : [{wide:.07,at:(d,v)=>share(c.pillar+d,v)}],
    sill:()=>c.belt,
  }
}

/**
 * The cabin as the driver sees it. The front pillars are a little slimmer than
 * the sheet metal outside, and under a low roof the head room grows by lift
 * metres: nobody can compare the two, and more of the road fits in the glass.
 */
export function slimmed(h:Glasshouse, lift:number):Glasshouse {
  const raised=(p:[number,number,number],v:number):[number,number,number]=>[p[0],p[1]+lift*smooth(v),p[2]], higher=(v:number,at:number)=>v+(1-v)*.45*at**4
  return { ...h,
    side:(s,u,v,out)=>raised(h.side(s,u,v,out),v),
    screen:(e,x,v,out)=>raised(h.screen(e,x,v,out),v),
    roof:(x,u)=>raised(h.roof(x,u),1),
    window:(u,v)=>{ const [a,b]=h.window(u,v), front=h.window(0,v)[0]; return [a-(1-u)*front*.40,higher(b,v)] },
    pane:(e,u,v)=>{ const [x,t]=h.pane(e,u,v); return e<0 ? [Math.sign(x)*(1-(1-Math.abs(x))*mix(1,.66,Math.abs(2*u-1)**3)),higher(t,v)] : [x,t] },
  }
}

const quad=(at:(u:number,v:number)=>P):Pane => [at(0,0),at(1,0),at(1,1),at(0,1)]
/** The windows as flat quads: what sun, sky and reflections come through. */
export function panesOf(h:Glasshouse):Pane[] {
  const out:Pane[]=[]
  for (const e of [-1,1]) out.push(quad((u,v)=>h.screen(e,...h.pane(e,u,v))))
  // A post splits a side in two. The farther ones cost more than they show.
  const post=h.posts[0]
  for (const s of [-1,1]) {
    const [,foot]=h.window(.5,0), [,head]=h.window(.5,1)
    const cut=(d:number,v:number)=>post.at(d,v ? head : foot)
    const span=(from:(v:number)=>number,to:(v:number)=>number)=>quad((u,v)=>h.side(s,mix(from(v),to(v),u),v ? head : foot))
    const front=(v:number)=>h.window(0,v)[0], rear=(v:number)=>h.window(1,v)[0]
    if (!post) { out.push(span(front,rear)); continue }
    out.push(span(front,v=>cut(-post.wide/2,v)),span(v=>cut(post.wide/2,v),rear))
  }
  return out
}

/**
 * The painted cabin, its closed panes and the lid it stands on. Seen from the
 * seat they are in the way: the lining takes their place.
 */
export function cabinZone(h:Glasshouse, c:Cabin) {
  // A hand-built cab is a box of large panels: whatever reaches into it goes.
  if (!c.house) {
    const wide=Math.abs(h.side(1,.3,0)[0])+.10, end=Math.max(c.roofR,c.deck)+.12
    return (x:number,y:number,z:number)=>Math.abs(x)<wide+.30*Number(y>c.belt-.10 && z<c.cowl+.45) && y>c.belt-.42 && z>c.cowl+.035-.16*Number(y>c.belt+.05) && z<end
  }
  const base=(z:number)=>Math.abs(h.side(1,clamp((z-c.cowl)/(c.deck-c.cowl)),0)[0])
  const front=Math.abs(h.screen(-1,1,0)[0]), tail=Math.abs(h.screen(1,1,0)[0])
  // sheet: the painted panels, whose lid runs on as the bonnet. The rest are
  // seals, wipers and the door mirrors, which the cabin brings along itself.
  return (x:number,y:number,z:number,sheet:boolean) => {
    const low=h.sill(z), lid=sheet && y<low+.030, across=Math.abs(x), side=base(z)
    if (y<low-.018) return false
    if (across>side+(lid ? .006 : .050)) return across>side && y>low+.02 && y<low+.32 && z>c.cowl-.06 && z<mix(c.cowl,c.deck,.108)+.22
    const slack=lid ? 0 : .034
    return z>h.screen(-1,clamp(across/front),0)[2]-slack && z<h.screen(1,clamp(across/tail),0)[2]+slack
  }
}

/** The same mesh without its triangles in the zone: undefined if none goes, null if none stays. */
export function opened(mesh:T.Mesh, toShell:T.Matrix4, inside:(x:number,y:number,z:number)=>boolean, any=false):T.BufferGeometry|null|undefined {
  const g=mesh.geometry, position=g.attributes.position, p=new T.Vector3(), count=g.index ? g.index.count : position.count
  const gone=new Uint8Array(position.count)
  for (let i=0;i<position.count;i++) {
    p.fromBufferAttribute(position,i).applyMatrix4(toShell)
    gone[i]=Number(inside(p.x,p.y,p.z))
  }
  const kept:number[]=[]
  for (let i=0;i<count;i+=3) {
    const a=g.index ? g.index.getX(i) : i, b=g.index ? g.index.getX(i+1) : i+1, c=g.index ? g.index.getX(i+2) : i+2
    if (any ? !(gone[a] || gone[b] || gone[c]) : !(gone[a] && gone[b] && gone[c])) kept.push(a,b,c)
  }
  if (kept.length===count) return undefined
  if (!kept.length) return null
  const open=new T.BufferGeometry()
  for (const [name,attribute] of Object.entries(g.attributes)) open.setAttribute(name,attribute)
  open.setIndex(kept)
  open.boundingSphere=g.boundingSphere?.clone() ?? null
  open.boundingBox=g.boundingBox?.clone() ?? null
  return open
}
