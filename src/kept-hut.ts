import * as T from 'three'
import { asGeometry, deliverFarms, farmShape, farmSheet, hasFarmModel, span, type Level, type Sheet } from './farm-models'
import { standFarm } from './farm-stand'
import { drain, type Steps } from './steps'
import { farmSurfaces } from './farm-surface'
import type { Frame } from './farm-kit'
import type { Plank } from './joiner-wood'
import { braceParts, deckParts, deep, door, eaves, high, paints, pane, poleFoot, poleOut, poleTop, railParts, ridge, roofParts, site, slope, thick, wallParts, wide } from './missions/kastalinn/boards'
import { readHut } from './missions/kastalinn/save'

// The old silo in the yard at Brekka, there from the first start of the game, and on
// top of it the hut that he built himself (missions/kastalinn), once he has built it:
// floor, rail, walls in the colour he chose, flag, and a window that is lit when it
// gets dark. Both are models of the farm like the houses and the tank: handed in as
// a file of a farm, dressed in the farm's one paint, and met by a car like a house.

/** From the house at Brekka to the silo, in the frame of the house: where site.x and site.z are on road 624. */
export const place={x:68.370,z:-2.865} as const
/** Metres from the silo to the edge of a road, at the least. */
const room=9
/** Floor of the hut over the ground. */
const floor=site.high+.22
// The farm's cloth blows along the model's own x. Turned like this the flag flies the way it did when he raised it.
const turn=-53.7*Math.PI/180, flies=-2.793
const code=(name:string)=>farmSurfaces.indexOf(name)
const iron=code('metal'), wood=code('wood'), cloth=code('cloth'), glass=code('glass'), paint=code('paint'), render=code('render')
const pine=0xc6aa82, larch=0xae8460, white=0xeeeae0

type P=readonly [number,number,number]
/** One number, or one for the corners a and b and one for c and d. */
type Two=number|readonly [number,number]
interface Look {readonly make:number,readonly hex:number,/** To the sky. */ readonly open?:Two,/** Marks of rain. */ readonly stain?:Two,/** Light of a lamp when it is dark. */ readonly lamp?:Two,readonly wear?:Two,/** Where a lies on the texture, metres. */ readonly uv?:readonly [number,number]}
const v=new T.Vector3(), across=new T.Vector3(), along=new T.Vector3(), flat=new T.Vector3(), q=new T.Quaternion(), e=new T.Euler(), c=new T.Color(), rgb={r:0,g:0,b:0}
const paint8=(hex:number)=>c.set(hex).getRGB(rgb,T.SRGBColorSpace)
const byte=(x:number)=>Math.round(255*Math.max(0,Math.min(1,x)))
/** A board of another year: a little lighter or darker. */
const shade=(hex:number,k:number)=>{const s=Math.sin(k*127.1+11.7)*43758.5453, by=.93+.14*(s-Math.floor(s));paint8(hex);return byte(rgb.r*by)<<16|byte(rgb.g*by)<<8|byte(rgb.b*by)}
/** Of a board from -1 to 1: the name of a side, and its corners. Its grain runs from a to d. */
const sides:readonly (readonly [string,P,P,P,P])[]=[
  ['Z',[-1,1,1],[-1,-1,1],[1,-1,1],[1,1,1]],['z',[-1,-1,-1],[-1,1,-1],[1,1,-1],[1,-1,-1]],
  ['Y',[-1,1,-1],[-1,1,1],[1,1,1],[1,1,-1]],['y',[-1,-1,1],[-1,-1,-1],[1,-1,-1],[1,-1,1]],
  ['X',[1,-1,-1],[1,1,-1],[1,1,1],[1,-1,1]],['x',[-1,-1,-1],[-1,-1,1],[-1,1,1],[-1,1,-1]],
]

