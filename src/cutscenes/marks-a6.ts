import type { Marks } from '../cutscene-set'
import { bootMarks } from './garage-beat'
import { marksA1 } from './marks-a1'

const yard={x:63,z:709,yaw:-.52}
const boot=bootMarks(yard),east=Math.PI/2
const bench=(x:number,z:number,yaw=Math.PI)=>({x:marksA1['brekka.barn'].x+x,z:marksA1['brekka.barn'].z+z,yaw})
const rope=(out:number,side=0)=>({x:-703.24+out,z:-753.5+side,yaw:-east})

export const marksA6={
  'brekka.trestles':bench(0,0,0),'brekka.bench':bench(-2.22,-.55,2.83),
  'brekka.axle':bench(1.41,.4,-east),'brekka.call':bench(-.52,-.92,1.02),
  'brekka.handset':bench(.73,-1.63),'brekka.book':bench(.17,.37),
  'brekka.hat.aron':bench(-.36,0),'brekka.hat.joi':bench(.4,.04),
  'brekka.lamp':bench(-.58,-.83,-.14),'brekka.threshold':bench(-.28,-4.25,-2.78),
  'brekka.bale':bench(.72,0),'brekka.captain':bench(-.86,-2.32,0),
  'brekka.convoy':bench(0,-17),'brekka.blade':{x:8,z:2,yaw:Math.atan2(16,2)},
  'hraun.yard':yard,'hraun.legacy':boot.legacy,'hraun.mummi':boot.mummi,'hraun.away':boot.away,
  'hraun.gate':{x:43,z:718,yaw:0},'hraun.gauja':{x:45.3,z:721,yaw:-2.56},
  'hraun.slope':{x:61,z:738,yaw:0},'hraun.plank':{x:54.61,z:737.8,yaw:east},
  'hraun.tracks':{x:68,z:735,yaw:0},'hraun.corolla':{x:70.69,z:728,yaw:-2.6},
  'hraun.drift':{x:65.67,z:738,yaw:0},'hraun.socks':{x:66.92,z:737.16,yaw:-2.44},
  'hall.ice':{...rope(0),yaw:-east},'hall.vane':{x:-708.13,z:-755.6,yaw:0},
  'hall.rope.aron':rope(1.55,.13),'hall.rope.joi':rope(2.51,-.14),
  'hall.rope.logi':rope(3.51,.04),'hall.rope.kolla':rope(5.7,-.71),
  'hall.hitch':{...rope(7.12,.14),yaw:east},
} as const satisfies Marks
