import type { Kit } from './index'

export function shockwave(k:Kit) {
  const { ink, steel, blue, cyan, white, trim, lemon } = k
  const bridge=k.unit('bridge')
  const y=.62
  const section=(start:number,end:number)=>{
    // A flattened sill below the view through the horn. The inner wall is
    // wider at the foot so even the rival's wheels show at racing speed.
    const profile=[
      [.38,-.208,ink],[.49,-.221,cyan],[.52,-.184,ink],[.52,.145,blue],
      [.52,.189,ink],[.478,.22,steel],[.417,.22,cyan],[.38,.208,ink],[.38,-.208,blue],
    ]
    const point=(i:number,j:number):[number,number,number]=>{
      const [r,z]=profile[j], a=i*Math.PI/12
      let h=y+r*Math.sin(a)
      if (Math.sin(a)<-.49) h=Math.min(h,.119-(r-.38)*.71)
      return [r*Math.cos(a),h,z]
    }
    for (let i=start;i<end;i++) for (let j=1;j<profile.length;j++) {
      k.face(profile[j][2],point(i,j-1),point(i+1,j-1),point(i+1,j),point(i,j))
    }
  }
  k.part('Open resonator',bridge,()=>{
    section(22,38)
    for (const s of [-1,1]) k.box(ink,[s*.382,.051,0],[.149,.102,.425])
  },0,0,0)
  k.anchors.sill=k.part('Emitter',bridge,()=>{
    section(14,22)
    k.box(ink,[0,.046,0],[.887,.092,.418])
    k.turn([0,.072,0],'z',10,[
      [-.226,0],[-.228,.071,lemon],[-.223,.085,trim],[.223,.085,ink],[.23,.064,lemon],[.233,0,white],
    ])
  },0,0,0)
  const arcs=k.part('Pressure arcs',bridge,()=>{
    // Broken propagation arcs, wider at the ends than at the waist.
    for (const s of [-1,1]) for (const r of [.65,.824]) {
      const point = (i:number, radius:number, z:number):[number,number,number] => {
        const a=(i-3)*.196
        return [s*Math.cos(a)*radius,Math.sin(a)*radius,z]
      }
      for (let i=0;i<6;i++) {
        const a=s>0?i:i+1, b=s>0?i+1:i
        const p = (j:number) => r+.071+Math.abs(j-3)*.01
        for (const z of [-.085,.085]) {
          const from=z>0?a:b, to=z>0?b:a
          k.face(cyan,point(from,r,z),point(from,p(from),z),point(to,p(to),z),point(to,r,z))
        }
        k.face(ink,point(a,p(a),-.085),point(b,p(b),-.085),point(b,p(b),.085),point(a,p(a),.085))
        k.face(blue,point(b,r,-.085),point(a,r,-.085),point(a,r,.085),point(b,r,.085))
      }
      for (const i of [0,6]) {
        const dz=(i===0?s:-s)*.085
        k.face(white,point(i,r,-dz),point(i,r+.101,-dz),point(i,r+.101,dz),point(i,r,dz))
      }
    }
  },0,y,0)
  // An area burst has an origin, without a forward-facing socket.
  k.mark(bridge,'emitter',0,.072,0)
  k.animate=(seconds,fire=0)=>{
    arcs.scale.setScalar(1.06+.06*Math.sin(3*Math.PI*seconds)+.22*fire)
  }
}
