import * as T from 'three'
import { Glows, neon } from './cutscenes/night-lights'
import type { Festival } from './race-festival-kit'

// A running line of lamps just outside the shoulders. Every thirty-second
// pair grows into a gateway over the road. The helix follows the local
// tangent, even on a hairpin, and leaves room for a tractor cab.
export function neonDress(fair:Festival,ground:(x:number,z:number)=>number) {
  const {track}=fair, count=32*Math.max(2,Math.round(track.length/580))
  const lights=new Glows(count*2+count/32*13,'Neonnóttin · bulbs')
  const lamps=new T.InstancedMesh(new T.CylinderGeometry(.054,.062,1,6),
    new T.MeshBasicMaterial({toneMapped:false}),count*2+count/32*14)
  const colours=[neon.brekka,neon.strip,neon.hraun,neon.hall,neon.astun,neon.saebol]
  const up=new T.Vector3(0,1,0),q=new T.Quaternion(),size=new T.Vector3(),matrix=new T.Matrix4()
  let used=0
  function tube(a:T.Vector3,b:T.Vector3,colour:number) {
    const d=b.clone().sub(a)
    size.set(1,d.length(),1)
    q.setFromUnitVectors(up,d.normalize())
    lamps.setMatrixAt(used,matrix.compose(a.clone().lerp(b,.5),q,size))
    lamps.setColorAt(used++,new T.Color(colour))
  }
  for(let i=0;i<count;i++){
    const station=track.length*i/count
    const {position,right,forward}=track.at(station)
    const colour=colours[Math.floor(i/32)%colours.length]
    const width=track.width/2+2.7,gate=i%32===0
    const tips=[-1,1].map(side=>{
      const p=position.clone().addScaledVector(right,side*width)
      p.y=ground(p.x,p.z)
      const tip=p.clone()
      tip.y=gate?Math.max(position.y+5.2,p.y+1):p.y+.88
      tube(p,tip,colour)
      lights.add(colour,gate?1.7:.86,.0022,tip.x,tip.y,tip.z,.91)
      return tip
    })
    if(!gate)continue
    let last=tips[0]
    const start=i*2+2+13*(i/32)
    for(let j=1;j<=14;j++){
      const angle=j/14*Math.PI
      const point=tips[0].clone().lerp(tips[1],j/14)
      point.y+=2.3*Math.sin(angle)
      point.addScaledVector(forward,1.55*Math.sin(2*angle))
      tube(last,point,colour)
      if(j!==14)lights.add(neon.warm,1.12,.003,point.x,point.y,point.z)
      last=point
    }
    fair.animate(station,(t,approach)=>{
      for(let j=0;j<13;j++)lights.dim(start+j,.7+approach*.7*(1+Math.cos(t*7-j*.59)))
    })
  }
  lamps.name='Neonnóttin · gate glass'
  lamps.count=used
  fair.root.add(lamps,lights.mesh)
}
