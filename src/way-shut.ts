import { SplineCurve, Vector2 } from 'three'
import courses from './data/rills.json'
import { groveTrees } from './groves'
import { hayAt } from './hayfields'
import { terrainFor } from './terrain-height'
import type { Track } from './types'

// Where the yellow line never leads, dry and level as it is: between the trees
// of a grove, and across a brook that somebody can see (ground/rills.ts).

export interface Shut { readonly x:number, readonly z:number, /** metres round it that a car keeps off */ readonly wide:number }
export function shutPlaces(track:Track):Shut[] {
  const land=terrainFor(track),east=(-23.69-track.lon)*45400,south=(track.lat-66.04)*111500
  const list:Shut[]=groveTrees(track).map(({x,z})=>({x,z,wide:3.5}))
  for(const line of courses as number[][]) {
    const points:Vector2[]=[]
    for(let i=1;i<line.length;i+=2)points.push(new Vector2(line[i]+east,line[i+1]+south))
    if(points.every(p=>Math.abs(p.x)>3300||Math.abs(p.y)>3300))continue
    const curve=new SplineCurve(points),n=Math.ceil(curve.getLength()/5)
    curve.getSpacedPoints(n).forEach(({x,y:z},i)=>{
      // It fades out at its foot, in mown ground, by the river and by the road: there the line may pass.
      if((n-i)/9<.3||i/5<.3||land.distance(x,z)<62||land.nearbyRiver(x,z)<5||hayAt(x-east,z-south)>-4)return
      list.push({x,z,wide:1.5})
    })
  }
  return list
}
