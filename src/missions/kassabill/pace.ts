import { clamp, type Course } from './course'
import { idle, type Cart, type Urge } from './cart'
import type { RivalId } from './art-kids'

// How the other children drive. They roll down the mountain with him, each at
// his own distance behind: nobody drives beside the lens, nobody is in front.

/** Metres each stays behind. */
const behind:Readonly<Record<RivalId,number>>={twins:14,potty:17,mangle:20,fishtub:23,glider:27}
/** Nobody is nearer than this: behind the lens, which hangs up to nine and a half metres behind the car. */
export const room=12

export class Pace {
  private readonly out:Urge=idle()
  constructor(private readonly course:Course) {}
  urge(id:RivalId,i:number,c:Cart,player:Cart,t:number) {
    const {course,out:u}=this, half=course.width(c.s)
    Object.assign(u,idle())
    u.go=1
    // Everybody has a favourite rut, and wanders in it.
    const lane=(i-2)*half*.36
    u.line=lane+Math.sin(t*.55+i*2.1)*half*.16
    if(id==='twins')u.line=lane*.4+Math.sin(t*1.7)*half*.3
    if(id==='potty')u.line=lane*.5+Math.sin(t*1.9)*half*.2
    u.line=clamp(u.line,-half*1.05,half*1.05)
    if(c.s<62)u.line=clamp(lane*1.6,-3.6,3.6)
    const late=player.s-behind[id]-c.s
    // Whoever has lost sight of the race is blown back into it.
    const pull=late>0?clamp(late*.42+(player.v-c.v)*1.05,-5,6+clamp((late-5)*.5,0,14)):clamp(late*.3+(player.v-c.v)*.8,-6,5)
    c.top=late>4?48:38
    c.wind=c.s<30&&player.s<36?0:pull
    if(c.v<4&&!c.air&&late>2)c.wind=Math.max(c.wind,2)
    u.hold=id==='glider'
    return u
  }
  /** Too near: four fifths of his speed, until there is room again. On the tower each stands until he has gone past. */
  keep(c:Cart,player:Cart) {if(player.s-c.s<room)c.v=Math.min(c.v,c.s<32?0:player.v*.8)}
}
