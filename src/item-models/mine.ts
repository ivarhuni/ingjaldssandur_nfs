import type { Group } from 'three'
import type { Kit } from './index'

function mineBody(k:Kit, parent:Group, height:number) {
  const { ink, trim, steel, red, white }=k
  const body=k.part('Horned mine',parent,()=>{
    k.turn([0,0,0],'y',10,[
      [-.4,0],[-.31,.252,ink],[-.168,.363,steel],[-.068,.392,ink],
      [.068,.392,trim],[.168,.363,ink],[.311,.251,steel],[.369,.148,ink],[.379,0,trim],
    ])
    for (let i=0;i<10;i++) {
      const a=i*Math.PI/5, u=Math.cos(a), v=Math.sin(a)
      const slash=(t:number,h:number):[number,number,number] =>
        [.375*u-(t+h*.48)*v,h,-.375*v-(t+h*.48)*u]
      k.face(ink,slash(-.052,-.068),slash(.052,-.068),slash(.052,.068),slash(-.052,.068))
      const b=i%2 ? .62 : -.32, c=Math.cos(b), s=Math.sin(b)
      const tip:[number,number,number]=[.56*c*u,.56*s,-.56*c*v]
      const base=(j:number):[number,number,number]=>{
        const f=.07*Math.cos(j*Math.PI/2), h=.07*Math.sin(j*Math.PI/2)
        return [(.354*c-h*s)*u-f*v,.354*s+h*c,-(.354*c-h*s)*v-f*u]
      }
      for (let j=0;j<4;j++) k.face(trim,base(j),base(j+1),tip)
    }
  },0,height,0)
  const lamp=k.anchors.lamp=k.part('Cherry lamp',body,()=>{
    k.turn([0,0,0],'y',6,[[0,.13],[.075,.112,red],[.119,.065,red],[.13,0,white]])
  },0,.367,0)
  k.animate=(seconds,fire=0)=>{
    lamp.scale.y=1+.18*Math.sin(4*Math.PI*seconds)+.3*fire
    body.visible=fire===0
  }
}

export function mine(k:Kit) {
  const tail=k.unit('tail')
  k.part('Hitch fork',tail,()=>{
    k.box(k.ink,[0,.036,-.445],[.708,.122,.26])
    for (const s of [-1,1]) {
      k.box(k.steel,[s*.279,.035,-.079],[.123,.129,.886])
      k.box(k.trim,[s*.279,.092,.318],[.129,.192,.105])
    }
  },0,0,0)
  mineBody(k,tail,.397)
  k.mark(tail,'muzzle',0,.397,0).rotation.y=0
}
export function mineDrop(k:Kit) {
  mineBody(k,k.root,.32)
}
