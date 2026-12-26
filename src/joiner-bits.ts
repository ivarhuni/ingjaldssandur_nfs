import * as T from 'three'
import { fastNormals } from './fast-normals'
import { dice } from './missions/kassabill/kit'
import type { Board } from './joiner-wood'

// What lies about where somebody builds: nails, sawdust, and boards that nobody
// holds. Each kind is one draw.
//
//   const nails=new Nails(40); root.add(nails.mesh)
//   const n=nails.add(at,way,.15)          // at: where its head ends up, way: out of the wood
//   n.depth=1; nails.show(n)               // 0 stands out, 1 is home
//   const heap=new SawHeap(); root.add(heap.mesh); heap.grow(litres)
//   const loose=new LooseBoards((x,z)=>floor,(board,hard)=>noise.board(board.size.x,hard))
//   loose.drop(board); loose.update(dt)    // it falls, turns on its corner and lies flat

const m4=new T.Matrix4(), up=new T.Vector3(0,1,0), v=new T.Vector3(), w=new T.Vector3(), q=new T.Quaternion(), q2=new T.Quaternion(), none=new T.Matrix4().makeScale(0,0,0)

export interface Nail {readonly at:T.Vector3, readonly way:T.Vector3, depth:number, lean:number, side:number, size:number}
/** Nails: at is where the head ends up, way points out of the wood. */
export class Nails {
  readonly mesh:T.InstancedMesh
  readonly list:Nail[]=[]
  /** Round a nail that is home the hammer has left its mark in the wood. */
  private readonly dents:T.InstancedMesh
  constructor(readonly room=160) {
    const g=new T.LatheGeometry([[0,-1],[.030,-.93],[.045,-.80],[.045,-.05],[.15,-.045],[.165,-.02],[.16,.006],[.10,.022],[0,.026]].map(([x,y])=>new T.Vector2(x,y)),14)
    const m=new T.MeshStandardMaterial({color:0xb9c2c8,metalness:.92,roughness:.32});m.name='Nail'
    this.mesh=new T.InstancedMesh(g,m,room);this.mesh.name='Nails';this.mesh.count=0;this.mesh.frustumCulled=false;this.mesh.castShadow=true
    const d=new T.CircleGeometry(.36,20).rotateX(-Math.PI/2), c=new Float32Array(4*d.getAttribute('position').count)
    // A press in the wood, deepest beside the head, with the light side away from the sun left to the wood itself.
    for(let i=0;i<c.length;i+=4)c.set([.16,.085,.035,i?0:.62],i)
    d.setAttribute('color',new T.BufferAttribute(c,4))
    this.dents=new T.InstancedMesh(d,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}),room)
    this.dents.name='Dents';this.dents.count=0;this.dents.frustumCulled=false;this.mesh.add(this.dents)
  }
  add(at:T.Vector3,way:T.Vector3,size=.12) {const n:Nail={at:at.clone(),way:way.clone().normalize(),depth:.12,lean:0,side:Math.random()*6.28,size};this.list.push(n);this.show(n);return n}
  show(n:Nail,at=n.at,way=n.way) {
    const i=this.list.indexOf(n)
    if(i<0||i>=this.room)return
    this.mesh.count=Math.max(this.mesh.count,i+1)
    q.setFromUnitVectors(up,way)
    if(n.lean)q.multiply(q2.setFromAxisAngle(w.set(Math.cos(n.side),0,Math.sin(n.side)),n.lean))
    v.copy(at).addScaledVector(way,(1-n.depth)*n.size*.95)
    this.mesh.setMatrixAt(i,m4.compose(v,q,w.setScalar(n.size)));this.mesh.instanceMatrix.needsUpdate=true
    this.dents.count=this.mesh.count
    this.dents.setMatrixAt(i,m4.compose(v.copy(at).addScaledVector(way,.0015),q.setFromUnitVectors(up,way),w.setScalar(n.depth>.98?n.size:0)));this.dents.instanceMatrix.needsUpdate=true
  }
  clear() {this.list.length=0;for(let i=0;i<this.mesh.count;i++)this.mesh.setMatrixAt(i,none);this.mesh.count=this.dents.count=0;this.mesh.instanceMatrix.needsUpdate=true}
  dispose() {this.mesh.geometry.dispose();(this.mesh.material as T.Material).dispose();this.mesh.dispose();this.dents.geometry.dispose();(this.dents.material as T.Material).dispose();this.dents.dispose()}
}