/** Flat faces, handed out the way a file of a farm holds them. */
class Faces {
  private readonly p:number[]=[]
  private readonly n:number[]=[]
  private readonly uv:number[]=[]
  private readonly tint:number[]=[]
  private readonly make:number[]=[]
  private readonly index:number[]=[]
  /** From where a part is drawn to where it is. */
  private readonly to:((p:T.Vector3)=>void)[]=[]
  within(to:(p:T.Vector3)=>void,draw:()=>void) {this.to.unshift(to);draw();this.to.shift()}
  /** Three or four corners against the clock, as one sees them. normals: one for each corner of something round. */
  quad(corners:readonly P[],{make,hex,open=1,stain=0,lamp=0,wear=0,uv=[0,0]}:Look,normals?:readonly P[]) {
    const first=this.p.length/3, two=(x:Two,k:number)=>typeof x==='number'?x:x[k>1?1:0]
    const s=corners.map(o=>{const p=new T.Vector3(...o);for(const to of this.to)to(p);return p})
    across.copy(s[1]).sub(s[0]);along.copy(s[s.length-1]).sub(s[0]);flat.crossVectors(across,along).normalize()
    // What looks down sees the ground and not the sky.
    const sky=flat.y<-.3?.45:1, u=across.length(), w=along.length()
    paint8(hex)
    s.forEach((o,k)=>{
      this.p.push(o.x,o.y,o.z);this.n.push(...(normals?.[k]??flat.toArray()))
      this.uv.push(uv[0]+(k===1||k===2?u:0),uv[1]+(k>1?w:0))
      this.tint.push(byte(rgb.r),byte(rgb.g),byte(rgb.b),byte(two(open,k)*sky))
      this.make.push(make,byte(two(stain,k)),byte(two(lamp,k)),byte(two(wear,k)))
    })
    this.index.push(first,first+1,first+2);if(s.length>3)this.index.push(first,first+2,first+3)
  }
  /** Those sides of a board that can be seen: X and x its ends, Y and y its edges, Z and z its flat sides. */
  board({size:[l,w,t],at,turn:way=[0,0,0],rake=0}:Plank,seen:string,look:Look) {
    const own=new T.Quaternion().setFromEuler(e.set(way[0],way[1],way[2],'YXZ')), k=this.p.length, lies={...look,uv:[k%19*.31,k%23*.27] as const}
    this.within(p=>{p.applyQuaternion(own);p.x+=at[0];p.y+=at[1];p.z+=at[2]},()=>{
      for(const [id,...at4] of sides)if(seen.includes(id))this.quad(at4.map(([x,y,z])=>[x*l/2+(x>0?rake*y*w/2:0),y*w/2,z*t/2] as const),lies)
    })
  }
  sheet():Sheet {
    const n=this.p.length/3, position=new Float32Array(3*n), normal=new Int8Array(4*n)
    q.setFromAxisAngle(v.set(0,1,0),-turn)
    for(let i=0;i<n;i++) {
      v.fromArray(this.p,3*i).applyQuaternion(q).toArray(position,3*i)
      v.fromArray(this.n,3*i).applyQuaternion(q);normal.set([Math.round(v.x*127),Math.round(v.y*127),Math.round(v.z*127)],4*i)
    }
    return {position,normal,uv:new Int16Array(this.uv.map(x=>Math.round(x/span*32767))),tint:new Uint8Array(this.tint),make:new Uint8Array(this.make),index:new Uint16Array(this.index)}
  }
}

