# Brekka from road 624

Field research and in-game camera checks, 12 December 2026. Look for the west wall and green roof **after the Hraun turn** when travelling towards the sea. At the bridge itself the white house sits almost directly to the right. The [Green Roof circuit](../src/tracks.ts) crosses in the opposite direction.

## The bridge

Vegagerðin places [bridge 788 on road 624](https://vegasja.vegagerdin.is/arcgis/rest/services/data/bryr_fag/MapServer/1/query?where=FASTNUMERBRUAR%3D788&outFields=FASTNUMERBRUAR%2CBRUARHEITI%2CLENGDBRUAR%2CBYGGINGAAR%2CGERD%2CAKBRAUTARBR%2CHEILDARBREIDD%2CNRVEGUR%2CNRKAFLI&outSR=4326&f=pjson) over **Áin** at **66.032466° N, 23.684131° W**. Its [single-lane inventory](https://vegasja.vegagerdin.is/arcgis/rest/services/data/bryr_fag/MapServer/1) records 1956, length **8 m**, carriageway **3.4 m** and overall width **4.5 m**. The [register, page 31](https://www.vegagerdin.is/media/2023/06/bruaskra_a_-tjodvegum.pdf#page=31) gives the same length, carriageway and construction code. [SSS/B](https://www.vegagerdin.is/media/2025/04/bruaskra-skyringar.pdf) means reinforced concrete deck, structure and supports on a beam bridge.

Use the registry point for the structure. It falls about 34 m west of the generalised crossing at 66.0324, −23.6834. The roughly 15 m [mapped road segment](https://www.openstreetmap.org/way/172856041) extends beyond the recorded structure length. Rail profile, paint and signs remain unconfirmed. On a single-car 624 traversal, show a short concrete crossing. Retain multiplayer clearance on the fictional racing circuit.

## What a driver sees

The [road authority’s 624 geometry](https://vegasja.vegagerdin.is/arcgis/rest/services/data/slitlag/MapServer/0/query?where=NRVEGUR%3D%27624%27%20AND%20NRKAFLI%20IN%20%28%2704%27%2C%2705%27%29&outFields=NRVEGUR%2CNRKAFLI%2CSLITLAGLENGD%2CGERD_SL&outSR=4326&f=pjson) marks sections 04 and 05 as [gravel, code 0](https://vegasja.vegagerdin.is/arcgis/rest/services/data/slitlag/MapServer/0). These estimates follow the line towards Sæból. Distances are relative to the bridge. Angles use each segment’s forward direction and the [house centre](../docs/brekka-reference.md#placement-in-metres).

| Along 624 | Driver position, lat and lon | Bearing to house | In the driver’s view | Distance |
| --- | --- | ---: | --- | ---: |
| −320 m | 66.03186, −23.67737 | 314° | 4° left, near the vanishing point | 463 m |
| −200 m | 66.03228, −23.67975 | 321° | 42° right at the farm approach | 356 m |
| Bridge | 66.03247, −23.68413 | 355° | 80° right, short end of house | 258 m |
| +160 m | 66.03283, −23.68710 | 27° | 26° right, both walls | 242 m |
| +310 m | 66.03411, −23.68808 | 65° | 90° right, nearest point | 172 m |

A 1.5 m eye looking 4 m above the house base clears the [local elevation grid](../docs/elevation.md) at these five positions, sampled every 5 m. The grid cannot settle small berms, actual eye height, signs or vegetation. At +160 m the building subtends about 3° horizontally. A gentle rightward camera look from +145 to +190 m would frame the yard without a sudden turn at the bridge.

## Applying this to the game

On the current 2,439 m lap the road passes within 2.4 m of the official bridge point at 1,940 m. Brekka is 103° to the **left** at that moment. A useful forward sightline opens 80 m before the timing line, about 7° left. At the line it sits 18° right, then slides to 37° right 65 m later. These are centreline calculations before chase-camera offsets.

The 2026 layout study used an elevated camera at `[-104, 10.5, 186]` looking at `[18, 4, -18]` with a 16° vertical field of view in [the photo system](../src/viewpoints.ts). That camera preserved the order of white house, tan shed and two dark cabins seen in the [2026 photograph](https://bb.is/wp-content/uploads/2026/09/Brekka_Ing.jpg). The lower road-height camera hid most of the second cabin behind the race embankment. In the photograph a shallow cut descends the bank beneath the gap between the long building and cabins. A fine fence line crosses the near meadow. Their exact positions are unresolved. The [current farm](../docs/brekka-reference.md) depicts the earlier outbuildings.

Local calculations, the two public GIS responses and 17 original in-engine views are in `.studio/brekka-evidence/`. Run `node_modules/.bin/tsx .studio/brekka-evidence/approach.ts` to repeat the measurements. The raised and low views are `brekka-day-field.jpg` and `brekka-day-curve.jpg`. No source photographs are bundled.
