// The meadow round the barn, for everything that stands or falls outside.

const wide=512
/** The meadow round the barn, asked for once a metre and remembered: a quarter of a kilometre each way. */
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