// ---------- the silo
/** Concrete, cast in rings forty years ago, hoops that weep rust, a ladder to the west and the hatch at its foot. */
export function siloSheet(level:Level) {
  const f=new Faces(), {radius:r,high:h}=site, n=[25,16,10][level], chord=2*r*Math.sin(Math.PI/n), hoops=[1.3,3.7,6.1,8.5,10.9,13.2], hollow=level<2?1.4:.02
  const at=(k:number,far:number,y:number):P=>{const w=k/n*Math.PI*2;return [Math.sin(w)*far,y,-Math.cos(w)*far]}
  const band=(r0:number,y0:number,r1:number,y1:number,look:Look)=>{
    const out=(k:number):P=>y0===y1?[0,-1,0]:at(k,1,0)
    for(let k=0;k<n;k++)f.quad([at(k+1,r0,y0),at(k,r0,y0),at(k,r1,y1),at(k+1,r1,y1)],{...look,uv:[-(k+1)*chord,y0+2]},[out(k+1),out(k),out(k),out(k+1)])
  }
  const wall=(y0:number,y1:number,s0:number,s1:number)=>band(r,y0,r,y1,{make:render,hex:0xc4bfb2,stain:[s0,s1],open:[y0<0?.55:.92,.95],wear:.8})
  // Under every hoop the rust has run down, and the foot is green.
  if(!level) {let y=-.8;for(const to of hoops){wall(y,to-.75,y<0?.9:.10,.22);wall(to-.75,to,.22,.85);y=to}wall(y,h,.10,.35)}
  else if(level<2) {wall(-.8,1.3,.85,.3);wall(1.3,h,.35,.45)} else wall(-.8,h,.6,.45)
  if(level<2)for(const y of hoops) {
    const rust:Look={make:iron,hex:0x7d5238,wear:.95,stain:.4,open:.9}
    band(r+.055,y-.05,r+.055,y+.05,rust);if(!level)band(r-.01,y-.05,r+.055,y-.05,rust)
  }
  for(let k=0;k<n;k++) {
    f.quad([at(k+1,r,h),at(k,r,h),at(k,r-.22,h),at(k+1,r-.22,h)],{make:render,hex:0xd2ccbe,stain:.5,wear:.7})
    if(level<2)f.quad([at(k+1,r-.22,h),at(k,r-.22,h),at(k,r-.22,h-1.4),at(k+1,r-.22,h-1.4)],{make:render,hex:0x8c877b,open:[.7,.2],stain:.6})
    f.quad([at(k+1,r-.22,h-hollow),at(k,r-.22,h-hollow),[0,h-hollow,0]],{make:render,hex:0x4d4a42,open:.25,stain:.7})
  }
  if(!level) {
    const steel:Look={make:iron,hex:0x98a2a7,wear:.35,open:.8}, x=-(r+.24), w=Math.PI*.80, up=Math.PI/2
    for(const s of [-1,1])f.board({size:[h-.4,.056,.056],at:[x,h/2,s*.24],turn:[0,0,up]},'ZzyY',steel)
    for(let k=0;k<43;k++)f.board({size:[.48,.034,.034],at:[x,.5+k*.33,0],turn:[0,up,0]},'z',steel)
    f.board({size:[1.35,1.1,.12],at:[Math.sin(w)*(r+.05),1.05,-Math.cos(w)*(r+.05)],turn:[0,Math.PI-w,up]},'ZyYxX',{make:wood,hex:0x6f9c86,wear:.55,open:.8})
  }
  return f.sheet()
}

