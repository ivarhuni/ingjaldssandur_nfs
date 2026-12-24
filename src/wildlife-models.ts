import * as T from 'three'
import { Figure, cream, gold, ink, red } from './story-figure'

// Storybook visitors, staged for the family album. Colour and scale help
// distinguish them at a distance. These encounters are fictional.
const snow=0xfffdf3, charcoal=0x162237, coral=0xf14b21
const surface=()=>new T.MeshStandardMaterial({vertexColors:true,roughness:.63})

function eye(f:Figure,x:number,y:number,z:number,side:number,rim:number) {
  f.oval(rim,x,y,z*side,3.85,4.2,1.34)
  f.oval(0x101721,x,y,z*side+side*.94,2.92,3.18,1.08)
  f.oval(snow,x+.84,y+1.08,z*side+side*1.94,.92,.98,.32)
}

function seabird(index:number) {
  const root=new T.Group()
  const f=new Figure(surface())
  const puffin=index===0, gull=index===1
  const coat=gull?0x8498ab:charcoal, breast=puffin?0x202739:gull?snow:ink
  const foot=gull?0xd49646:puffin?coral:0xc24c46
  const height=puffin?26:gull?33:31
  const legs=[-1,1].map(side=>{
    f.line(foot,1.76,[0,0,0],[-2,-height*.48,0],[1,1.8-height,0])
    const toes=height-1.78
    f.oval(foot,4,-toes,0,7.5,1.92,3.6)
    for(const i of [-1,0,1])f.oval(foot,9,-toes,3.4*i,5,1.67,1.6)
    return f.joint(root,'Feet',side*4,height,side*7.8)
  })
  // The gull sits more horizontally than the upright puffin.
  const tilt=puffin?.98:.26
  f.oval(breast,0,0,0,28,18.9,17,tilt)
  f.oval(snow,puffin?4:0,-4,0,25.9,15.7,16.7,tilt)
  f.oval(coat,-6,5,0,24,14,16,tilt)
  for(const s of [-1,1]) {
    f.oval(coat,puffin?-18:-28,puffin?-13:3,s*4.4,13,3.4,5.3,puffin?.27:-.13)
    f.oval(coat,-6,3,s*12,21,11.6,6.46,tilt*.83)
    for(let i=0;i<4;i++) f.oval(gull?0x4f6176:0x31445b,-15-i*2.5,2+i*.7-(puffin?i*3.2:0),
      s*(18-i*.85),10-i,1.5,1.14,tilt*.71)
    if(!puffin) f.oval(snow,-16,4,16.8*s,7.5,2.4,2.3,.14)
  }
  const body=f.joint(root,'Plumage',0,height,0)
  f.oval(gull?snow:charcoal,0,0,0,puffin?16:13,14.5,13.5)
  for(const s of [-1,1]) {
    if(puffin) {
      f.oval(cream,2,-1.9,s*6.3,12.6,10.4,8.1,.18)
      f.oval(0x27384d,4,-1.8,s*13.6,2.68,5.5,.76,-.34)
    }
    eye(f,puffin?4:4.6,1,puffin?14.1:12,s,puffin?coral:gull?gold:0xf54c19)
  }
  if(puffin) {
    f.oval(coral,19,-3,0,12,7.1,5,-.37)
    f.oval(gold,14.4,-1.4,0,5,8.5,5.8,.31)
    f.oval(0x39718b,12.9,-1.4,0,3.96,7,6,.29)
    for(const s of [-1,1]) {
      f.oval(gold,10,-6.2,6.2*s,2.5,2.5,1.3)
      f.line(ink,.47,[12,-4,6*s],[19,-5,5*s],[28,-7,2.8*s])
    }
  } else {
    f.oval(gull?gold:coral,gull?20:25,-2.6,0,gull?11:16,gull?3.3:2.46,3.1,-.1)
    if(gull)f.oval(red,26,-4.65,0,2.35,1.46,2.49)
  }
  const head=f.joint(body,'Head',puffin?9:17,puffin?22:15.3)
  root.scale.setScalar(.012)
  return {root,pose(time:number,excited:number,moving:number,look=0,blend=1,facing=gull?-1:1){
    const walk=Math.sin(time*9)*moving
    legs[0].rotation.z=walk*.19
    legs[1].rotation.z=-walk*.19
    body.position.y=height+Math.abs(walk)*1.4
    body.rotation.z=.025*Math.sin(time*3)+excited*.12
    // facing: the gull stands to the left. A nudge towards the bill shows the
    // profile, the other way brings the face around to the photographer.
    const profile=look===facing
    const pitch=look?(profile?.16:-.16):.075*Math.sin(time*3.7)+excited*.21
    const yaw=look?facing*(profile?.12:-.76):-.2+.23*Math.sin(time*1.7)-excited*.57
    head.rotation.z=T.MathUtils.lerp(head.rotation.z,pitch,blend)
    head.rotation.y=T.MathUtils.lerp(head.rotation.y,yaw,blend)
  }}
}

export function visitors() {
  return [0,1,2].map(seabird)
}
