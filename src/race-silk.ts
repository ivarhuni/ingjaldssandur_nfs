import * as T from 'three'
import { FlightChain, silkJump } from './flight-prizes'
import { airLift } from './piece-air'
import { makeJumpPose, sampleJump } from './race-jumps'
import type { SceneState } from './replay'
import { makeTrackFrame, raceLaps } from './tracks'
import type { Track } from './types'

const spans=20
const hem=[-1,-.83,-.67,.45,.78,.9,1]
const folds=[.41,1.24,.72,1.08,.86,1.4,.42]
// One dye a lane, and the race has as many lanes as laps: red, amber and
// cyan over three laps; red and cyan over two.
const colours=(raceLaps===3?[0xfa234f,0xffb211,0x04c7d6]:[0xfa234f,0x04c7d6]).map(n=>new T.Color(n))
const hues=colours.length
const hue=(lane:number)=>lane<0?0:lane>0?hues-1:1
const pearl=new T.Color(0xfff3d9)
const smooth=T.MathUtils.smoothstep

// The festival's full-race ribbon game is local to the player. The jump
// with pins keeps its own five prizes. These two scraps of silk use the
// other air piece, and disappear before the driver needs to read the next
// fork. Off a ramp's arc they rise with the piece's own curve.
export function makeSilk(track:Track,mark:(mask:number|undefined)=>void) {
  const jump=silkJump(track)
  if(!jump)return
  const {start,end,full,launch,piece}=jump
  const chain=new FlightChain(track)
  const frame=makeTrackFrame(),pose=makeJumpPose()
  const count=2*(spans+1)*hem.length
  const positions=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage)
  const paint=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage)
  const indices:number[]=[]
  for(let i=0;i<count;i++) {
    if(i%hem.length===0 || Math.floor(i/hem.length)%(spans+1)===0)continue
    const prev=i-hem.length
    indices.push(prev-1,i-1,i, prev-1,i,prev)
  }
  const cloth=new T.BufferGeometry()
  cloth.setAttribute('position',positions)
  cloth.setAttribute('color',paint)
  cloth.setIndex(indices)
  const silk=new T.Mesh(cloth,new T.MeshBasicMaterial({
    side:T.DoubleSide,vertexColors:true,fog:false,toneMapped:false,
  }))
  silk.name='Festival · silk streamers'
  silk.frustumCulled=silk.visible=false
  const dye=new T.Color()
  function reset() {
    chain.reset()
    mark(undefined)
    silk.visible=false
  }
  function update({player,flight}:SceneState,motion:boolean,bumper:boolean) {
    silk.visible=false
    // Finish replay and calibration have no live chain. In particular
    // neither can award another colour by seeking back across the lip.
    if(!flight){ mark(undefined); return }
    const {distance,lateral,speed}=player
    const u=(distance%track.length-start)/(end-start)
    if(u<=launch || u>=.78){ mark(flight.silkMask); return }
    chain.present(flight,distance,lateral,speed)
    mark(chain.silkMask)
    if(chain.silkLane===undefined)return
    const {position,right,forward}=track.at(distance,frame)
    if(!sampleJump(track,distance,speed,pose,frame,lateral))
      pose.lift=airLift(track,piece,Math.floor(distance/track.length),u,lateral)
    const reveal=smooth(u,launch,.35)
    const exit=smooth(u,.59,.78)
    const wave=motion?(u-launch)*14:0
    const rainbow=chain.silkMask===full
    const lane=chain.silkLane+1
    const other=chain.silkMask & ~(1<<lane)
    const pair=other===1 ? hue(-1) : other===2 ? hue(0) : other===4 ? hue(1) : -1
    const height=position.y+pose.lift
    // The ivory hems twist outwards, keeping the traffic directly ahead
    // visible. In the bumper lens the cloth flies further ahead of the car.
    let v=0
    for(let side=-1;side<=1;side+=2) {
      for(let i=0;i<=spans;i++) {
        const t=i/spans,reach=t*reveal,angle=reach*5.7-wave+side*.33
        const bend=Math.sin(angle)
        const along=(bumper?7:.8)+reach*10
        const across=4.3+reach*1.9+.34*bend+exit*2.2
        const y=height+(bumper?1.54:1.08)+along*(pose.pitch*.78+forward.y)
          +reveal*(.86+2.85*Math.sin(2.6*reach)+.39*bend)+exit*1.8
        const width=.41*reveal*(1-exit)*(.35+.65*smooth(t,0,.2))
        const twist=angle*.9+.72
        const dx=width*Math.cos(twist),dy=width*Math.sin(twist)
        const gleam=.81+.19*Math.cos(angle*2.6)
        const band=rainbow?(t*hues+wave*.23+hues)%hues:hue(chain.silkLane)
        for(let j=0;j<hem.length;j++) {
          const cross=lateral+side*(across+hem[j]*dx)
          const cut=along-.88*(1-Math.abs(hem[j]))*smooth(t,.88,1)*reveal
          positions.setXYZ(v,position.x+right.x*cross+forward.x*cut,
            y+hem[j]*dy,position.z+right.z*cross+forward.z*cut)
          const shade=Math.floor(band)
          dye.copy(colours[shade]).lerp(colours[(shade+1)%hues],smooth(band-shade,.32,1))
          if(pair>=0) {
            // Four broad panels. The new flight starts at the car and
            // ivory stitches run diagonally across the existing folds.
            const row=i+(j<3 ? 1 : 0)
            if(row===5 || row===10 || row===15)dye.copy(pearl)
            else if((row>5 && row<10) || row>15)dye.copy(colours[pair])
          }
          if(j===1||j===5)dye.lerp(pearl,.86)
          dye.multiplyScalar(folds[j]*gleam)
          paint.setXYZ(v++,dye.r,dye.g,dye.b)
        }
      }
    }
    paint.needsUpdate=positions.needsUpdate=true
    silk.visible=true
  }
  return {root:silk,update,reset}
}
