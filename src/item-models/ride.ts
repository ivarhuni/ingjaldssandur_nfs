import type { Kit } from './index'

export function ride(k:Kit) {
  const { ink, trim, lemon, white, red, steel, cyan, blue } = k
  const left=k.unit('left'), under=k.unit('underbody')
  const saddle=k.mark(under,'saddle',0,1.48,0)
  under.position.y=-saddle.position.y
  k.part('Ride cradle',left,()=>{
    k.foot()
    k.box(steel,[0,.181,0],[.38,.171,.51])
  },0,0,0)
  const y=.752
  k.part('Saddle',under,()=>{
    for (const s of [-1,1]) {
      k.box(steel,[s*.34,1.326,-.12],[.20,.224,1.42],s*.33)
      k.box(trim,[s*.34,1.367,-.12],[.213,.122,1.45],s*.33)
    }
    k.box(ink,[0,1.435,0],[1.84,.09,2.94])
    // The wide wings deploy only once the hull is below the floor.
    for (const a of [.147,Math.PI-.147]) k.fin([0,y,-.465],a,.439,1.304,1.714,.15,red)
  },0,0,0)
  const hull=k.part('Sunburst express',k.root,()=>{
    k.turn([0,y,0],'z',16,[
      [-2.674,0],[-2.569,.142,lemon],[-2.238,.366,red],[-1.901,.514,red],
      [-1.8,.538,ink],[-1.681,.571,white],[-1.42,.605,trim],[-.38,.619,trim],
      [-.25,.622,white],[-.161,.623,ink],[.289,.609,red],[.529,.557,ink],
      [.659,.471,steel],[.764,.469,ink],[1.016,.591,red],[1.109,.591,ink],
      [1.145,.497,trim],[1.05,.452,ink],[.994,.337,red],[1.002,.243,lemon],[1.012,0,white],
    ])
    for (const a of [70*Math.PI/180,110*Math.PI/180]) {
      k.fin([0,y,-.465],a,.439,.71,1.714,.115,red)
    }
    for (let i=0;i<10;i++) {
      const a=i*Math.PI/5
      k.box(white,[.54*Math.cos(a),y+.54*Math.sin(a),1.13],[.081,.092,.04],a)
    }
    // The glazed porthole is repeated on either side of the trim body.
    for (const s of [-1,1]) {
      const side= (i:number,r:number,x:number):[number,number,number] =>
        [s*x,y+Math.sin(i*Math.PI/5)*r,-1.061+s*Math.cos(i*Math.PI/5)*r]
      for (let i=0;i<10;i++) {
        k.face(ink,side(i,.258,.499),side(i,.258,.639),side(i+1,.258,.639),side(i+1,.258,.499))
        k.face(white,side(i+1,.258,.639),side(i,.258,.639),side(i,.195,.651),side(i+1,.195,.651))
        k.face(i<5 ? cyan : blue,side(i+1,.195,.651),side(i,.195,.651),side(0,0,.721))
      }
    }
  },0,0,0)
  k.mark(hull,'exhaust',0,y,1.145)
  // A single casting follows the active datum. No reparenting on fire.
  k.animate=(seconds,fire=0)=>{
    const flying=fire>0
    left.visible=!flying
    under.visible=flying
    hull.position.copy(flying ? under.position : left.position)
    hull.rotation.x=flying ? 0 : Math.PI/15
    hull.scale.setScalar(flying ? 1 : .45*left.scale.x)
    if (flying) hull.position.z+=.018*Math.sin(seconds*29)
    else hull.position.y+=(.125+.014*Math.sin(seconds*3))*left.scale.x
  }
  k.animate(0)
}
