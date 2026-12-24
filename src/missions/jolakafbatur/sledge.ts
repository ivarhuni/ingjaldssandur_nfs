import * as T from 'three'
import { empty, Make, paints, type Stuff } from '../../sub-make'
import type { Gift } from './gifts'

// The sledge the three parcels stand on, all the way from Brekka to the door.
// Wood on two steel runners, a drawbar, and rope over the parcels. The front is
// at -z, the ground under the runners at y 0.

/** Where each parcel stands: red in front, gold behind, green on top of gold. */
const deck=.235, stands=[[0,deck,-.36],[0,deck+.402,.19],[0,deck,.19]] as const
/** Metres from its middle to the end of its drawbar. */
export const drawbar=1.42

export class Sledge {
  readonly root=empty('Sledge')
  readonly ropes:T.Mesh
  private readonly bar=empty('Drawbar',this.root,0,.16,-.62)
  constructor(of:Stuff,private readonly gifts:readonly Gift[]) {
    const m=new Make(of), wood={tint:0xb27a42,finish:'wood'} as const, dark={tint:0x7a4e2a,finish:'wood'} as const, steel={tint:paints.steel,finish:'steel'} as const
    for(let i=0;i<9;i++)m.box([.80,.026,.128],[0,deck-.013,-.55+i*.1395],i%2?wood:{...wood,tint:0xa46d38},.008)
    for(const s of [-1,1]) {
      m.box([.045,.05,1.24],[s*.33,deck-.05,.005],dark,.01)
      // The runner bends up in front.
      m.pipe(.021,[[s*.33,.022,.70],[s*.33,.020,.2],[s*.33,.020,-.45],[s*.33,.045,-.66],[s*.33,.13,-.80],[s*.33,.225,-.80],[s*.33,.255,-.70]],{tint:paints.red,finish:'paint'},false,10)
      m.box([.030,.010,1.12],[s*.33,.006,.12],steel,.003)
      for(const z of [-.44,.0,.44])m.bar(.018,[s*.33,.03,z],[s*.33,deck-.03,z],dark,.018,10)
      m.box([.03,.05,1.24],[s*.405,deck+.012,.005],{tint:paints.red,finish:'paint'},.01)
    }
    m.bar(.018,[-.33,.235,-.72],[.33,.235,-.72],dark,.018,10)
    m.done('Sledge',this.root)
    const b=new Make(of);b.bar(.016,[-.20,0,0],[0,0,-(drawbar-.62)],steel,.016,10).bar(.016,[.20,0,0],[0,0,-(drawbar-.62)],steel,.016,10).ring(.035,.010,[0,0,-(drawbar-.62)],{...steel,turn:[Math.PI/2,0,0]},18);b.done('Drawbar',this.bar)
    const r=new Make(of), rope={tint:0xe9dcbc,finish:'cloth'} as const, over=(z:number,points:readonly (readonly [number,number])[])=>{for(let i=1;i<points.length;i++) {const a=points[i-1], c=points[i];r.bar(.0085,[a[0],a[1],z],[c[0],c[1],z],rope,.0085,7).ball(.0085,[c[0],c[1],z],rope,7)}}
    const rail=deck+.03, a=deck+.412, c=deck+.815
    for(const z of [-.49,-.23])over(z,[[-.415,rail],[-.262,a],[.262,a],[.415,rail]])
    for(const z of [.035,.345])over(z,[[-.415,rail],[-.382,a],[-.222,c],[.222,c],[.382,a],[.415,rail]])
    this.ropes=r.done('Rope',this.root)
  }
  /** All three on it, tied down. */
  load() {
    this.gifts.forEach((g,i)=>{this.root.add(g.root);const [x,y,z]=stands[i];g.root.position.set(x,y,z);g.root.rotation.set(0,0,0);g.root.scale.setScalar(1);g.root.visible=true;g.whole();g.press(0)})
    this.ropes.visible=true;this.hitched(true)
  }
  hitched(on:boolean) {this.bar.visible=on}
}