/** A heap of sawdust that grows with every stroke. */
export class SawHeap {
  readonly mesh:T.Mesh
  private much=0
  constructor() {
    // A cone as loose sawdust lies: round at the top, thin and ragged at the edge, and no seam in it.
    const rings=13, round=44, roll=dice(5), at=[0,1,0], tint=[1,1,1], index:number[]=[], top=Math.sqrt(1.035)-Math.sqrt(.035)
    for(let k=1;k<=rings;k++)for(let i=0;i<round;i++) {
      const r=k/rings, a=i/round*Math.PI*2, rim=1+.07*Math.sin(a*2+.6)+.045*Math.sin(a*5+2)+(k===rings?.10*(roll()-.5):0)
      const lies=(Math.sqrt(1.035)-Math.sqrt(r*r+.035))/top, soft=.045*Math.sin(a*3+r*5)*r*(1-r)*2+.022*(roll()-.5)*(1-r*.5)
      const grain=.90+.16*roll()
      at.push(r*rim*Math.cos(a),k===rings?-.03:lies+soft,r*rim*Math.sin(a));tint.push(grain,grain*(.985+.03*roll()),grain*.97)
      const j=(i+1)%round, p=1+(k-1)*round
      if(k===1)index.push(0,p+j,p+i);else index.push(p-round+i,p-round+j,p+i,p-round+j,p+j,p+i)
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(at,3));g.setAttribute('color',new T.Float32BufferAttribute(tint,3));g.setIndex(index)
    fastNormals(g)
    const m=new T.MeshStandardMaterial({color:0xe2bd84,roughness:.95,vertexColors:true});m.name='Sawdust'
    this.mesh=new T.Mesh(g,m);this.mesh.name='Sawdust heap';this.mesh.castShadow=this.mesh.receiveShadow=true;this.mesh.scale.setScalar(.001)
  }
  grow(litres:number) {this.much+=litres;const r=.10*Math.cbrt(this.much);this.mesh.scale.set(r*1.6,r*.62,r*1.35)}
  dispose() {this.mesh.geometry.dispose();(this.mesh.material as T.Material).dispose()}
}

export interface Loose {readonly board:Board, readonly v:T.Vector3, readonly spin:T.Vector3, rest:number, bounces:number, alive:boolean, done?:(b:Board)=>void}
/** Boards that nobody holds: they turn over, land on a corner, clack, and lie flat in the end. */
export class LooseBoards {
  readonly list:Loose[]=[]
  constructor(private readonly floor:(x:number,z:number,y:number)=>number,private readonly heard:(b:Board,hard:number)=>void) {}
  drop(board:Board,vx=0,vy=0,vz=0,sx=0,sy=0,sz=0):Loose {const l:Loose={board,v:new T.Vector3(vx,vy,vz),spin:new T.Vector3(sx,sy,sz),rest:0,bounces:0,alive:true};this.list.push(l);return l}
  update(dt:number) {
    for(const l of this.list) {
      if(!l.alive)continue
      const b=l.board, n=dt>.02?3:2, h=dt/n
      for(let s=0;s<n;s++) {
        l.v.y-=9.81*h;b.at.addScaledVector(l.v,h)
        const a=l.spin.length();if(a>1e-4)b.turn.premultiply(q.setFromAxisAngle(v.copy(l.spin).divideScalar(a),a*h)).normalize()
        const floor=this.floor(b.at.x,b.at.z,b.at.y)
        // The lowest corner meets the ground first and the rest turns about it.
        let low=1e9, cx=0, cy=0, cz=0
        for(let k=0;k<8;k++) {v.set((k&1?.5:-.5)*b.size.x,(k&2?.5:-.5)*b.size.y,(k&4?.5:-.5)*b.size.z).applyQuaternion(b.turn);if(v.y<low){low=v.y;cx=v.x;cy=v.y;cz=v.z}}
        if(b.at.y+low<floor) {
          b.at.y=floor-low
          // The corner's own speed, and a blow that answers it.
          w.set(l.spin.y*cz-l.spin.z*cy,l.spin.z*cx-l.spin.x*cz,l.spin.x*cy-l.spin.y*cx).add(l.v)
          if(w.y<0) {
            const rx=cx, rz=cz, inertia=(b.size.x**2+b.size.y**2)/12+.004, k=1/(1+(rx*rx+rz*rz)/inertia), j=-(1.28)*w.y*k
            l.v.y+=j;l.spin.x-=rz*j/inertia;l.spin.z+=(rx*j)/inertia
            l.v.x-=w.x*.35*k;l.v.z-=w.z*.35*k
            if(w.y<-.7&&l.bounces<6){l.bounces++;this.heard(b,Math.min(1,-w.y*.16))}
          }
          l.spin.multiplyScalar(.86);l.v.x*=.93;l.v.z*=.93
          // Nearly still: it finds its broad side.
          if(l.v.lengthSq()<.5&&l.spin.lengthSq()<6) {
            l.rest+=h
            w.set(0,0,1).applyQuaternion(b.turn);const flat=w.y<0?-1:1
            if(b.size.y>b.size.z*1.2){q.setFromUnitVectors(w,v.set(0,flat,0));q2.identity().slerp(q,1-Math.exp(-h*9));b.turn.premultiply(q2)}
            else {w.set(1,0,0).applyQuaternion(b.turn);q.setFromUnitVectors(w,v.set(w.x,0,w.z).normalize());q2.identity().slerp(q,1-Math.exp(-h*9));b.turn.premultiply(q2)}
            l.spin.multiplyScalar(.9)
          } else l.rest=0
          if(l.rest>.8){l.alive=false;l.done?.(b);break}
        }
        if(b.at.y<floor-30)l.alive=false
      }
      b.moved()
    }
    for(let i=this.list.length-1;i>=0;i--)if(!this.list[i].alive)this.list.splice(i,1)
  }
}
