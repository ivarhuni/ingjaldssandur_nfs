import { fastNormals } from './fast-normals'
import * as T from 'three'
import { featureAnchor } from './course-cards'
import { Craft, coral, gold, rose, sea, snow, type Festival } from './race-festival-kit'

// A folded silk hörpudiskur, skimming along the sea bank at the second ford.
// One surface per pleat, with both the pale scalloped hem and raised gold
// seams sewn into the same mesh. The open silhouette is also the still pose.
export function skippingShell(fair:Festival) {
  const parts=new Craft()
  const span=1.15, ribs=7, bank=fair.track.width/2+9
  const hems=[0,.14,.34,.62,.72,.78,.87,.93,1]
  for(let rib=0;rib<ribs;rib++) {
    const sail=new T.PlaneGeometry(1,1,8,8)
    const position=sail.getAttribute('position')
    for(let i=0;i<position.count;i++) {
      const t=i%9/8, u=hems[Math.floor(i/9)]
      const a=((rib+t)/ribs*2-1)*span
      const ridge=Math.sin(t*Math.PI)
      const radius=.24+u*(3.45+.26*ridge-.5*a*a)
      position.setXYZ(i,radius*Math.sin(a),radius*Math.cos(a),u*(.12+.37*ridge)+.28*Math.sin(u*Math.PI))
    }
    fastNormals(sail)
    const silk=parts.add(coral,sail)
    const paint=sail.getAttribute('color'), color=new T.Color()
    for(let i=0;i<position.count;i++) {
      const row=Math.floor(i/9), seam=i%9===0||i%9===8
      const rim=row>=7
      color.setHex(rim?snow:seam||row===4?gold:row<2?0xba2350:rib%2?rose:coral)
      const light=rim?.72:seam?.63:.39
      silk.setXYZ(i,color.r*light,color.g*light,color.b*light)
      color.multiplyScalar(.78+.32*Math.sin(i%9/8*Math.PI))
      paint.setXYZ(i,color.r,color.g,color.b)
    }
  }
  for(const side of [-1,1]) {
    parts.shine(sea,.44)
    parts.cloth(sea,12,(t,s)=>[
      side*(.14+.36*t+.58*t*t+.29*Math.sin(6*t))+s*(.15-.1*t),
      .06-1.95*t,-.07-.2*t-.26*Math.sin(7*t)
    ],.45)
    parts.shine(gold,.52)
    parts.puff(gold,[side*.42,.07,.08],[.61,.23,.17],side*.32,8)
  }
  parts.shine(snow,.84)
  parts.puff(snow,[0,.19,.32],[.37,.37,.32],0,12)
  const home=featureAnchor('saebol.shell','shell.kite')
  const kite=fair.place('Sæbólsvík · hörpudiskur',home,bank,3)
  const mesh=fair.mount(kite,parts,'Seven silk ribs and pearl')
  const g=mesh.geometry, pos=g.attributes.position
  // Fold towards the hinge around the pearl. Leave the bead and ribbons
  // alone. A single relative morph shares the festival's lighting and clock.
  const fold=new T.BufferAttribute(new Float32Array(3*pos.count),3)
  for(let i=0;i<ribs*81;i++) {
    const x=pos.getX(i), y=pos.getY(i)
    const angle=Math.atan2(x,y)*.48, r=Math.hypot(x,y)
    fold.setXYZ(i,r*Math.sin(angle)-x,r*Math.cos(angle)-y,.09*Math.abs(x))
  }
  g.morphTargetsRelative=true
  g.morphAttributes.position=[fold]
  mesh.updateMorphTargets()
  g.computeBoundingSphere()
  g.boundingSphere!.radius+=1.2

  const frame=fair.track.at(home)
  fair.animate(home-16,(seconds,_,distance)=>{
    // Never integrate time or carry state between cameras. The next split
    // view, a retry, and a slow driver all get the same three skips.
    const travel=T.MathUtils.clamp(distance-(home-68),0,78)
    const hop=travel%26/26
    const arc=4*hop*(1-hop)
    const gathered=T.MathUtils.smootherstep(distance,home-120,home-68)*
      (1-T.MathUtils.smootherstep(distance,home-15,home+8))
    // Cover only 39 m while the driver gains 78 m. The last open fan
    // grows in view and passes the window before the next set of prizes.
    const {position,right}=fair.track.at(home+travel*.5,frame)
    kite.position.copy(position).addScaledVector(right,bank)
    kite.position.y+=2.66+arc*(1.58+travel*.008)+.14*Math.sin(seconds*1.6)
    kite.rotation.set(-.09+.21*arc,Math.atan2(-right.z,right.x)-.42,
      .12*Math.sin(seconds*1.7)+.26*Math.sin(travel*Math.PI/26),'YXZ')
    mesh.morphTargetInfluences![0]=gathered*(1-.82*arc)
  })
}
