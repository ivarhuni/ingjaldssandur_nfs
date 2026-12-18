// What the ground under a story vehicle is made of, from what the terrain
// already knows: the road's edge, water, the season and the pale strand the
// terrain material paints. The road wins over water, so the bridge deck is
// road.
export type Surface = 'gravel'|'grass'|'snow'|'packed'|'sand'|'water'

export type SurfaceLand = {
  wet(x:number,z:number):boolean
  // Negative on the road surface (src/terrain-height.ts).
  roadEdge(x:number,z:number):number
  // The strand weight, 0 to 1.
  sand(x:number,z:number):number
}

// Winter packs the road and covers everything else in snow.
export function surfaceAt(land:SurfaceLand,x:number,z:number,winter:boolean):Surface {
  if(land.roadEdge(x,z)<0)return winter?'packed':'gravel'
  if(land.wet(x,z))return 'water'
  if(winter)return 'snow'
  return land.sand(x,z)>.5?'sand':'grass'
}