// ---------- the hut
/** Everything he built up there, in the colour he chose, from the ground of the silo. */
export function hutSheet(level:Level,colour:number) {
  const f=new Faces(), own=paints[colour]??paints[0]
  f.within(p=>{p.y+=floor},()=>{for(const side of [0,1,2,3])walls(f,level,side,own);roof(f,level);under(f,level);flag(f,level)})
  return f.sheet()
}
/** In the wall's own frame x runs to the right for one who looks at it. */
function walls(f:Faces,level:Level,side:number,own:number) {
  const yaw=Math.PI/2*(side+1), s=Math.sin(yaw), k=Math.cos(yaw), gable=side%2===1, out=gable?deep:wide, half=gable?wide:deep, look:Look={make:wood,hex:own,open:[.9,gable?.8:.6]}
  f.within(p=>{const x=p.x, z=p.z+out;p.set(x*k+z*s,p.y,z*k-x*s)},()=>{
    if(!level) {
      wallParts(side).forEach((b,i)=>{
        if(b.tint!==undefined)f.board(b,b.at[2]<0?'Z':'ZyYxX',{make:wood,hex:white,open:.85})
        else if(b.kind!=='larch')f.board({...b,size:[b.size[0],b.size[1]+.007,b.size[2]]},side===3?'ZyYx':'Z',{...look,hex:shade(own,i+side*20)})
      })
      // Behind the boards: pine, and in the evening a little of the lantern's light, most of it by the floor: the window is the bright point.
      if(side!==3){const z=-thick-.02, w=half-.04;f.quad([[w,0,z],[-w,0,z],[-w,high,z],[w,high,z]],{make:wood,hex:pine,open:.22,lamp:[.20,.05]})}
    } else {
      f.quad([[-half,0,0],[half,0,0],[half,high,0],[-half,high,0]],look);if(gable)f.quad([[-half,high,0],[half,high,0],[0,ridge,0]],look)
      if(side===3){const [l,r,,t]=door;f.quad([[l,0,.012],[r,0,.012],[r,t,.012],[l,t,.012]],{make:wood,hex:0x5b4632,open:.2,lamp:[.26,.05]})}
    }
    // From the valley road it stands with its long side to whoever comes, half a kilometre off: there the last copy shows its pane.
    if(side!==3&&!(level>1&&side===2))return
    // A pane tells its size, the number of its room and how that is furnished (farm-rooms.ts): lace, and a small lamp in the window.
    // As large there as the panes of the farmhouse, so that the light in it is seen as well as theirs.
    const [l,r,b,t]=level>1?side===2?[-.7,.7,.5,1.7]:[.12,1.15,.7,1.68]:pane, z=level?.02:-.022, w=(r-l)/2, h=(t-b)/2
    f.quad([[l,b,z],[r,b,z],[r,t,z],[l,t,z]],{make:glass,hex:byte(w/2)<<16|byte(h/2)<<8|185,stain:1,wear:.3,uv:[-w,-h]})
    if(level===1)for(const [x0,x1,y0,y1] of [[l-.05,l+.03,b-.05,t+.05],[r-.03,r+.05,b-.05,t+.05],[l,r,b-.06,b+.02],[l,r,t-.02,t+.06]])f.quad([[x0,y0,.03],[x1,y0,.03],[x1,y1,.03],[x0,y1,.03]],{make:wood,hex:white})
  })
}
function roof(f:Faces,level:Level) {
  const lap=wide+eaves, foot=high-eaves*slope, back=deep+.28, up=.06
  for(const s of [1,-1] as const) {
    if(!level) {
      roofParts(s).forEach((b,i)=>{
        if(b.tint!==undefined)f.board(b,'ZzyYxX',{make:wood,hex:white})
        else if(b.size[0]>2)f.board(b,'ZzyYxX',{make:wood,hex:shade(larch,i+s),open:.85,wear:.25})
      })
      continue
    }
    // The western half is the eastern one turned round.
    f.within(p=>{p.x*=s;p.z*=s},()=>{
      const look:Look={make:wood,hex:larch,wear:.25}
      f.quad([[lap,foot+up,back],[lap,foot+up,-back],[0,ridge+up,-back],[0,ridge+up,back]],look);f.quad([[lap,foot,-back],[lap,foot,back],[0,ridge,back],[0,ridge,-back]],look)
      if(level>1)return
      for(const z of [back+.02,-back-.02]){const p:P[]=[[lap,foot+.10,z],[0,ridge+.10,z],[0,ridge-.06,z],[lap,foot-.06,z]];f.quad(z>0?p:p.reverse(),{make:wood,hex:white})}
    })
  }
}
/** The floor, what carries it, the rail and the two boards before the door. */
function under(f:Faces,level:Level) {
  if(!level) {
    deckParts().forEach((b,i)=>{const look:Look={make:wood,hex:shade(i%5===2?larch:pine,i+60),wear:.3,open:.85};f.board(b,'ZzxX',look)})
    for(const b of braceParts())f.board(b,'ZzyY',{make:wood,hex:larch,wear:.25,open:.5})
    railParts().forEach((b,i)=>f.board(b,i%3?'ZzyY':'ZzyYX',{make:wood,hex:i%3?pine:larch,wear:.2}))
    for(const i of [0,1])f.board({size:[1.04,.11,.24],at:[(door[0]+door[1])/2,.055+.111*i,deep+.165]},'ZYxX',{make:wood,hex:larch,wear:.3,open:.7})
    f.quad([[-1.4,.004,-1.25],[-1.4,.004,1.3],[1.4,.004,1.3],[1.4,.004,-1.25]],{make:wood,hex:pine,open:.25,lamp:.34})
    return
  }
  const n=site.sides, at=(k:number,y:number):P=>{const w=(k+.5)/n*Math.PI*2;return [Math.sin(w)*site.deck,y,-Math.cos(w)*site.deck]}, look:Look={make:wood,hex:pine,wear:.3,open:.85}
  for(let k=0;k<n;k++) {
    f.quad([at(k+1,0),at(k,0),[0,0,0]],look);f.quad([at(k,-.06),at(k+1,-.06),[0,-.06,0]],look)
    f.quad([at(k+1,-.22),at(k,-.22),at(k,0),at(k+1,0)],{...look,hex:larch})
  }
  if(level>1)return
  braceParts().forEach((b,i)=>{if(i%3===0)f.board(b,'ZzyY',{make:wood,hex:larch,open:.5})})
  railParts().forEach((b,i)=>f.board(b,i%3?'Zz':'ZzyY',{make:wood,hex:i%3?pine:larch}))
}
/** Six tenths of a metre of cloth on its pole. */
function flag(f:Faces,level:Level) {
  const long=.6, tall=.432, top=poleTop-.03, x=Math.cos(flies), z=-Math.sin(flies), cols=[[0,3.5,7,8,10,11,14.5,18,21.5,25],[0,7,8,10,11,25],[0,25]][level], rows=level>1?[0,18]:[0,7,8,10,11,18]
  const at=(u:number,w:number):P=>{const go=.03+u/25*long;return [x*go,top-w/18*tall-.10*(u/25)**1.4*tall,poleOut+z*go]}, free=(u:number)=>.7*(u/25)**1.2
  for(let i=0;i<cols.length-1;i++)for(let j=0;j<rows.length-1;j++) {
    const [u0,u1]=[cols[i],cols[i+1]], [w0,w1]=[rows[j],rows[j+1]], cross=Math.min(Math.abs((u0+u1)/2-9),Math.abs((w0+w1)/2-9)), look:Look={make:cloth,hex:level>1||cross>=2?0x02529c:cross<1?0xdc1e35:0xffffff}
    f.quad([at(u0,w0),at(u0,w1),at(u1,w1),at(u1,w0)],{...look,wear:[free(u0),free(u1)]});f.quad([at(u1,w0),at(u1,w1),at(u0,w1),at(u0,w0)],{...look,wear:[free(u1),free(u0)]})
  }
  if(level>1)return
  const n=level?3:6, r=.024, round=(k:number,y:number):P=>{const w=k/n*Math.PI*2;return [Math.sin(w)*r,y,poleOut-Math.cos(w)*r]}
  for(let k=0;k<n;k++)f.quad([round(k+1,poleFoot),round(k,poleFoot),round(k,poleTop),round(k+1,poleTop)],{make:paint,hex:white})
}

