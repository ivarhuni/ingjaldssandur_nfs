import { LatheGeometry, TorusGeometry, Vector2, type Material } from 'three'
import type { Coachwork } from './tractor'
import { vehicleDetail } from './vehicle-detail'

type Point = [number, number, number]
type Finishes = Record<'paint'|'accent'|'steel'|'chrome'|'black', Material>

// Turn a cross-section about the longitudinal axis. From the chase camera
// the increasing-Z sections are the outer wall, the decreasing ones the bore.
export function turned(x:number,y:number,section:[number,number][],facets:number) {
  return new LatheGeometry(section.map(([r,z])=>new Vector2(r,z)),facets)
    .rotateX(Math.PI/2).translate(x,y,0)
}

// A carrier with a recessed badge, a drawbar and two lift rams. These are
// sprung equipment. The live rear spindles and the tyre contacts stay put.
export function linkage(build:Coachwork,{paint,accent,steel,chrome,black}:Finishes,
                        axle:number, racing:boolean) {
  const mid=axle-.049
  const n=vehicleDetail(16,24,32)
  const shoulder=racing ? accent : paint
  build.box(steel,[.802,.281,.411],[0,axle-.067,1.697],.028)
  build.add(steel,turned(0,mid,[
    [.243,1.867],[.243,1.929],[.231,1.957],[.217,1.961],[.215,2.023],[.207,2.04],[.16,2.04]
  ],n))
  build.add(shoulder,turned(0,mid,[
    [.187,2.038],[.187,2.073],[.171,2.087],[.146,2.087],[.143,2.074]
  ],n))
  build.add(chrome,turned(0,mid,[
    [.169,2.083],[.166,2.095],[.158,2.099],[.146,2.096],[.14,2.08]
  ],n))
  build.bar(black,.146,[0,mid,2.026],[0,mid,2.082],14)
  for (let i=0;i<8;i++) {
    const angle=(i+.5)*Math.PI/4
    const x=.201*Math.cos(angle), y=mid+.201*Math.sin(angle)
    build.bar(chrome,.014,[x,y,2.034],[x,y,2.057],6)
  }
  build.box(black,[.553,.106,.256],[0,axle-.282,1.987])
  build.box(steel,[.403,.041,.136],[0,axle-.331,2.044])
  build.add(accent,new TorusGeometry(.088,.025,7,18).translate(0,axle-.302,2.125))

  for (const s of [-1,1]) {
    const x=s*.227
    // Two lugs either side of the clevis and a bright retaining pin.
    build.bar(steel,.051,[.34*s,axle-.276,1.205],[x,axle-.294,2.117])
    for(const cheek of [-1,1]) {
      build.profile(shoulder,x+.046*cheek,.028,[
        [2.02,axle-.337],[2.179,axle-.337],[2.211,axle-.301],
        [2.195,axle-.245],[2.119,axle-.217],[2.02,axle-.251]
      ])
    }
    build.bar(chrome,.029,[x-.082,axle-.279,2.151],[x+.082,axle-.279,2.151],8)

    // Reach over the silencer, then run down the inside of its rolled lip.
    // Keep the whole polished rod outside the disc that holds the badge.
    const head:Point=[s*.258,axle+.216,2.16]
    const foot:Point=[x,axle-.279,2.151]
    const station=(f:number):Point=>[
      head[0]+(foot[0]-head[0])*f,head[1]+(foot[1]-head[1])*f,head[2]+(foot[2]-head[2])*f
    ]
    build.profile(steel,head[0],.078,[
      [1.709,axle+.222],[2.04,axle+.214],[2.143,axle+.165],[2.197,axle+.211],
      [2.159,axle+.256],[1.709,axle+.267]
    ])
    build.bar(chrome,.029,head,foot,8)
    build.bar(shoulder,.047,station(.045),station(.484),8)
    build.bar(black,.05,station(.46),station(.523),8)
    build.bar(chrome,.051,station(.433),station(.468),8)
    build.bar(chrome,.032,[head[0]-.055,head[1],head[2]],[head[0]+.055,head[1],head[2]],8)
  }
}
