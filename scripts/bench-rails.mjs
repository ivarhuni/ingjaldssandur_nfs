// node scripts/bench-rails.mjs original --source=.studio/galvanized/base/src
// node scripts/bench-rails.mjs ship --compare=original [--track=road-624] [--sky=day]
// For shadowless counts, add --quality=performance to both with distinct labels.
import { benchmark } from './bench-hayfields.mjs'

const chase=metres=>({id:'chase-'+metres,metres})
// Lens and target use [station, metres right of centre, metres above road].
// Only the chase and named Photo presets are in-game cameras.
const lens=(id,eye,target,fov=38)=>({id,eye,target,fov})
const plans={
  'saebol-1':[
    chase(95),chase(125),
    lens('posts',[140,-10.7,.87],[148,-8.8,.50],43),
    lens('back',[137.9,-9.95,.57],[141,-8.83,.29],38),
    lens('plates',[134,-7.35,.73],[136,-8.74,.51],30),
    lens('face',[126,-7.85,.74],[132,-8.72,.55],38),
    lens('end',[157.6,-7.1,.85],[151,-8.8,.33],34),
    lens('marker',[157.5,-7,.9],[160,-8.7,.51],39),
  ],
  brekka:[
    chase(117),chase(205),chase(1900),chase(1940),
    lens('chevrons',[163,-7.6,1.15],[173,-8.86,.85],48),
    lens('marker',[277,7.81,.87],[280,9.23,.54],37),
    lens('bridge',[1922,7.5,1.05],[1932,9,.84],40),
    lens('span',[1930,11.7,1.6],[1941,9.24,.54],42),
    lens('feet',[1932.7,10.8,.89],[1935.3,9.32,.36],37),
  ],
  astun:[
    chase(84),chase(156),
    lens('terminal',[94.7,7.72,.88],[100.6,9.15,.45],38),
    lens('bend',[153,7.98,.79],[161,9.1,.62],42),
    lens('reflector',[157.95,8.03,.61],[159.7,9.2,.49],29),
  ],
  'road-624':[
    chase(1210),chase(1380),chase(6077),
    lens('snow',[1210,2.86,1.27],[1217,4.34,1.25],39),
    lens('poles',[1444,-3.06,1.16],[1448,-4.2,1.04],39),
    lens('bridge',[6092,0,1.13],[6102,0,.89],43),
    lens('hazard',[6095.4,.42,.95],[6098,1.66,.75],40),
    lens('plates',[6099,.87,.73],[6100,1.82,.34],45),
    chase(6097),chase(6103),
    lens('beam',[6097.7,4.92,1.48],[6101,1.95,.35],44),
    {id:'river',photo:4,title:'Bridge over Áin'},
  ],
}
await benchmark('galvanized',plans,17679)
