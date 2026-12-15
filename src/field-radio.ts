import * as T from 'three'
import { Parts } from './story-machinery-parts'

// The receiver is attached to Jói’s palm. Like the rig its dimensions are
// in centimetres. All the detailing shares one draw in the rally opening.
export function fieldRadio() {
  const p=new Parts(), body=new T.Group()
  const dark=0x102135, gold=0xffbf13
  p.box(dark,[9.8,16.5,5.2],[0,0,0],1.45)
  p.box(gold,[9,15.5,4.5],[0,.1,.95],1.1)
  p.box(dark,[7,4,.6],[0,3.94,3.15],.48)
  p.box(0x85effb,[3.7,2,.4],[1.04,3.94,3.44],.14)
  p.bar(0x76ff8a,.83,[-2.08,4,3.24],[-2.08,4,3.7])
  for(let i=0;i<4;i++) p.box(dark,[i<3?5.8:4.2,.72,.65],[0,.36-i*1.6,3.07],.24)
  p.box(0xff5126,[1.35,5.4,3.8],[-4.86,.7,.46],.6)
  p.bar(dark,1.33,[2.63,7.4,0],[2.63,10.5,0])
  p.bar(dark,1.18,[-2.6,7.1,0],[-2.6,11,0])
  p.bar(dark,.78,[-2.6,10,0],[-2.6,21,0],9,.55)
  p.bar(gold,.75,[-2.6,19.6,0],[-2.6,20.6,0])
  p.finish(body,'Receiver shell',new T.MeshLambertMaterial({vertexColors:true}))
  body.name='Talstöð'
  body.position.set(-1,-8,-4.1)
  body.rotation.set(Math.PI,-.08,-.08)
  return body
}
