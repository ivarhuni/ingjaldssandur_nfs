import type { Course } from './drive'
import type { SkyLight } from '../../src/sky'

// Film time is in 60 Hz frames. A shot normally advances by two physics ticks
// per frame. A single tick per frame is true 2x slow motion, with no tweening.
type Lens=[ahead:number,side:number,up:number,fov:number,roll:number]
export type Take={race:Course,light:SkyLight,first:number,from:Lens,to:Lens,rate:number,lead:number}
function unit(race:Course,light:SkyLight){
  return (first:number,from:Lens,to:Lens,lead=0,rate=2):Take=>({race,light,first,from,to,lead,rate})
}
const mazda=unit({site:'brekka',grid:1},'day')
const tractor=unit({site:'brekka',grid:1,car:'massey-max'},'day')
const field=unit({site:'brekka',seed:135},'day')
const bales=unit({site:'brekka',seed:31},'day')
const rain=(seed:number)=>unit({site:'airport',seed},'rain')
const coast=(seed:number)=>unit({site:'saebol',seed,car:'massey-max',level:'rookie',auto:true},'sunset')
const river=unit({site:'road-624',grid:1},'rain')
const bike=unit({site:'alfadalur',seed:24,car:'motorbike'},'aurora')
const final=unit({site:'hraun',level:'pro',seed:20},'sunset')

export const takes:Record<string,Take>={
  aron:tractor(350,[7.3,5.7,1.45,32,.014],[7.4,1.2,1.24,33,-.027]),
  joi:mazda(410,[5.8,1.3,.71,34,-.027],[6.0,-4.1,1.3,38,.014]),
  grid:field(0,[-23,-17,22,37,-.055],[-7.8,1.6,2.3,55,.015],2.3),
  pass:field(600,[14,9.1,1.6,47,.012],[-17,9.1,1.3,47,-.025]),
  lanes:bales(2334,[-12,-5,7.76,49,-.04],[-7.1,-1.3,2.33,51,-.01],4.3),
  throw:bales(2898,[-6.9,-1.1,2.37,50,-.01],[-11,3.1,6.6,45,.024],6, 1),
  catch:bales(3004,[-8,5,7,44,.018],[-8,4.7,3.8,45,-.02],0,1),
  pad:bales(3145,[-7.6,-3.3,19.8,52,-.074],[-4.3,2.2,14.4,46,.035],3.1,1),
  bend:field(4609,[8.5,-5.3,2.6,42,.025],[7,2.82,1.23,40,-.04],-1.2),
  release:field(4891,[-6.6,-3.2,1.25,43,.034],[-11,1.43,3.32,49,-.022],2.2),
  tyre:rain(15)(8109,[-7.4,1.9,2.3,48,.02],[-7.1,-2.3,1.2,38,-.017],3),
  slick:rain(40)(5663,[-6,6.1,7,45,.045],[-7.8,-2,4.3,49,-.012],2.8),
  guard:rain(32)(4518,[-11.6,-3.1,4.7,44,.035],[-6.9,3,1.4,47,-.04]),
  magnet:coast(445)(1951,[14,-5.8,7.6,42,.021],[11.7,4.4,4.2,41,-.028],1.8),
  trade:coast(445)(2526,[-11.4,1,5.2,48,.01],[-8.7,-2.4,3.9,52,-.017],5.6),
  combo:coast(294)(4617,[8.1,5.3,2.8,47,-.035],[-2.8,11.7,5.4,45,.025],.9),
  crossing:river(19382,[-8.2,1.9,2.68,46,.02],[-31,24,24,51,-.053],-3.6),
  ribbon:bike(1534,[-4.9,-1.3,.82,43,.038],[-5.38,2.71,2.04,41,-.036]),
  verge:bike(1816,[5.5,-3,.8,38,-.012],[8.8,2.6,7.6,43,.036]),
  sprint:final(24853,[-10,-4.4,4,44,-.021],[-7.5,-1.12,2.33,47,.02],3.1),
  surge:final(25205,[-3.4,-4.5,.61,49,.025],[4.9,-6.4,1.03,40,-.024],.35),
  shore:final(25487,[-16.4,-6.72,7.2,44,-.045],[-29,19,17.7,41,.027],8),
  duel:final(25841,[16.2,8.9,5.42,37,.022],[6.5,11.5,6.36,44,-.026],2.25),
  stripe:final(26123,[-9.8,4.3,2.73,45,.04],[-7.2,-3.17,1.33,45,-.012],3.1),
}
