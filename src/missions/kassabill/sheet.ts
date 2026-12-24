import * as T from 'three'
import { fastNormals } from '../../fast-normals'
import { clamp, mix, smooth } from './course'
import { empty, Make } from './kit'
import type { Show } from './scene'

// One sheet off Una's line goes along, rolled up behind the chair, and over the
// river it becomes the great striped wing that carries them.

type State='line'|'rolled'|'wing'|'gone'
const nu=14, nv=12, count=(nu+1)*(nv+1)

export class Sheet {
  state:State='line'
  private readonly mesh:T.Mesh
  private readonly lines:T.Group
  private readonly place:Float32Array
  private readonly goal=new Float32Array(count*3)
  private t=0
  private open=0
  constructor(private readonly show:Show) {
    const g=new T.PlaneGeometry(2.6,2.4,nu,nv), colour=new Float32Array(count*3), white=new T.Color(0xfaf6ec), red=new T.Color(0xd8362f)
    for(let i=0;i<count;i++) {const c=Math.floor((i%(nu+1)+1)/2)%2?red:white;colour.set([c.r,c.g,c.b],3*i)}
    g.setAttribute('color',new T.BufferAttribute(colour,3))
    this.place=g.getAttribute('position').array as Float32Array
    this.mesh=new T.Mesh(g,show.shelf.get('cloth'))
    this.mesh.name='The sheet that goes along';this.mesh.castShadow=true;this.mesh.receiveShadow=true;this.mesh.frustumCulled=false
    show.model.body.add(this.mesh)
    this.lines=empty('Lines of the wing',show.model.body)
    const k=new Make(show.shelf)
    for(const s of [-1,1])for(const [x,z,to] of [[2,-.1,-.1],[2,1.3,.95],[1,-.35,-.1],[1,1.5,.95]] as const)k.bar('cloth',.009,[s*x,3.05+(x<1.5?.42:0),z],[s*.42,.72,to],0xf2e2b4,.009,5)
    k.done('Lines',this.lines,false)
    this.reset()
  }
  reset() {this.state='line';this.t=0;this.open=0;this.mesh.visible=this.lines.visible=false}
  /** 0 to 1: how far the wing is spread. */
  get spread() {return this.open}
  /** As he drives through the washing it hangs behind the chair, rolled up. */
  roll() {if(this.state==='line'){this.go('rolled');this.fresh=true}}
  private fresh=true
  private go(state:State) {this.state=state;this.t=0}

  /** near: the wing opens. */
  update(dt:number,flying:boolean,near:boolean) {
    const {show,mesh,goal}=this, {cart,model,noise,fx}=show
    if(this.state==='line')return
    this.t+=dt
    const t=show.t
    mesh.visible=true
    if(this.state==='rolled'&&near){this.go('wing');noise.play('sheet',1,{gap:0});show.cheer(1)}
    else if(this.state==='gone')this.open=Math.max(0,this.open-dt*2)
    else if(this.state==='wing'&&!flying&&!near&&!cart.air&&this.t>2) {this.go('gone');noise.play('cloth',.7);const p=model.root.position;for(let i=0;i<10;i++)fx.puff(p.x,p.y+2.6,p.z,(Math.random()-.5)*4,1,(Math.random()-.5)*4,.3,.6,0xffffff,.3)}
    this.open=clamp(this.open+(this.state==='wing'?dt*1.6:-dt*2),0,1)
    this.lines.visible=this.state==='wing'&&this.open>.5
    // Where every thread wants to be, and how fast it gets there.
    const quick=this.state==='wing'?7:12
    for(let i=0;i<count;i++) {
      const u=(i%(nu+1))/nu*2-1, v=Math.floor(i/(nu+1))/nv, o=3*i
      let x=0,y=0,z=0
      if(this.state!=='wing') {
        // A thick roll, tied on behind the chair.
        const a=v*Math.PI*4, r=.06+.035*v
        x=u*.42;y=.68+Math.sin(a)*r;z=1.56+Math.cos(a)*r
      } else {
        // The wing: an arch over the car, full of warm wind, nodding a little.
        const k=this.open, gap=u*2.35
        x=gap*k+u*.4*(1-k);y=mix(.7,3.62-.62*u*u+.2*Math.sin(v*Math.PI)*(1+.25*Math.sin(t*3))-.16*v+.05*Math.sin(t*7+u*4+v*5),k);z=mix(1.5,-.55+v*2.25,k)
        x+=.12*k*Math.sin(t*1.3)
      }
      goal[o]=x;goal[o+1]=y;goal[o+2]=z
    }
    const k=dt&&!this.fresh?1-Math.exp(-dt*quick):1, p=this.place
    this.fresh=false
    for(let i=0;i<p.length;i++)p[i]+=(goal[i]-p[i])*k
    mesh.geometry.getAttribute('position').needsUpdate=true
    fastNormals(mesh.geometry)
  }
}
