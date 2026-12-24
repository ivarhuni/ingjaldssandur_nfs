import * as T from 'three'

/** A stream that runs from a spout to a place below. */
export class Pour {
  readonly mesh:T.Mesh
  private readonly steps=14
  private readonly sides=9
  constructor(material:T.Material,tone:number,rough=.12) {
    const n=(this.steps+1)*(this.sides+1),g=new T.BufferGeometry(),index:number[]=[]
    c1.setHex(tone)
    const tones=new Float32Array(n*3),stuff=new Float32Array(n*4)
    for(let i=0;i<n;i++){tones.set([c1.r,c1.g,c1.b],3*i);stuff.set([16,rough,0,0],4*i)}
    g.setAttribute('position',new T.BufferAttribute(new Float32Array(n*3),3));g.setAttribute('normal',new T.BufferAttribute(new Float32Array(n*3),3))
    g.setAttribute('color',new T.BufferAttribute(tones,3));g.setAttribute('stuff',new T.BufferAttribute(stuff,4));g.setAttribute('place',new T.BufferAttribute(new Float32Array(n*3),3))
    const w=this.sides+1
    for(let a=0;a<this.steps;a++)for(let b=0;b<this.sides;b++){const i=a*w+b,j=i+w;index.push(i,j,j+1,i,j+1,i+1)}
    g.setIndex(index)
    this.mesh=new T.Mesh(g,material);this.mesh.name='Bakehouse · stream';this.mesh.frustumCulled=false;this.mesh.visible=false
  }
  /** much is 0 to 1. The stream leaves with speed (vx, vz) and falls. */
  set(x:number,y:number,z:number,vx:number,vz:number,floor:number,much:number,t:number) {
    this.mesh.visible=much>.02
    if(!this.mesh.visible)return
    const p=this.mesh.geometry.getAttribute('position') as T.BufferAttribute,n=this.mesh.geometry.getAttribute('normal') as T.BufferAttribute
    const fall=Math.sqrt(Math.max(.01,2*(y-floor)/9.8)),w=this.sides+1
    for(let a=0;a<=this.steps;a++) {
      const s=a/this.steps*fall,cx=x+vx*s,cy=y-4.9*s*s,cz=z+vz*s
      const r=.0135*Math.sqrt(much)*(1/(1+s*3.0)+.10*Math.sin(s*70-t*34)+.06*Math.sin(s*41-t*23))+(a===this.steps?.012*much:0)
      for(let b=0;b<w;b++){const q=b/this.sides*Math.PI*2,c=Math.cos(q),d=Math.sin(q);p.setXYZ(a*w+b,cx+c*r,cy,cz-d*r);n.setXYZ(a*w+b,c,0,-d)}
    }
    p.needsUpdate=n.needsUpdate=true
  }
}
const c1=new T.Color()
