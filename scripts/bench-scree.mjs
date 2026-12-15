// node scripts/bench-scree.mjs original --source=.studio/scree/original/src
// node scripts/bench-scree.mjs ship --compare=original [--track=road-624] [--sky=day]
// For shadowless comparisons use --quality=performance on both with distinct labels.
import { benchmark } from './bench-hayfields.mjs'

const chase=metres=>({id:'chase-'+metres,metres})
// Low lenses use [station, metres right of centre, metres above road].
// Keep the bridge fill and both approaches separate from the deck.
const lens=(id,eye,target,fov=38)=>({id,eye,target,fov})
const plans={
  'road-624':[
    chase(1220),chase(1380),chase(3849),chase(5720),chase(6071),chase(6091),chase(6097),chase(6105),
    lens('stone',[1391,3.68,.69],[1397,3.92,.2],42),
    lens('cut',[5721,-3.3,.75],[5731,-3.65,.35],42),
    lens('lip',[6091.6,2.15,.86],[6097.3,1.15,.3],42),
    lens('fill',[6101,9.8,2.23],[6096,1.67,-.35],37),
    lens('slope',[6102,-8.3,1.62],[6108,-1.95,-.28],40),
    {id:'bridge',photo:4,title:'Bridge over Áin'},
  ],
  brekka:[
    chase(115),chase(171),chase(1904),
    lens('chevrons',[163,-7.6,1.15],[173,-8.86,.85],48),
    lens('shoulder',[277,7.81,.87],[280,9.23,.54],37),
  ],
  astun:[
    chase(80),chase(156),
    lens('earth',[147,7.55,.56],[153,8.76,.15]),
  ],
  'saebol-1':[
    chase(113),chase(124),
    lens('lip',[126,-7.85,.74],[132,-8.72,.55]),
  ],
  airport:[
    chase(20),chase(580),chase(658),
    lens('strip',[553,-10,1.2],[564,-11.75,.34]),
  ],
}
await benchmark('scree',plans,18324)
