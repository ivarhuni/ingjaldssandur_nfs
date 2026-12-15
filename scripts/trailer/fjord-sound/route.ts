// CPU-only sample of the game's roadside layout. The circuit station
// spacing, side, bank and curvature tests follow roadside() in src/road.ts.
import {onGravel,runwayBlend} from '../../src/road-surface'
import {bridge,descentWidth,isDescent} from '../../src/descent'
import {descentPosts} from '../../src/descent-props'
import {terrainFor} from '../../src/terrain-height'
export function route(track){
 const land=terrainFor(track)
 const stage=isDescent(track)
 const edge=track.width/2+1.73
 const sym=(d,x,height)=>{
  const r=track.at(d),p=r.position.addScaledVector(r.right,x)
  p.y+=height
  return p.toArray()
 }
 const poles=[],rails=[]
 if(stage){
   for(const {distance,offset} of descentPosts(track))for(const side of [-1,1]){
     poles.push({distance,side,xyz:sym(distance,side*offset,1)})
   }
   const corner=descentWidth(bridge)/2+.17
   for(const d of [bridge-4.47,bridge+4.47])for(const s of [-1,1])poles.push({distance:d,side:s,xyz:sym(d,s*corner,1.23)})
   return {stage,bridge,edge:corner,rails,poles}
 }
 const count=Math.ceil(track.length/4),pitch=track.length/count
 const rows=Array.from({length:count+1},(_,j)=>track.at(j*pitch))
 const wet=rows.map(({position:p},i)=>runwayBlend(track,i*pitch)?Infinity:land.nearbyRiver(p.x,p.z))
 const span=new Uint8Array(count+1)
 for(let i=1;i<count;i++){
   if(wet[i]>2.4||wet[i]>wet[i-1]||wet[i]>=wet[i+1])continue
   let radius=3
   while(radius<6&&Math.min(wet[i-radius],wet[i+radius])<9)radius++
   span.fill(1,Math.max(0,i-radius),i+radius+1)
 }
 const gravel=onGravel(track)
 for(const side of [-1,1]){
   const x=side*edge
   for(let i=0;i<count;i++){
    const d=i*pitch
    if(runwayBlend(track,d))continue
    const r=rows[i],turn=-side*r.curvature
    const p=sym(d,x,.54)
    if(span[i]||Math.min(d,track.length-d)>=35&&turn>(gravel?.0065:.0031)||land.nearbyRiver(p[0],p[2])<14)
      rails.push({distance:d,side,xyz:p,bridge:!!span[i]})
   }
 }
 return {stage,pitch,edge,rails,poles}
}
