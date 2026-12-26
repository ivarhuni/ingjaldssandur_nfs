import * as T from 'three'

// A rope or a cable through given places, one mesh whose corners are written
// again each frame. It hangs through when it has more length than it needs.
//
//   const rope=new Cord(.026,60); root.add(rope.mesh)   // thickness, and in how many pieces it bends
//   rope.through([hitch,wheel,wheel2,hook],0)           // every frame: the places in the world, and the slack in metres

let twist:T.Texture|undefined
function strands() {
  if(twist||typeof document==='undefined')return twist
  const c=document.createElement('canvas');c.width=32;c.height=64
  const p=c.getContext('2d')!
  p.fillStyle='#e9dcc0';p.fillRect(0,0,32,64);p.lineWidth=5
  for(let i=-3;i<6;i++){p.strokeStyle='rgba(96,70,40,.75)';p.beginPath();p.moveTo(-2,i*21.33+4);p.lineTo(34,i*21.33+25.33);p.stroke();p.strokeStyle='rgba(255,250,235,.6)';p.beginPath();p.moveTo(-2,i*21.33+13);p.lineTo(34,i*21.33+34.33);p.stroke()}
  twist=new T.CanvasTexture(c);twist.wrapS=twist.wrapT=T.RepeatWrapping;twist.colorSpace=T.SRGBColorSpace;twist.anisotropy=4;twist.name='Rope'
  return twist
}
const a=new T.Vector3(), b=new T.Vector3(), side=new T.Vector3(), over=new T.Vector3(), way=new T.Vector3()
export class Cord {
  readonly mesh:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
  private readonly path:T.Vector3[]=[]
  constructor(private readonly radius=.022,private readonly steps=36,colour:T.ColorRepresentation=0xffffff,steel=false) {
    const n=steps+1, ring=7, g=new T.BufferGeometry(), index:number[]=[]
    for(const [name,size] of [['position',3],['normal',3],['uv',2]] as const){const t=new T.BufferAttribute(new Float32Array(n*ring*size),size);t.setUsage(T.DynamicDrawUsage);g.setAttribute(name,t)}
    for(let i=0;i<steps;i++)for(let k=0;k<ring-1;k++){const p=i*ring+k;index.push(p,p+1,p+ring,p+1,p+ring+1,p+ring)}
    g.setIndex(index)
    const m=new T.MeshStandardMaterial(steel?{color:colour,metalness:.85,roughness:.4}:{color:colour,roughness:.9,map:strands()??null});m.name=steel?'Cable':'Rope'
    this.mesh=new T.Mesh(g,m);this.mesh.name=m.name;this.mesh.frustumCulled=false;this.mesh.castShadow=true
    for(let i=0;i<n;i++)this.path.push(new T.Vector3())
  }
  /** Through these places. slack is how far each free length hangs through, in metres. */
  through(places:readonly T.Vector3[],slack=0) {
    const {path,steps}=this
    let whole=0
    for(let i=1;i<places.length;i++)whole+=places[i].distanceTo(places[i-1])
    if(whole<1e-4)return
    let leg=1, before=0, long=places[1].distanceTo(places[0])
    for(let i=0;i<=steps;i++) {
      const s=whole*i/steps
      while(s>before+long+1e-6&&leg<places.length-1){before+=long;leg++;long=places[leg].distanceTo(places[leg-1])}
      const u=long>1e-5?Math.min(1,Math.max(0,(s-before)/long)):0
      path[i].lerpVectors(places[leg-1],places[leg],u);path[i].y-=slack*4*u*(1-u)*Math.min(1,long/4)
    }
    this.draw(whole)
  }
  /** Over whatever path a function gives, u from 0 to 1. */
  along(f:(u:number,out:T.Vector3)=>void) {
    let whole=0
    this.path.forEach((p,i)=>{f(i/this.steps,p);if(i)whole+=p.distanceTo(this.path[i-1])})
    this.draw(whole)
  }
  private draw(whole:number) {
    const {path,steps,radius,mesh}=this, g=mesh.geometry, p=g.getAttribute('position') as T.BufferAttribute, n=g.getAttribute('normal') as T.BufferAttribute, uv=g.getAttribute('uv') as T.BufferAttribute, ring=7
    side.set(1,0,0)
    let gone=0
    for(let i=0;i<=steps;i++) {
      a.copy(path[Math.max(0,i-1)]);b.copy(path[Math.min(steps,i+1)]);way.subVectors(b,a);if(way.lengthSq()<1e-9)way.set(0,1,0);way.normalize()
      side.addScaledVector(way,-side.dot(way));if(side.lengthSq()<1e-4)side.set(0,0,1).addScaledVector(way,-way.z);side.normalize();over.crossVectors(way,side)
      if(i)gone+=path[i].distanceTo(path[i-1])
      for(let k=0;k<ring;k++) {
        const f=k/(ring-1)*2*Math.PI, c=Math.cos(f), s=Math.sin(f), x=side.x*c+over.x*s, y=side.y*c+over.y*s, z=side.z*c+over.z*s, j=i*ring+k
        n.setXYZ(j,x,y,z);p.setXYZ(j,path[i].x+x*radius,path[i].y+y*radius,path[i].z+z*radius);uv.setXY(j,k/(ring-1),gone/(radius*12))
      }
    }
    void whole
    p.needsUpdate=n.needsUpdate=uv.needsUpdate=true
  }
  dispose() {this.mesh.geometry.dispose();this.mesh.material.dispose()}
}
