import type { Marks } from '../cutscene-set'
import { runway, runwayYaw } from '../flight-routes'

// Keep the filmed strip in the same coordinate system as the flying lessons.
// The pole, staging area and the 200 m trot are story props on that strip.
export const stripMark=(along:number,right=0,turn=0)=>({...runway.at(along,right),yaw:runwayYaw+turn})
export const marksA4={
  'astun.sock':stripMark(60,-14),
  'astun.verge':stripMark(60,-20),
  'astun.pad':stripMark(60,-30),
  'astun.runway':stripMark(60),
  'astun.shape':stripMark(260,0,Math.PI),
  'astun.turnip':stripMark(259,1),
  'astun.logi':stripMark(60.18,-20),
  'astun.aron':stripMark(63,-15,Math.PI),
  'brekka.bonnet':{x:3.55,z:-19.12,yaw:Math.PI/2},
  'brekka.afi':{x:5.13,z:-17.28,yaw:Math.PI/2},
  'brekka.quad':{x:2.85,z:-13.76,yaw:Math.PI/2},
  'brekka.packs':{x:3.07,z:-20.42,yaw:Math.PI/2},
  'brekka.hooks':{x:3.44,z:-13.5,yaw:Math.PI/2},
  'brekka.launch':{x:6.62,z:-19.4,yaw:Math.PI/2},
  'brekka.air':{x:43,z:17,yaw:-Math.PI/2-.35},
} as const satisfies Marks
