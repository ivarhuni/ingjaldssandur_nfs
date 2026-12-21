import * as T from 'three'
import type { SceneCue } from './scene-cues'
import { road624 } from './road-624'
import { Glows } from './cutscenes/night-lights'
import { Parts, pivot } from './story-machinery-parts'

export const pipeSong=[
  {cue:'pipe-long',at:4.16,height:2.76},
  {cue:'pipe-middle',at:5.34,height:2.05},
  {cue:'pipe-short',at:6.58,height:1.39},
] as const satisfies readonly (SceneCue&{height:number})[]

/** The tuning is fixed even if a child stops or backtracks between pipes. */
export class PipeSong {
  private next=0
  get complete(){return this.next===pipeSong.length}
  pass(index:number){
    if(index===this.next&&!this.complete)this.next++
    return pipeSong[index]?.cue
  }
}
const stations=[0,...pipeSong.map(p=>p.at),8]
// Let either pedal surge a little ahead between notes. The advance and
// its derivative return to zero at each iron post, keeping hum and impact
// together even for a child who lifts their foot for every bend.
export function pipeDistance(t:number,pedal=0){
  const stop=stations.findIndex(s=>s>t)
  if(stop<=0)return t>=8?0:(t-8)*4.8
  const start=stations[stop-1],duration=stations[stop]-start
  return (t-8)*4.8+pedal*.68*duration*Math.sin(Math.PI*(t-start)/duration)**2
}
export function windPipes(ground:(x:number,z:number)=>number){
  const root=new T.Group(),halo=new Glows(6)
  root.add(halo.mesh)
  const pipes=pipeSong.map(({at,height},i)=>{
    const road=road624.at(pipeDistance(at)),point=road.position.addScaledVector(road.right,-3.42)
    const group=pivot(root,'Pípa',point.x,ground(point.x,point.z),point.z),p=new Parts()
    p.bar(0x566578,.137,[0,-.3,0],[0,height,0],24)
    p.bar(0xb87945,.164,[0,height-.22,0],[0,height-.16,0],24)
    p.bar(0xc5dcdd,.155,[0,height-.048,0],[0,height+.005,0],24)
    p.bar(0x131d26,.114,[0,height+.005,0],[0,height+.008,0],24)
    for(let k=0;k<=i;k++)p.bar(0xfedfa4,.145,[0,.57+k*.12,0],[0,.63+k*.12,0],20)
    p.finish(group,'Járn')
    const glow=new T.Mesh(new T.CylinderGeometry(.141,.141,height,24),
      new T.MeshBasicMaterial({color:0x6bffca,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
    group.add(glow)
    glow.position.y=height/2
    const index=halo.add(0x30ffac,2.7,.016,point.x,group.position.y+height,point.z)
    return {index,glow,at}
  })
  return {root,frame(t:number){
    const song=new PipeSong()
    for(const [i,{index,glow,at}] of pipes.entries()){
      const age=t-at
      if(age>=0)song.pass(i)
      const power=age<0?0:.36+.64*Math.exp(-age*2.1)
      halo.dim(index,power)
      glow.material.opacity=power
    }
    return song.complete
  }}
}
