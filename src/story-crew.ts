import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {face} from './story-faces'
import {Figure,type Point} from './story-figure'
import {aronHead,FEATURES,HEAD,tiers} from './story-aron-head'

// Aron's face inside the junior helmet, as a share of his cab head.
const VISOR_FACE=.86

// Keep the same face silhouettes as the story close-ups. From the chase
// camera individual eyes and headset details cover only a few pixels.
class CockpitFigure extends Figure {
  constructor(material:T.Material,private readonly helmet:boolean) { super(material) }

  override add(tint:number,shape:T.BufferGeometry) {
    // The swept locks are already sculpted. Sample alternate
    // rings and facets without rebuilding the original curves or seams.
    if(shape instanceof T.TubeGeometry) {
      const {tubularSegments:m,radialSegments:n}=shape.parameters
      if(m%2===0 && n%2===0 && n>=8) {
        const indices:number[]=[]
        for(let j=0;j<m;j+=2)for(let i=0;i<n;i+=2){
          const a=j*(n+1)+i,b=a+2*(n+1)
          indices.push(a,b,a+2,b,b+2,a+2)
        }
        shape.setIndex(indices)
      }
    }
    return super.add(tint,shape)
  }

  override oval(tint:number,x:number,y:number,z:number,rx:number,ry:number,rz:number,tilt=0,steps=14) {
    const facets=this.helmet?(rx<1?5:8):(rx>8?16:10)
    return super.oval(tint,x,y,z,rx,ry,rz,tilt,Math.min(steps,facets))
  }

  override line(tint:number,r:number,...points:Point[]) {
    // At cabin scale the fine smile and forehead lines are much thinner
    // than a pixel. Keep their curves, with a simpler cross section.
    if(r>=.2)return super.line(tint,r,...points)
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
    this.add(tint,new T.TubeGeometry(curve,points.length*2,r,4))
  }
}

// Bake the close-up rig into one low-detail head at rest. Pilots add
// their headphones here. The trail driver wears a helmet instead. Aron's
// head is built at its native size on the cab tier, with his closed smile and open eyes.
// Both waves tuck away under the road crew's hard hats.
export function crewHead(material:T.Material,child:boolean,dress?:(f:Figure)=>void,hat?:'hardHat') {
  const source=new T.Group(),f=new CockpitFigure(material,!dress)
  if(child)aronHead(f,source,0,hat?tiers.hat:dress?tiers.L2:tiers.visor,['closed'])
  else face(f,source,0,hat)
  if(dress) {
    dress(f)
    f.joint(source,'Headphones')
  }
  source.updateMatrixWorld(true)
  const parts:T.BufferGeometry[]=[]
  const shown=(node:T.Object3D)=>{
    for(let n:T.Object3D|null=node;n;n=n.parent)if(!n.visible)return false
    return true
  }
  source.traverse(node=>{
    if(node instanceof T.Mesh && shown(node))parts.push(node.geometry.applyMatrix4(node.matrixWorld))
  })
  const head=mergeGeometries(parts)
  // The helmet's visor shows about 6.8 to 19 cm above the neck. Aron's
  // longer face is drawn a little smaller there, about its front, so both
  // his brows and his smile show through it.
  if(child && !dress) {
    const top=FEATURES.brow.y+.35, teeth=FEATURES.mouth.y-1, k=VISOR_FACE
    head.translate(0,-(top+teeth)/2,-HEAD.rz).scale(k,k,k).translate(0,12.95,HEAD.rz)
  }
  return head
}
