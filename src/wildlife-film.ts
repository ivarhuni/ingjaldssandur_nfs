import * as T from 'three'
import { limb } from './cast-kit'
import { makeStoryActors, kid } from './story-actors'
import { Figure, cream, ink } from './story-figure'
import type { FieldContext } from './field'

// Whose camera it is. While the lens comes down to the shore Aron Máni stands
// beside the bird and looks at it through his camera. When the lens has landed
// it is that camera, and he is not seen any more.

const teal=0x12768f, silver=0xb9c8d0, glass=0x0b2136
/** The middle of the camera before his chin, and a hand on each side of it: centimetres from his hips. */
const held=new T.Vector3(0,45,25), hands=8.6

export class Photographer {
  readonly root=new T.Group()
  constructor(ground:FieldContext['ground'],x:number,z:number,bird:{x:number,z:number}) {
    const {root}=this, family=makeStoryActors(undefined,'bale'), {aron,joi}=family
    root.name='Aron Máni with his camera'
    root.position.set(x,ground(x,z),z)
    root.rotation.y=Math.atan2(bird.x-x,bird.z-z)
    root.add(family.root)
    family.root.visible=true
    joi.visible=false
    aron.position.set(0,0,0)
    family.pose(0,false,false,0,undefined,{mouth:'smile'})
    const torso=aron.getObjectByName('Body') as T.Group, head=aron.getObjectByName('Head')!
    torso.rotation.set(.06,0,0)
    head.rotation.set(.12,0,0)
    const f=new Figure(new T.MeshLambertMaterial({vertexColors:true}))
    f.add(teal,new T.BoxGeometry(15,9.4,5.6))
    f.add(silver,new T.BoxGeometry(15.2,2,5.8).translate(0,3.9,0))
    f.add(ink,new T.BoxGeometry(5.4,2.6,4.6).translate(0,5.9,0))
    f.add(cream,new T.CylinderGeometry(1.1,1.1,1.2,12).translate(5,5.4,0))
    f.add(ink,new T.CylinderGeometry(3.7,3.9,5.4,20).rotateX(Math.PI/2).translate(0,-.4,5))
    f.add(silver,new T.CylinderGeometry(3.9,3.9,.9,20).rotateX(Math.PI/2).translate(0,-.4,7.2))
    f.add(glass,new T.CylinderGeometry(2.9,2.9,.4,20).rotateX(Math.PI/2).translate(0,-.4,7.7))
    f.joint(torso,'Camera',held.x,held.y,held.z)
    for(const [i,shoulder] of torso.getObjectsByProperty('name','Shoulder').entries()) {
      const side=i?1:-1, elbow=shoulder.getObjectByName('Elbow')!, hand=elbow.getObjectByName('Hand')!
      // The palm lies on the side of the camera, so the wrist is a little lower and behind it.
      at.set(side*hands,held.y-5,held.z-3)
      limb(shoulder.position,at,kid.upper,kid.lower,pole.set(side*.9,-1,-.2),-1,upper,lower)
      shoulder.quaternion.copy(upper)
      elbow.quaternion.copy(upper).invert().multiply(lower)
      hand.rotation.set(-.5,0,0)
    }
  }
}
const at=new T.Vector3(), pole=new T.Vector3(), upper=new T.Quaternion(), lower=new T.Quaternion()

/** The mirror up and the mirror down: two short, dry clicks. */
export class CameraClick {
  private readonly out:GainNode
  private readonly noise:AudioBuffer
  constructor(private readonly ctx:BaseAudioContext,out:AudioNode) {
    this.out=ctx.createGain()
    this.out.gain.value=.34
    this.out.connect(out)
    this.noise=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.03),ctx.sampleRate)
    const data=this.noise.getChannelData(0)
    for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*Math.exp(-i/ctx.sampleRate/.006)
  }
  play() {
    for(const [after,hz] of [[0,2600],[.075,1900]]) {
      const from=this.ctx.createBufferSource(), band=this.ctx.createBiquadFilter()
      from.buffer=this.noise
      band.type='bandpass'
      band.frequency.value=hz
      band.Q.value=.7
      from.connect(band).connect(this.out)
      from.start(this.ctx.currentTime+after)
    }
  }
  dispose() {this.out.disconnect()}
}