// ---------- into the yard
const types=new Map<unknown,string>([[Uint8Array,'uint8'],[Int8Array,'int8'],[Uint16Array,'uint16'],[Int16Array,'int16'],[Uint32Array,'uint32']])
/** Three copies of a model as a file of a farm (farm-models.ts). */
export function farmFile(id:string,copies:readonly Sheet[]):ArrayBuffer {
  const slices:{at:number,bytes:Uint8Array}[]=[]
  let size=0
  const lay=(a:Uint8Array|Int8Array|Uint16Array|Int16Array|Uint32Array)=>{const slice={at:size,n:a.length,type:types.get(a.constructor)};slices.push({at:size,bytes:new Uint8Array(a.buffer,a.byteOffset,a.byteLength)});size+=Math.ceil(a.byteLength/4)*4;return slice}
  const models={[id]:copies.map(s=>{
    const box=new T.Box3().setFromArray(s.position), low=box.min.toArray(), wide3=box.getSize(v).toArray(), many=s.position.length/3, place4=new Uint16Array(4*many)
    for(let i=0;i<many;i++)for(let k=0;k<3;k++)place4[4*i+k]=Math.round((s.position[3*i+k]-low[k])/(wide3[k]||1)*65535)
    return {'':{low,size:wide3,position:lay(place4),normal:lay(s.normal),uv:lay(s.uv),tint:lay(s.tint),make:lay(s.make),index:lay(s.index)}}
  })}
  const plain=new TextEncoder().encode(JSON.stringify({span,models})), long=Math.ceil(plain.length/4)*4, out=new Uint8Array(8+long+size).fill(32,8,8+long), head=new DataView(out.buffer)
  head.setUint32(0,0x4e464631,false);head.setUint32(4,long,true);out.set(plain,8)
  for(const {at,bytes} of slices)out.set(bytes,8+long+at)
  return out.buffer
}
const levels=[0,1,2] as const
/** Lays a model on the farm's shelf unless it is there, one copy at a time: the valley is built behind the menu, and the hut while a film runs. */
function* fetch(id:string,draw:(level:Level)=>Sheet):Steps<void> {
  if(hasFarmModel(id))return
  const copies:Sheet[]=[]
  for(const level of levels){copies.push(draw(level));yield}
  deliverFarms(farmFile(id,copies));yield
}
/** The hut in a colour, ready to be put up. */
export const fetchHut=(colour:number)=>fetch('kofi-'+colour,level=>hutSheet(level,colour))
/** The silo in the yard, and on it what he built. False where a road is too near. */
export function keptHut(home:Frame,free:(p:Frame,radius:number)=>boolean) {
  const p=home.ground(place.x,place.z,turn-home.yaw), kept=readHut()
  if(!free(p,site.radius+room))return false
  p.shade(9,9,.5,'oval')
  p.kit.last(function*() {
    yield* fetch('silo',siloSheet)
    stand(p,'silo')
    if(!kept.done)return
    yield* fetchHut(kept.colour)
    stand(p,'kofi-'+kept.colour)
  })
  return true
}
/** Metres to where nothing of it is seen any more: the farms round it end there too. */
const farthest=2400
const end=(lod:T.LOD)=>lod.addLevel(new T.Object3D(),farthest,.05)
/** Puts a model up as the farm does with its own. */
function stand(p:Frame,id:string) {
  const {kit}=p, add=kit.add
  kit.add=lod=>add.call(kit,end(lod as T.LOD))
  const modelled=standFarm(p,id)
  kit.add=add
  if(!modelled)plain(p,id)
}
/** Low keeps the plain farms: the same shapes from their second copy on, in flat colours. */
function plain(p:Pick<Frame,'origin'|'yaw'>&{kit:Pick<Frame['kit'],'light'|'add'>},id:string,colours:T.Material=new T.MeshLambertMaterial({vertexColors:true,side:T.FrontSide})) {
  const lod=new T.LOD(), dark=p.kit.light!=='day'
  for(const [level,from] of [[1,0],[2,90]] as const) {
    const sheet=farmSheet(id,level)!, g=asGeometry(sheet), own=new Float32Array(sheet.position.length), lit:number[]=[], rest:number[]=[]
    for(let i=0;i<own.length/3;i++) {
      const pane8=sheet.make[4*i]===glass, open=.45+.55*sheet.tint[4*i+3]/255
      c.setRGB(sheet.tint[4*i]/255,sheet.tint[4*i+1]/255,sheet.tint[4*i+2]/255,T.SRGBColorSpace).multiplyScalar(open);if(pane8)c.set(dark?0xffb45c:0x364e60)
      c.toArray(own,3*i)
    }
    g.setAttribute('color',new T.BufferAttribute(own,3))
    for(let i=0;i<sheet.index.length;i+=3)(dark&&sheet.make[4*sheet.index[i]]===glass?lit:rest).push(sheet.index[i],sheet.index[i+1],sheet.index[i+2])
    const mesh=new T.Mesh(g,colours);g.setIndex(rest);mesh.name='Farms · '+id+(level>1?' · copy 2':'')
    if(lit.length){const shine=new T.Mesh(g.clone().setIndex(lit),new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}));shine.name='Lit window';mesh.add(shine)}
    lod.addLevel(mesh,from,.05)
  }
  lod.name='Farms · '+id;lod.position.copy(p.origin);lod.rotation.y=p.yaw;lod.userData.farmstead=true;lod.userData.model=id;lod.userData.plain=p.kit.light
  p.kit.add(end(lod))
}
/** A valley waits in memory from one drive to the next. What he has built meanwhile goes up on the silo that stands in it. */
export function raiseHut(scene:T.Object3D) {
  const kept=readHut(), id='kofi-'+kept.colour, old:T.LOD[]=[], silos:T.LOD[]=[]
  if(!kept.done)return
  scene.traverse(o=>{const lod=o as T.LOD;if(!lod.isLOD)return;if(lod.name==='Farms · silo')silos.push(lod);else if(/^Farms · kofi-\d$/.test(lod.name))old.push(lod)})
  const [silo]=silos, yard=silo?.parent
  if(!yard||old.some(o=>o.name==='Farms · '+id))return
  for(const o of old)o.removeFromParent()
  drain(fetchHut(kept.colour))
  const stands=(lod:T.Object3D)=>{yard.add(lod);lod.updateMatrixWorld(true)}, look=(silo.levels[0].object as T.Mesh).material as T.Material, {plain:light}=silo.userData
  // The material of the silo, so that nothing new has to be linked.
  if(light){plain({kit:{light,add:stands},origin:silo.position,yaw:silo.rotation.y},id,look);return}
  const lod=new T.LOD()
  silo.levels.forEach(({object,distance,hysteresis},level)=>{if(!(object instanceof T.Mesh)){end(lod);return} const copy=object.clone(false) as T.Mesh;copy.geometry=farmShape(id,level as Level)!;copy.name='Farms · '+id+(level?' · copy '+level:'');lod.addLevel(copy,distance,hysteresis)})
  lod.name='Farms · '+id;lod.position.copy(silo.position);lod.rotation.y=silo.rotation.y;Object.assign(lod.userData,silo.userData,{model:id})
  stands(lod)
}
/** While he builds it again the mission has a silo of its own there: takes the old one and what stands on it out of the picture. Returns how it comes back. */
export function clearSilo(scene:T.Object3D) {
  const gone:T.Object3D[]=[]
  scene.traverse(o=>{if(o.visible&&/^Farms · (silo|kofi-\d)$/.test(o.name)&&(o as T.LOD).isLOD){o.visible=false;gone.push(o)}})
  return ()=>{for(const o of gone)o.visible=true}
}
