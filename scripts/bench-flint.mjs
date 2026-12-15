// node scripts/bench-flint.mjs original --source=.studio/flint/original/src
// node scripts/bench-flint.mjs ship --compare=original [--track=road-624] [--sky=day]
// For shadowless comparisons add --quality=performance to both with distinct labels.
import { benchmark } from './bench-hayfields.mjs'

const chase=metres=>({id:'chase-'+metres,metres})
const photo=(id,index,title)=>({id,photo:index,title})
// [station, metres right of centre, height above road]. Target actual talus
// instances from both sides to check the buried edge against the slope.
const lens=(id,eye,target,fov=42)=>({id,eye,target,fov})
const plans={
  'road-624':[
    chase(2629),chase(3876),chase(3960),
    // Match the Saddle exit and its final car station.
    lens('exit',[3877,-2.95,1.15],[3912,-16,2.28],43),
    lens('pair',[3880,-7.48,.92],[3882.18,-10.28,.22],37),
    lens('pass',[2634.9,6.19,.83],[2638.4,7.72,.17],38),
    lens('slope',[4006.4,-8.28,.81],[4009,-10.51,.15],38),
  ],
  brekka:[
    chase(470),chase(607),
    lens('driver',[603.62,-5.77,1.09],[617,-11.29,.66],45),
    lens('field',[479.1,14.85,1.02],[481.7,12.83,.12],40),
    lens('verge',[609.4,-9.92,.6],[614.15,-10.79,.15],40),
    lens('bank',[1291.6,-11.83,1.27],[1288.1,-13.13,.18],39),
    photo('flock',6,'The flock'),
  ],
  astun:[
    chase(874),chase(1607),
    lens('driver',[1606.74,-5.92,1.08],[1617.22,-10.4,.4],45),
    lens('shoulder',[878.42,10.99,.55],[881.98,10.12,.18],39),
    lens('earth',[1586.35,11.47,.66],[1583.34,10.66,.11],39),
    lens('low',[1611.48,-10.74,.76],[1615.34,-10.3,.24],40),
    photo('hayfields',2,'The hayfields'),
  ],
  saebol:[
    chase(394),chase(884),
    lens('shore',[403.9,12.1,.71],[407.4,10.95,.04],40),
    lens('grass',[892.11,-15,.44],[890.31,-11,.2],45),
    lens('fence',[887.3,13.83,.64],[885.31,9.6,.26],45),
    lens('edge',[1248.93,-14.18,.66],[1246.4,-12.11,.11],37),
    photo('farms',4,'The three farms'),
  ],
  airport:[
    chase(610),chase(681),
    lens('strip',[617.8,-16.31,.55],[621.84,-17.4,.13],38),
    lens('runoff',[688.64,11.35,.51],[691.83,11.92,.11],42),
    lens('turn',[915.95,12,.77],[912.8,10.84,.09],40),
    photo('approach',2,'Final approach'),
  ],
}
await benchmark('flint',plans,18544)
