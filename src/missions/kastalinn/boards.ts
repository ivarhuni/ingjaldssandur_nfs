import type { Plank } from '../../joiner-wood'

// Every board of the hut on the old silo, where it is nailed: the floor with its
// braces and its rail, four walls and the two halves of the roof. Only numbers, no
// picture: the mission saws them out of wood (hut.ts), and the valley keeps a
// plainer copy standing (../../kept-hut.ts).

export const site={x:60,z:-30,radius:3.2,high:15,deck:5.2,sides:12} as const
/** The hut, metres from the middle of the floor to the outside of its walls. */
export const wide=1.5, deep=1.35, high=1.9
export const slope=.7265, thick=.034
const pitch=Math.atan(slope), upright=Math.PI/2, white=0xf4f1ea
export const ridge=high+wide*slope
/** The flagpole on the southern gable: how far out it stands, its foot and its top. */
export const poleOut=deep+.345, poleFoot=ridge-.45, poleTop=poleFoot+2.2
export const eaves=.28

const beam=(a:readonly [number,number,number],b:readonly [number,number,number],w:number,t:number,more:Partial<Plank>={}):Plank=>{
  const dx=b[0]-a[0], dy=b[1]-a[1], dz=b[2]-a[2], flat=Math.hypot(dx,dz)
  return {size:[Math.hypot(flat,dy),w,t],at:[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2],turn:[0,-Math.atan2(dz,dx),Math.atan2(dy,flat)],...more}
}

// ---------- the floor
export function deckParts():Plank[] {
  const list:Plank[]=[], d=site.deck, rows=26, row=2*d/rows
  for(let i=0;i<rows;i++){const z=-d+(i+.5)*row, long=2*Math.sqrt(Math.max(.4,d*d-z*z));list.push({size:[long,row-.014,.06],at:[0,-.03,z],turn:[upright,0,0],kind:i%5===2?'larch':'pine'})}
  return list
}
const corner=(k:number,r:number,y:number):[number,number,number]=>{const a=(k+.5)/site.sides*Math.PI*2;return [Math.sin(a)*r,y,-Math.cos(a)*r]}
export function braceParts():Plank[] {
  const list:Plank[]=[], r=site.radius, d=site.deck
  for(let k=0;k<site.sides;k++)list.push(
    beam(corner(k,r-.05,-2.3),corner(k,d-.35,-.16),.17,.13,{kind:'larch'}),beam(corner(k,r-.3,-.14),corner(k,d-.02,-.14),.15,.12,{kind:'larch'}),
    beam(corner(k,d-.06,-.13),corner(k+1,d-.06,-.13),.20,.05,{kind:'larch'}))
  return list
}
/** Round the whole edge, from the first moment: a post at every corner and two rails between them. */
export function railParts():Plank[] {
  const list:Plank[]=[], r=site.deck-.2
  for(let k=0;k<site.sides;k++)list.push(
    {size:[1.05,.09,.09],at:corner(k,r,.525),turn:[0,-(k+.5)/site.sides*Math.PI*2,upright],kind:'larch'},
    beam(corner(k,r+.065,.98),corner(k+1,r+.065,.98),.11,.035),beam(corner(k,r+.065,.54),corner(k+1,r+.065,.54),.11,.035))
  return list
}

