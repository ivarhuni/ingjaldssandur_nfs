import * as T from 'three'
import { featureAnchor } from './course-cards'
import { terrainFor } from './terrain-height'
import type { DriftKite } from './drift-kite'
import type { Track } from './types'

const ink=0x132445, cream=0xfff6cd, gold=0xffb417, red=0xfa3039, lagoon=0x00cbd4
type Point=[number,number,number]

// Sew the canopy across a shallow bow. The leading edge, coloured gores
// and the double hem all follow the same swept spars.
function canopy() {
  const positions:number[]=[],colours:number[]=[]
  const colour=new T.Color()
  const face=(hex:number,a:Point,b:Point,c:Point,shade=1)=>{
    positions.push(...a,...b,...c)
    colour.setHex(hex).multiplyScalar(shade)
    for(let n=0;n<3;n++)colours.push(colour.r,colour.g,colour.b)
  }
  for(const side of [-1,1]) {
    const ribs=[
      [0,3.42,-1.94,.57],[.45,2.54,-1.07,.14],[.76,.79,-1.68,.47],[1,-1.84,-2.48,0],
    ]
    const seam=(i:number,t:number):Point=>{
      const [u,top,low,bow]=ribs[i]
      return [side*4.4*u,top+(low-top)*t,bow+.29*Math.sin(t*Math.PI)]
    }
    const bands=[0,.055,.28,.44,.52,.72,.81,.95,1]
    const panels=[ink,red,gold,cream,ink,cream,lagoon,ink]
    for(let i=0;i<3;i++)for(let j=0;j<panels.length;j++) {
      const a=seam(i,bands[j]),b=seam(i+1,bands[j])
      const c=seam(i+1,bands[j+1]),d=seam(i,bands[j+1])
      const fold=i===0?side<0?1:.73:i===1?.88:1.12
      face(panels[j],a,b,c,fold)
      face(panels[j],a,c,d,fold*.9)
    }
    // The warm central lantern and two icy wing tips echo the valley fair.
    face(ink,[0,2.64,.97],[side*.88,.56,.89],[0,-1.32,.97])
    face(gold,[0,2.1,1],[side*.62,.54,.93],[0,-.83,1],side<0?1:.68)
    face(cream,[0,1.45,1.02],[side*.26,.53,.99],[0,-.32,1.02])
    face(cream,[side*3.34,.79,.49],[side*4.4,-1.84,.04],[side*3.34,.43,.65])
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colours,3))
  return g
}

const spans=12
// One streaming batch for two ribbons, a bowed flying line and the Y
// bridle. Each quadrilateral has its own colours and a fixed index.
function rigging() {
  const colours:number[]=[],indices:number[]=[]
  const colour=new T.Color()
  function strip(hex:number) {
    const i=colours.length/3
    colour.setHex(hex)
    for(let j=0;j<4;j++)colours.push(colour.r,colour.g,colour.b)
    indices.push(i,i+1,i+2,i+2,i+1,i+3)
  }
  for(let i=0;i<spans+2;i++)strip(0xd8ae69)
  for(let k=0;k<2;k++)for(let i=0;i<spans;i++) {
    strip(i===3||i===8?cream:k?lagoon:red)
    strip(i===3||i===8?gold:k?0x027fae:0xba154e)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(new Float32Array(colours.length),3).setUsage(T.DynamicDrawUsage))
  g.setAttribute('color',new T.Float32BufferAttribute(colours,3))
  g.setIndex(indices)
  return g
}

// The sail shows on the approach to the drift bend and moors just past it.
const from=featureAnchor('hals.kite','kite.start'),to=featureAnchor('hals.kite','kite.end')

