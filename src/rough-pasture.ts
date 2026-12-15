import { Color } from 'three'
import { onAirfieldRoad } from './airfield-fields'
import type { Frame } from './farm-kit'
import { plots } from './hay-plots'
import type { terrainFor } from './terrain-height'

// Working meadows have low swaths, not the exposed stony edges of the
// surrounding grazing land. Positions here use the hay map's Sæból origin.
const fields = plots.map(([,direction,,,ring]) => ({
  ring, direction,
  left: Math.min(...ring.map(p=>p[0])), right: Math.max(...ring.map(p=>p[0])),
  top: Math.min(...ring.map(p=>p[1])), bottom: Math.max(...ring.map(p=>p[1])),
}))
function mowing(x:number, z:number) {
  for (const field of fields) {
    const {left,right,top,bottom,ring} = field
    if (x<left || x>right || z<top || z>bottom) continue
    let inside=false
    for (let i=0,j=ring.length-1;i<ring.length;j=i++) {
      const [a,b]=ring[i], [c,d]=ring[j]
      if ((b>z)!==(d>z) && x<a+(z-b)*(c-a)/(d-b)) inside=!inside
    }
    if (inside) return field.direction
  }
}

// A visual interpretation of the rough pasture in docs/hayfields.md.
// Reuse the field-bank geometry and material so these distant details
// stay in a single draw and receive the same fog, lighting and snow.
export function roughPasture(land:ReturnType<typeof terrainFor>, world:Frame,
                             clear:(p:Frame,radius:number)=>boolean, east:number, south:number,
                             positions:number[], colors:number[], index:number[]) {
  const tint=new Color(), cells=new Set<number>()
  const {track}=land
  const visits=Math.min(108,Math.ceil(track.length/25))
  const frame=track.at(0)
  // Sample the whole lap before filling gaps. Geographic cell keys
  // prevent a hairpin from doubling the density on its inside bank.
  const end=Math.min(19_999,index.length/3+8_400)
  for (let i=0;i<visits;i++) {
    const {position,right}=track.at((i*.618033989%1)*track.length,frame)
    for (const offset of [78,-154,236,-325,139,-81,347,-229]) {
      if (index.length/3+40>end) return
      const column=Math.round((position.x-east+right.x*offset)/29)
      const row=Math.round((position.z-south+right.z*offset)/29)
      const id=column+4096*row
      if (cells.has(id)) continue
      cells.add(id)
      let seed=Math.imul(column,73856093)^Math.imul(row,19349663)
      const random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
      const u=column*29+22*(random()-.5), v=row*29+22*(random()-.5)
      // Keep the church lanes, working yards and the front of Brekka open.
      if ((u>-211 && u<139 && v>-59 && v<180) ||
          (u>863 && u<1053 && v>2444 && v<2571)) continue
      const x=east+u, z=south+v, y=land.height(x,z)
      if (y<5 || y>138 || land.nearbyRoad(x,z)<38 || land.nearbyRiver(x,z)<29 ||
          land.stripOffset(x,z)<67 || land.inYard(x,z,18) || !clear(world.ground(x,z),16)) continue
      const dx=land.height(x+4,z)-land.height(x-4,z)
      const dz=land.height(x,z+4)-land.height(x,z-4)
      const grade=Math.hypot(dx,dz)/8
      if (grade>.47) continue
      const cut=mowing(u,v)
      const angle=cut ? Math.atan2(cut[1],cut[0])
        : Math.atan2(-dx,dz)+.91*(random()-.5)
      const c=Math.cos(angle), s=Math.sin(angle)
      const rock=!cut && grade>.105 && random()<.72
      const warmth=random()
      const cover=cut ? 0x94915d : warmth<.33 ? 0x536f4d : warmth<.75 ? 0x62764a : 0x768357
      // An uneven cushion, with six individually grounded feet and two
      // offset high points. Bend neighbouring crests across the contour.
      const pieces=cut ? 2 : 2+Math.floor(3*random())
      for (let j=0;j<pieces;j++) {
        const shard=rock && j<2
        const along=j===0 ? 0 : (j%2 ? 1 : -1)*(2+random()*6.8)
        const across=j===0 ? 0 : (random()-.5)*(cut ? 3 : 9)
        const length=(shard ? 2.6 : 5.35)*(.55+.57*random())
        // Spread cut hay into a low, broad swath along the mowing line.
        const width=length*(cut ? .32 : .28+.41*random())
        const rise=(cut ? .43 : shard ? 1.75 : .73)*(.56+.57*random())
        const skew=cut ? 0 : .26*Math.sin(along+across)
        const a=positions.length/3
        let valid=true
        for (let k=0;k<(shard ? 10 : 8);k++) {
          const top=k>=6
          const stretch=.83+.29*random()
          const l=along+length*(top ? (k%2 ? .37 : -.43)*stretch : Math.cos(k*Math.PI/3)*stretch)
          const lip=shard ? (k<8 ? -.4 : .33) : 0
          const r=across+skew*(l-along)+width*(top ? lip+(shard ? .19 : .36)*(random()-.5) : Math.sin(k*Math.PI/3)*stretch)
          const px=x+c*l-s*r, pz=z+s*l+c*r
          if (onAirfieldRoad(land.runway,px,pz)) { valid=false; break }
          const h=land.height(px,pz)
          // Let one end of the moss taper into its bank. Keep the same
          // footprint and random sequence for every neighbouring patch.
          const lowEnd=!shard && !cut && k===(skew<0 ? 6 : 7)
          const lift=top ? rise*(.81+.32*random())*(lowEnd ? .46 : 1) : -.28-.19*grade
          positions.push(px,h+lift,pz)
          tint.setHex(top ? shard ? 0x77766d : cover : shard ? 0x393937 : 0x304233)
            .multiplyScalar(top ? .82+.53*random() : .61+.28*random())
          if (lowEnd) tint.multiplyScalar(.64)
          colors.push(tint.r,tint.g,tint.b)
        }
        if (!valid) {
          positions.length=colors.length=3*a
          continue
        }
        index.push(a,a+5,a+7, a+5,a+6,a+7, a+5,a+4,a+6, a+4,a+3,a+6)
        if (shard) {
          // The upper edge splits into a chipped shelf on the rocky flank.
          index.push(a+3,a+2,a+8, a+3,a+8,a+6, a+2,a+9,a+8, a+2,a+1,a+9,
                     a+1,a,a+9, a,a+7,a+9, a+6,a+8,a+9, a+6,a+9,a+7)
        } else {
          index.push(a+3,a+2,a+6, a+2,a+7,a+6, a+2,a+1,a+7, a+1,a,a+7)
        }
      }
    }
  }
}