// ---------- the walls
/** Where the door and the window are in the wall to the south, from its middle: left, right, bottom, top. */
export const door=[-1.25,-.25,0,1.74] as const, pane=[.25,1,.92,1.5] as const
/** How high the boards of a wall reach at a place along it. */
const topAt=(gable:boolean,x:number)=>gable?high-.05+(wide-Math.abs(x))*slope:high
/** Boards at a place along a wall: from and to, metres above the floor. */
export function boardsAt(wall:number,x:number):(readonly [number,number])[] {
  const gable=wall%2===1, top=topAt(gable,x), half=gable?wide:deep-thick
  if(Math.abs(x)>half)return []
  if(wall!==3)return [[0,top]]
  if(x>door[0]&&x<door[1])return [[door[3],top]]
  return x>pane[0]&&x<pane[1]?[[0,pane[2]],[pane[3],top]]:[[0,top]]
}
/** In the wall's own frame: x along it, y up, z out of the hut, 0 at the outside of its boards. */
export function wallParts(wall:number):Plank[] {
  const list:Plank[]=[], gable=wall%2===1, half=gable?wide:deep-thick-.002, n=gable?12:10, step=2*half/n
  for(let i=0;i<n;i++) {
    const x=-half+(i+.5)*step
    for(const [from,to] of boardsAt(wall,x)) {
      const slanted=gable&&to>high-.06
      list.push({size:[to-from,step-.007,thick],at:[x,(from+to)/2,-thick/2],turn:[0,0,upright],...(slanted?{rake:Math.sign(x)*slope}:{})})
    }
  }
  const inside=-thick-.0185, batten=(from:number,to:number,y:number)=>list.push({size:[to-from,.12,.035],at:[(from+to)/2,y,inside],kind:'larch'})
  if(wall===3){batten(door[1]+.02,1.32,.32);batten(-1.32,1.32,1.80)} else {batten(gable?-1.32:-1.2,gable?1.32:1.2,.32);batten(gable?-1.32:-1.2,gable?1.32:1.2,1.58)}
  // The side walls bring the posts for all four corners.
  if(!gable)for(const s of [-1,1])list.push({size:[1.84,.088,.088],at:[s*(half-.046),.92,-thick-.0455],turn:[0,0,upright],kind:'larch'})
  if(wall===3) {
    const trim=(size:[number,number,number],x:number,y:number,up=false,out=.0165)=>list.push({size,at:[x,y,out],turn:[0,0,up?upright:0],tint:white,coat:.97})
    const [a,b,,t]=door;trim([t+.10,.10,.03],a-.02,(t+.10)/2,true);trim([t+.10,.10,.03],b+.02,(t+.10)/2,true);trim([b-a-.07,.11,.03],(a+b)/2,t+.045)
    const [l,r,d,u]=pane;trim([u-d+.20,.09,.03],l,(d+u)/2,true);trim([u-d+.20,.09,.03],r,(d+u)/2,true);trim([r-l-.095,.09,.03],(l+r)/2,d-.03);trim([r-l-.095,.09,.03],(l+r)/2,u+.03)
    trim([u-d-.004,.035,.02],(l+r)/2,(d+u)/2,true,-.012);trim([(r-l)/2-.06,.035,.02],l+(r-l)*.25+.006,(d+u)/2,false,-.012);trim([(r-l)/2-.06,.035,.02],r-(r-l)*.25-.006,(d+u)/2,false,-.012)
  }
  return list
}
// ---------- the roof
/** s 1 is the half to the east. In the hut's frame, as it lies when it is on. */
export function roofParts(s:1|-1):Plank[] {
  const list:Plank[]=[], c=Math.cos(pitch), k=Math.sin(pitch), long=2*deep+.56, whole=(wide+eaves)/c, rows=8, row=(whole-.02)/rows, lap=.098
  // A place on the slope: metres up from the eaves, and out from its underside.
  const on=(up:number,out:number,z:number):[number,number,number]=>[s*(wide+eaves-up*c+out*k),high-eaves*slope+.012+up*k+out*c,z]
  for(let i=0;i<rows;i++)list.push({size:[long,row+.03,.024],at:on((i+.5)*row,.038,0),turn:[pitch-upright-lap,s*upright,0],kind:'larch'})
  const lie=(z:number,size:[number,number,number],up:number,out:number,more:Partial<Plank>)=>list.push({size,at:on(up,out,z),turn:[0,0,s>0?Math.PI-pitch:pitch],...more})
  for(const z of [-.8,0,.8])lie(z,[1.62,.07,.06],eaves/c+.10+.81,-.040,{kind:'larch'})
  for(const z of [-1,1])lie(z*(long/2+.016),[whole-.02,.17,.028],whole/2,0,{tint:white,coat:.97,rake:s>0?-slope:slope})
  if(s<0)list.push({size:[long-.02,.17,.026],at:[0,ridge+.056,0],turn:[upright,upright,0],tint:white,coat:.97})
  return list
}

/** Three pots: red, blue, yellow. */
export const paints=[0xb0231a,0x1f5fa6,0xeeb020] as const
