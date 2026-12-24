import * as T from 'three'
import { Herd } from '../../creatures/herd'
import { packOf } from '../../creatures/pack'
import { Beast, Rig, sheepWay } from '../../creatures/rig'
import { coatRow, sheepCoats } from '../../creatures/coats'
import { Cape } from './cape'
import { leaf, Make, redPaint, sky, sun } from './kit'
import type { Show } from './scene'

// A ram with great horns waits at the haystack from the first second, with a
// wreath of flowers round his neck, and looks at whoever comes down the hill.

export class Ram {
  private readonly herd?:Herd<Beast>
  private readonly wreath?:T.Group
  private readonly neck:number=0
  private readonly back:number=0
  private readonly cape?:Cape
  private t=0
  constructor(private readonly show:Show) {
    const pack=packOf('sheep')
    if(!pack)return
    const {course}=show, s=course.mark('finish',5.4), p=course.spot(s,-1.7), w=course.way(s)
    const herd=this.herd=new Herd<Beast>(pack,new Rig(pack,sheepWay),1,'the ram',pack.measure.tall), one=new Beast(p.x,p.z,Math.atan2(w.x,w.z)-.45,1.5,.37)
    one.coat=[...coatRow(sheepCoats.badger),2];one.yaw=Math.atan2(w.x,w.z)-.45
    herd.beasts.push(one)
    show.ctx.root.add(herd.root)
    this.neck=Math.max(0,pack.bone('nape'))
    // Fourteen flowers and some grass, tied round the neck the way the band of a leader sheep sits.
    const m=new Make(show.shelf), turn=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(0,.79,.61).normalize()), v0=new T.Vector3()
    for(let i=0;i<14;i++) {
      const a=i/14*Math.PI*2, q=v0.set(Math.cos(a)*.19,.03*Math.sin(i*2.6),Math.sin(a)*.205).applyQuaternion(turn), x=q.x, y=q.y+.752, z=q.z+.418
      m.ball('cloth',[.045,.045,.045],[x,y,z],[redPaint,0xfff3d9,sun,0xe0679a,sky][i%5]);m.ball('cloth',[.022,.022,.022],[x*1.12,y+.01,z+.02],sun);m.ball('cloth',[.05,.018,.03],[x*.98,y-.03,z],leaf,[i,i*2,0])
    }
    this.wreath=m.done('Wreath');this.wreath.matrixAutoUpdate=false
    show.ctx.root.add(this.wreath)
    this.back=Math.max(0,pack.bone('chest'))
    this.cape=new Cape(show.shelf);show.ctx.root.add(this.cape.mesh)
  }
  update(dt:number) {
    const {show,herd}=this
    if(!herd)return
    this.t+=dt
    const b=herd.beasts[0], p=show.model.root.position, blink=(this.t+3)%3.4
    b.chew=1;b.look=1;b.lookX=p.x;b.lookY=p.y+1.2;b.lookZ=p.z;b.perk=.9;b.alarm=0
    b.blink=blink<.16?Math.sin(Math.PI*blink/.16):0
    herd.update(dt,[show.eye],this.floor)
    if(this.cape){herd.bone(0,this.back,this.cape.mesh.matrix);this.cape.mesh.matrixWorldNeedsUpdate=true;this.cape.update(dt,0)}
    if(this.wreath){herd.bone(0,this.neck,this.wreath.matrix);this.wreath.matrixWorldNeedsUpdate=true}
  }
  /** On the run he stands on its mown stubble, not on the hill under it. */
  private readonly floor=(x:number,z:number)=>{
    const {course,ctx}=this.show, n=course.near(x,z,20)
    return n&&Math.abs(n.d)<course.edge(n.s)+.5?course.height(n.s,n.d):ctx.ground(x,z)
  }
  dispose() {this.herd?.dispose();this.cape?.dispose()}
}
