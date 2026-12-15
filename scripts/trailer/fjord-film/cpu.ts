import * as T from 'three'
import {writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {Chase} from '../../src/chase'
import {DescentCamera} from '../../src/descent-camera'
import {isTractor} from '../../src/cars'
import {makeDriver} from './drive'
import {sample} from './telemetry'
import {shoot,stock,centre} from './camera'
import plan from './edl.json'
const dir=join(import.meta.dirname,'cameras')
mkdirSync(dir,{recursive:true})
const poses=[]
for(const shot of plan.shots){
 const d=makeDriver(shot.track,shot.car),{race}=d,{player:p,track}=race
 const v=new T.PerspectiveCamera(60,16/9,.11,6500),chase=new Chase(),descent=new DescentCamera()
 const wide=shot.camera==='wide',tractor=isTractor(p.car)
 const dt=1/60
 function follow(){
   const F=track.at(p.distance),look=track.at(p.distance+14)
   const {forward:f,right,position}=F
   const here=position.clone().addScaledVector(right,p.lateral)
   chase.update(race,F,look,dt,true,tractor,wide,false)
   const intro=T.MathUtils.smootherstep(race.countdown,.4,3)
   const back=(wide?10.3:tractor?8.65:6.55)-intro*.75+chase.back
   const height=(wide?(tractor?4.95:4.16):tractor?4:2.68)+chase.height
   const shake=race.impact*.17*Math.sin(91*race.time)
   v.fov=59+chase.zoom
   if(track.id==='road-624')descent.follow(v,track,p,F,look,here,back,height,shake,intro,chase.side)
   else{
    v.position.copy(here).addScaledVector(f,-back).addScaledVector(right,shake+(chase.side-.52*p.yaw))
    v.position.addScaledVector(right,-1.36*intro)
    v.position.y+=height+shake*.6-.53*intro
    const target=here.clone().addScaledVector(f,12-6*intro)
    target.y+=wide?-.85:tractor?.45:-.06
    const bend=(look.position.x-position.x)*right.x+(look.position.z-position.z)*right.z
    target.addScaledVector(right,T.MathUtils.clamp(bend*.42,-2.2,2.2)+p.yaw*2)
    v.lookAt(target)
   }
   v.rotateZ(chase.bank+shake*.06)
   v.updateProjectionMatrix();v.updateMatrixWorld()
 }
 d.advance(Math.max(0,shot.startTick-120))
 let angle=0,clearance=1e5,box=0,near=1e5,last=null
 for(let i=0;i<shot.count;i++){
  while(d.tick<shot.startTick+2*i){d.advance(d.tick+2);if(stock(shot))follow()}
  if(!stock(shot))shoot(v,shot,i/(shot.count-1),race)
  const pose=sample(d,v,shot,i)
  poses.push(pose)
  const dir=v.getWorldDirection(new T.Vector3())
  if(last)angle=Math.max(angle,last.angleTo(dir)*180/Math.PI)
  last=dir
  clearance=Math.min(clearance,pose.clearance)
  if(shot.scenic)continue
  const l=tractor?2.47:2.36,w=tractor?1.3:1.01,h=tractor?2.75:1.65
  const line=new T.Line3(v.position,centre(track,p))
  for(const q of race.racers.slice(1)){
    const X=centre(track,q)
    near=Math.min(near,line.closestPointToPoint(X,true,new T.Vector3()).distanceTo(X))
  }
  for(const x of [-w,w])for(const y of [0,h])for(const z of [-l,l]){
   const F=track.at(p.distance),a=F.position.addScaledVector(F.forward,z).addScaledVector(F.right,p.lateral+x)
   a.y+=y
   a.project(v);box=Math.max(box,Math.abs(a.x),Math.abs(a.y))
  }
 }
 console.log(shot.i,shot.camera,'clear',clearance,'angular',angle.toFixed(2),'box',box.toFixed(2),'rival',near.toFixed(2))
}
writeFileSync(join(dir,'poses.json'),JSON.stringify(poses))
