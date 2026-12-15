import * as T from 'three'
import { makeTrackFrame } from './tracks'
import { coral, Craft, gold, snow, tau, type Festival, type Point } from './race-festival-kit'

// A spare mitten from the straw farmer's raised hand. Broad cream ribbing
// and an outstretched thumb keep the silhouette legible above a tractor.
export function tossMitten(fair:Festival,arm:T.Mesh) {
  const flight=fair.place('Hraun · flying mitten',446,24,15)
  const p=new Craft()
  p.shine(coral,.36)
  p.puff(coral,[-.46,.27,0],[1.49,1.76,.93],.11,14)
  p.puff(coral,[1.29,-.19,.04],[.61,1.18,.67],-.57,12)
  p.shine(snow,.55)
  p.bar(snow,1.29,[-.2,-1.94,0],[-.2,-1.08,0],14)
  p.shine(gold,.7)
  p.bar(gold,1.31,[-.2,-1.78,0],[-.2,-1.56,0],14)
  // A pair of knitted chevrons on the back of the hand.
  for(const x of [-.83,-.12]){
    for(const side of [-1,1])p.bar(snow,.095,[x,.02,.93],[x+.28*side,.43,.9],6)
  }
  const glove=fair.mount(flight,p,'Knitted red mitten')
  p.shine(0xffd366,1.6)
  for(const side of [-1,1]){
    const x=3*side,y=.63*side
    const tip:Point=[x,y,.46]
    for(let i=0;i<8;i++){
      const a=i*tau/8,b=a+tau/8,r=i%2?.26:.9,s=i%2?.9:.26
      p.facet(i%2?snow:gold,tip,[x+r*Math.cos(a),y+r*Math.sin(a),0],[x+s*Math.cos(b),y+s*Math.sin(b),0])
    }
  }
  const glints=fair.mount(flight,p,'Two golden glints')
  const lane=makeTrackFrame(),origin=new T.Vector3()
  const ease=T.MathUtils.smoothstep
  return (d:number)=>{
    const play=fair.mitten
    flight.visible=glints.visible=false
    if(!play?.launch || d<play.launch || d>=516)return
    const win=play.caught && d>=467
    const fade=1-(win?ease(d,500,516):ease(d,467,480))
    if(!fade)return
    flight.visible=true

    // Follow the hand at release, then stay on the right line until
    // the driver has had time to steer. Ease up to a 34 m lead so the
    // mitten cannot fill the bumper view as the front tyres reach water.
    const u=ease(d,play.launch,play.launch+24)
    const skip=d>451?d-441:Math.max(0,d-431)**2/40
    const {position,right}=fair.track.at(475+skip,lane)
    const wave=win?ease(d,467,510):0
    const arc=Math.sin(Math.PI*wave)
    flight.position.copy(position).addScaledVector(right,3)
    flight.position.y+=5.88+.24*Math.sin((d-381)*.18)+1.97*arc
    if(u<1){
      arm.rotation.z+=.42*Math.sin(Math.PI*u)
      arm.localToWorld(origin.set(-5.91,8.22,0))
      flight.position.lerp(origin,1-u)
      flight.position.y+=19*u*(1-u)
    }
    flight.rotation.y=Math.atan2(-right.z,right.x)
    flight.scale.setScalar(fade*(1+.19*arc))
    glove.rotation.z=.16*Math.sin((d-381)*.12)-.83*(1-u)
      +tau*ease(wave,0,.62)+.51*Math.sin(4*Math.PI*wave)
    if(win){
      glints.visible=wave>0 && wave<1
      glints.scale.setScalar(Math.sin(Math.PI*wave)**.5)
      glints.rotation.z=.32*Math.sin(tau*wave)
    }
  }
}
