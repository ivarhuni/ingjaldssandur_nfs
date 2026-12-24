import type { Dough, Solid } from './bakery-dough'

// What the dough runs into besides the table: the pot and its lid. And the
// meadow round the house, for everything that stands or falls outside.

const wide=512
/** The meadow round the house, asked for once a metre and remembered: a quarter of a kilometre each way. */
export class Lawn {
  private readonly grid=new Float32Array(wide*wide).fill(NaN)
  constructor(private readonly height:(x:number,z:number)=>number) {}
  private knot(i:number,j:number) {
    const at=((j+wide/2)&(wide-1))*wide+((i+wide/2)&(wide-1)),h=this.grid[at]
    return h===h?h:this.grid[at]=this.height(i,j)
  }
  at(x:number,z:number) {
    const i=Math.floor(x),j=Math.floor(z),u=x-i,v=z-j
    return (this.knot(i,j)*(1-u)+this.knot(i+1,j)*u)*(1-v)+(this.knot(i,j+1)*(1-u)+this.knot(i+1,j+1)*u)*v
  }
}

/** A pot, inside and out. */
export class Can implements Solid {
  on=true
  constructor(public x:number,public y:number,public z:number,public r:number,public high:number) {}
  meet(d:Dough,i:number,h:number) {
    if(!this.on)return
    const a=3*i,x=d.x[a]-this.x,y=d.x[a+1]-this.y,z=d.x[a+2]-this.z,r=.45*d.d
    if(y>this.high||y<-.02)return
    const l=Math.hypot(x,z)
    if(l>this.r+r+.012)return
    const ox=d.o[a]-this.x,oz=d.o[a+2]-this.z,was=Math.hypot(ox,oz)
    if(was<this.r) {
      if(l>this.r-r)d.stop(i,-x/l,0,-z/l,l-this.r+r,h,.10)
      if(y<.014+r)d.stop(i,0,1,0,.014+r-y,h,.3)
    } else d.stop(i,x/l,0,z/l,this.r+.012+r-l,h,.10)
  }
}
