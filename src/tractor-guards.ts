import { fastNormals } from './fast-normals'
import { vehicleCanvas, vehicleDetail } from './vehicle-detail'
import * as T from 'three'
import type { Car, Tune } from './types'

interface Guard {
  radius: number
  start: number
  width: number
  axle: number
  centre: number
  height: number
}
const end = .939
const panel = 512

export function guardLip({radius, start, height, axle}: Guard) {
  const points:[number,number][] = []
  const count=vehicleDetail(24,32,48)
  for (const outer of [true,false]) {
    const r=radius-(outer ? .026 : .131)
    for(let i=0; i<=count; i++) {
      const a=start+(end-start)*(outer ? i : count-i)/count
      points.push([axle+r*Math.sin(a),height+r*Math.cos(a)])
    }
  }
  return points
}

// Lay out the artwork in developed metal. Across the sheet is X, positive
// down the page is towards the tail. Mirror the slashes, never the numbers.
function wrap(car: Car, tune: Tune, guard: Guard) {
  if (typeof document === 'undefined') return null
  const { canvas, ctx } = vehicleCanvas(512, 1024)
  if (!ctx) return null
  const c = ctx
  const scale = panel / guard.width
  const length = scale * guard.radius * (end - guard.start)
  const ink = '#0c121e', cream = '#fff4d9', white = '#f9faf6', hot = tune.accent
  const fill = (color: string, x: number, y: number, w: number, h: number) => {
    c.fillStyle = color
    c.fillRect(x,y,w,h)
  }
  function stripe(color: string, x: number, w: number) {
    fill(color,x,0,w,length)
  }
  function shape(color: string, ...coords: number[]) {
    c.beginPath()
    for (let i=0; i<coords.length; i+=2) c.lineTo(coords[i],coords[i+1])
    c.closePath()
    c.fillStyle = color
    c.fill()
  }
  function disc(r: number, color: string) {
    c.beginPath()
    c.arc(0,0,r,0,2*Math.PI)
    c.fillStyle = color
    c.fill()
  }
  const classic = car.id === 'massey'
  const hotrod = car.id === 'massey-rod'
  const rally = car.id === 'massey-rally'
  const puller = car.id === 'massey-super'
  for (const side of [-1,1]) {
    c.save()
    c.translate(256,0)
    c.scale(side * .5,1024 / length)
    c.beginPath()
    c.rect(0,0,panel,length)
    c.clip()
    stripe(car.paint,0,panel)
    stripe('#850f1a',0,28)
    stripe(hot,32,13)
    stripe(hot,455,17)
    stripe(ink,476,6)
    const y = length - .438 * guard.radius * scale
    if (classic) {
      stripe(cream,106,94)
      stripe(ink,116,10)
      stripe(hot,208,30)
      stripe(cream,250,12)
      stripe(cream,418,8)
    } else if (hotrod) {
      // Lowboy carries a scalloped flame on a candy-red base.
      for (const [x,k,color] of [[33,1,ink],[44,.95,cream],[52,.9,hot]] as const) {
        c.save()
        c.translate(x,0)
        c.scale(k,length/1024)
        c.beginPath()
        c.moveTo(0,0)
        c.lineTo(412,0)
        c.bezierCurveTo(457,166,269,252,353,525)
        c.bezierCurveTo(210,389,346,249,297,171)
        c.bezierCurveTo(343,392,105,397,211,687)
        c.bezierCurveTo(34,489,245,296,143,222)
        c.bezierCurveTo(182,337,5,414,77,606)
        c.bezierCurveTo(13,545,0,474,0,433)
        c.closePath()
        c.fillStyle = color
        c.fill()
        c.restore()
      }
      stripe(cream,458,9)
    } else if (rally) {
      // Broken diagonal bands across the two arches form a pair of peaks.
      shape(ink,44,0,44,y+145,244,y+11,418,y-562,195,y-305,321,y-819,131,y-603,131,0)
      shape(white,53,0,53,y+45,163,y-172,363,y-476,133,y-254,285,y-773,89,y-558,89,0)
      shape(hot,122,y-545,257,y-732,121,y-320,177,y-589)
      for (let i=0;i<3;i++) {
        const t = y-265+i*66
        shape(white,282,t+65,446,t-77,446,t-37,250,t+123)
      }
      stripe(white,423,9)
    } else if (puller) {
      shape(ink,46,0,247,0,129,y-342,434,y-781,278,y-49,166,length,55,length,218,y-375,45,y-27)
      shape(hot,55,0,150,0,90,y-266,357,y-625,117,y+75,190,y-309,53,y-60)
      shape(cream,360,y-633,449,y-790,293,y-103,264,y-157)
      for (let i=0;i<4;i++) {
        const x = 183+i*68
        shape(i%2 ? cream : hot,x,0,x+45,0,x-73,324,x-107,366)
      }
    } else {
      stripe(ink,77,129)
      stripe(white,67,10)
      stripe(hot,158,38)
      shape(ink,72,y-83,72,y-422,458,y-913,458,y-562,303,y-310,449,y-458,449,y-295,173,y+102)
      shape(hot,193,y-519,448,y-864,448,y-720,200,y-394)
      shape(white,285,y-281,449,y-502,449,y-470,285,y-257)
      c.save()
      c.translate(127,y-610)
      c.transform(1,-.61,0,1,0,0)
      for(let i=0;i<4;i++) for(let j=0;j<3;j++) {
        if ((i+j)%2===0) fill(white,i*59,j*59,59,59)
      }
      c.restore()
      for (let i=0; i<3; i++) {
        const x=234+i*69
        shape(i===2 ? white : hot,x,length-54,x+54,length-54,x+16,length-142,x-38,length-142)
      }
    }

    c.translate(258,y)
    c.scale(side,1)
    const round = classic || hotrod
    if (round) {
      disc(171,ink)
      disc(162,cream)
      disc(144,hotrod ? ink : car.paint)
      disc(136,hotrod ? ink : cream)
    } else {
      c.transform(1,0,-.17,1,0,0)
      fill(ink,-186,-122,372,244)
      fill(rally ? white : hot,-183,-102,366,207)
      if (!rally) fill(ink,-183,-88,366,181)
      fill(white,102,-102,81,14)
    }
    c.font=(round ? 'italic ' : '')+'900 185px Arial, sans-serif'
    c.textAlign='center'
    c.textBaseline='middle'
    c.fillStyle=classic || rally ? ink : white
    c.fillText('135',round ? -5 : 0,11,round ? 252 : 323)
    c.restore()
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

export function guardFinish(car: Car, tune: Tune, guard: Guard) {
  const map = wrap(car,tune,guard)
  // The base remains the factory red even when a saved livery uses blue.
  return new T.MeshStandardMaterial({
    name:'Rolled guards', color:map ? 0xffffff : car.paint, map,
    emissive:map ? 0xffffff : car.paint, emissiveMap:map, emissiveIntensity:.15,
    metalness:.24, roughness:.26, vertexColors:true,
  })
}

// A continuous rolled crown catches the sky. The return underneath stays
// darker and clears the lug envelope at full suspension travel.
export function curvedGuard(g: Guard, side: -1 | 1) {
  const positions: number[] = [], colors: number[] = [], uv: number[] = [], indices: number[] = []
  const w = g.width / 2, count = vehicleDetail(24,32,48)
  // Lateral offset, radial offset, reflected light, artwork coordinate.
  const section = [
    [-w,-.064,.33,0],[-w,-.015,.65,0],[-w+.009,.002,.94,.019],
    [-w+.032,.014,1,.056],[0,.023,1,.5],[w-.032,.014,1,.944],
    [w-.009,.002,.94,.981],[w,-.015,.65,1],[w,-.064,.33,1],
  ]
  const stride = section.length+2
  // Return and caps have their own vertices so the underside stays plain
  // red and their normals do not round over the cut edge of the sheet.
  const inside = (p:number) => {
    positions.push(positions[3*p],positions[3*p+1],positions[3*p+2])
    uv.push(side===1 ? .992 : .008, .5)
    colors.push(.26,.26,.26)
  }
  for (let i=0; i<=count; i++) {
    const t = i / count
    const a = g.start + (end - g.start) * t
    for (let j=0; j<section.length; j++) {
      const [x,dr,light,u] = section[j], r = g.radius + dr
      positions.push(g.centre * side + x,g.height + r * Math.cos(a),g.axle + r * Math.sin(a))
      const v = .01 + .98*u
      uv.push(side === -1 ? v*.5 : .5+v*.5,1.-t)
      colors.push(light,light,light)
    }
    inside(i*stride+section.length-1)
    inside(i*stride)
    if (i<count) for (let j=0; j<stride-1; j++) {
      if (j===section.length-1) continue
      const p = i*stride+j, q = p+1
      indices.push(p,p+stride,q,q,p+stride,q+stride)
    }
  }
  for (const row of [0,count]) {
    const cap=positions.length/3
    for (let j=0; j<section.length; j++) inside(row*stride+j)
    for (let j=1; j<section.length-1; j++) {
      if (row) indices.push(cap,cap+j+1,cap+j)
      else indices.push(cap,cap+j,cap+j+1)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  fastNormals(geometry)
  return geometry
}
