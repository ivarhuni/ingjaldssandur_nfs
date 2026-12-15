// node scripts/bench-saddle.mjs original --source=.studio/saddle/original/src
// node scripts/bench-saddle.mjs ship --compare=original [--sky=day]
// For shadowless comparisons use --quality=performance with distinct labels on both runs.
import { benchmark } from './bench-hayfields.mjs'

const chase=metres=>({id:'chase-'+metres,metres})
// Diagnostic lenses are fixed to [station, metres right, height above road].
// The ground is under test. Never anchor these cameras to the terrain height.
const lens=(id,eye,target,fov=42)=>({id,eye,target,fov})
const plans={
  'road-624':[
    // Control bends and the approach to the two lower legs.
    chase(1428),chase(1600),chase(1780),chase(3601),
    chase(3780),chase(3814),chase(3834),chase(3849),chase(3860),
    chase(3867),chase(3871),chase(3876),chase(3883),chase(3891),
    chase(3900),chase(3910),chase(3916),chase(3928),chase(3941),chase(3960),
    // The upper road runs east, then doubles back to the west below the bank.
    lens('downhill',[3801,-3.1,2.65],[3852,-10,-.7],44),
    lens('upper-lip',[3814,-5.8,2.45],[3900,-5,.25],53),
    lens('drop',[3836,-4.8,1.92],[3888,-5,.28],51),
    lens('apex',[3867,3.14,1.52],[3901,-13,2.35],52),
    lens('exit',[3877,-2.95,1.15],[3912,-16,2.28],43),
    lens('toe',[3890,-6.18,.95],[3916,-17,2.98],42),
    lens('face',[3907,-3.15,1.47],[3916,-18,3.42],45),
    lens('wall',[3916,-5.9,1.3],[3916,-18,3.84],50),
    lens('uphill',[3934,-2.55,1.45],[3890,-11,2.72],43),
    lens('return',[3930,-7.2,1.12],[3904,-14.8,2.47],38),
    lens('bank',[3912,27,14],[3906,-17,3.74],37),
    lens('across',[3944,23,24],[3905,-17,3.9],46),
    lens('saddle',[3870,31,24],[3902,-15,4.1],43),
    lens('overhead',[3904,-15,83],[3903,-15,3],49),
    lens('first',[1600,8,42],[1610,0,0],55),
    lens('control',[1773,-2.12,1.51],[1782,-19,3.75],46),
  ],
}
await benchmark('saddle',plans,18491)