export class DriftKiteArt {
  readonly root=new T.Group()
  private readonly cloth=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false})
  private readonly sail=new T.Mesh(canopy(),this.cloth)
  private readonly rig=new T.Mesh(rigging(),this.cloth)
  private readonly anchor=new T.Vector3(14,0,7)
  private readonly knot=new T.Vector3()
  private readonly a=new T.Vector3()
  private readonly b=new T.Vector3()
  private readonly length:number

  constructor(parent:T.Group|T.Scene,track:Track) {
    this.length=track.length
    this.root.name='Háls · valley kite'
    this.sail.name='Delta sail'
    this.rig.name='Tether and streamers'
    const {position,right}=track.at(to+30)
    this.root.position.copy(position).addScaledVector(right,-40)
    // Face the midpoint of the bend. The camera moves around the sail.
    this.root.rotation.y=-.64
    const peg=this.anchor.clone().applyQuaternion(this.root.quaternion).add(this.root.position)
    this.anchor.y=terrainFor(track).height(peg.x,peg.z)-this.root.position.y-.25
    this.rig.geometry.boundingSphere=new T.Sphere(new T.Vector3(4,12,3),18)
    this.root.add(this.sail,this.rig)
    this.root.visible=false
    parent.add(this.root)
  }

  update(_camera:T.Camera,distance:number,kite:DriftKite|undefined,motion:boolean) {
    const at=distance%this.length
    this.root.visible=!!kite && at>=from-130 && at<to+50
    if(!this.root.visible || !kite)return
    const beat=motion?at*.11:0
    const lift=motion?kite.lift:0,bank=motion?kite.bank:0
    const sweep=bank*(.54+.12*kite.tier)
    this.sail.position.set(.43*Math.sin(beat)-2.9*sweep,14+6*lift+.23*Math.sin(beat*.72),0)
    this.sail.rotation.set(-.21-.12*lift,.11*Math.sin(.85*beat)+.19*sweep,
      -.07+.09*Math.sin(beat)+sweep,'ZXY')
    this.sail.updateMatrix()
    this.cloth.color.setScalar(.86+.46*kite.lift+(1+.18*kite.tier)*kite.bank)
    this.drawLines(beat,sweep)
  }

  private drawLines(beat:number,sweep:number) {
    const pos=this.rig.geometry.getAttribute('position')
    const {a,b,knot,anchor}=this
    let n=0
    knot.set(0,-.46,2.3).applyMatrix4(this.sail.matrix)
    a.copy(anchor)
    for(let i=1;i<=spans+2;i++) {
      if(i<=spans) {
        const t=i/spans
        b.lerpVectors(anchor,knot,t)
        b.y-=4*t*(1-t)*(.72-.44*sweep)
      } else {
        a.copy(knot)
        b.set(i===spans+1?-1.98:1.98,.35,.43).applyMatrix4(this.sail.matrix)
      }
      const w=i<=spans?.052:.036
      pos.setXYZ(n++,a.x-w,a.y,a.z)
      pos.setXYZ(n++,a.x+w,a.y,a.z)
      pos.setXYZ(n++,b.x-w,b.y,b.z)
      pos.setXYZ(n++,b.x+w,b.y,b.z)
      a.copy(b)
    }
    // Let the two cloth ends lag behind the banking sail. Taper the
    // streaming folds and pin their roots to the outer ribs on every pose.
    for(let side=-1;side<=1;side+=2) {
      a.set(side*3.344,-1.68,.47).applyMatrix4(this.sail.matrix)
      for(let i=1;i<=spans;i++) {
        const t=i/spans
        b.set(side*3.344,-1.68,.47).applyMatrix4(this.sail.matrix)
        b.x+=t*(1.1+1.9*sweep+.64*Math.sin(beat-5*t+side))
        b.z+=t*(.68*Math.cos(beat-4*t+side)-1.2)
        b.y-=t*(3.7-.86*sweep+.25*side)
        const w=.29-.15*t
        for(let fold=-1;fold<=1;fold+=2) {
          pos.setXYZ(n++,a.x,a.y,a.z+.12)
          pos.setXYZ(n++,a.x+fold*(w+.15/spans),a.y,a.z)
          pos.setXYZ(n++,b.x,b.y,b.z+.12)
          pos.setXYZ(n++,b.x+fold*w,b.y,b.z)
        }
        a.copy(b)
      }
    }
    pos.needsUpdate=true
  }

  dispose() {
    this.root.removeFromParent()
    this.sail.geometry.dispose()
    this.rig.geometry.dispose()
    this.cloth.dispose()
  }
}
