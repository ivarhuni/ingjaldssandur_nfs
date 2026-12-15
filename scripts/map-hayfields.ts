// From the project root, run node_modules/.bin/tsx scripts/map-hayfields.ts.
// This drawing uses the game's estimated patches and the survey layers, never the race splines.
import { writeFileSync } from 'node:fs'
import { airstrip } from '../src/airstrip'
import { elevation } from '../src/elevation'
import { plots } from '../src/hay-plots'
import { coastline, rivers } from '../src/terrain-hydrography'
import { surveyRoads, tracks } from '../src/tracks'

type Point = readonly [number, number]
const scale = 0.32
const angle = 18.75 * Math.PI / 180
const c = Math.cos(angle), s = Math.sin(angle)
const ox = 170, oy = 340

function local([x,z]:Point): Point {
  return [ox + scale * (c*z + s*x), oy + scale * (s*z - c*x)]
}

function geo([lon,lat]:Point): Point {
  return local([(lon + 23.7049)*45400, (66.0572 - lat)*111500])
}

function height(x:number,y:number): number {
  const south = (c*(x-ox) + s*(y-oy)) / scale
  const east = (s*(x-ox) - c*(y-oy)) / scale
  return elevation(66.0572 - south/111500, -23.7049 + east/45400)
}

const xy = (p:Point) => p.map(n=>Number(n.toFixed(1))).join(',')
const path = (points:readonly Point[]) => 'M' + points.map(p=>xy(geo(p))).join('L')
const ink = '#0e1c22', blue = '#61d2da', white = '#f5f1e1', red = '#ff674d'

// Interpolate 25 m isolines in the final projection. Split ambiguous saddles
// according to their centre height so the lines do not cross one another.
function contours() {
  const step = 10
  const strips = ['', '']
  const rows = Array.from({length: 52}, (_,j) =>
    Array.from({length: 161}, (_,i) => height(i*step,80+j*step)))
  for (let j=0;j<51;j++) for (let i=0;i<160;i++) {
    const x = i*step, y = 80+j*step
    const h = [rows[j][i],rows[j][i+1],rows[j+1][i+1],rows[j+1][i]]
    const corners = [[x,y],[x+step,y],[x+step,y+step],[x,y+step]]
    for (let level = (1+Math.floor(Math.min(...h)/25))*25; level<=Math.max(...h);level+=25) {
      const ends:string[] = []
      for (let k=0;k<4;k++) {
        const next = (k+1)%4
        if ((h[k] < level) === (h[next] < level)) continue
        const t = (level-h[k])/(h[next]-h[k])
        const at = (a:number) => corners[k][a]*(1-t) + corners[next][a]*t
        ends.push(xy([at(0),at(1)]))
      }
      if (ends.length===4 && (h[0]<level) !== (h.reduce((a,b)=>a+b,0)<4*level))
        ends.push(ends.shift()!)
      for (let k=0;k<ends.length;k+=2) strips[Number(level%100===0)] += 'M'+ends[k]+'L'+ends[k+1]
    }
  }
  return strips.map((d,i)=>`<path fill="none" stroke="#76a59b" stroke-width="${i?1.6:1}" opacity="${i ? .47 : .25}" d="${d}"/>`).join('\n')
}

const fields = plots.map(([name,[dx,dz],warmth,cut,points],i)=>{
  const direction = Math.atan2(s*dz-c*dx,c*dz+s*dx)*180/Math.PI
  const [r,g,b] = [99+132*warmth,159+34*warmth,109-15*warmth].map(Math.round)
  const d = 'M'+points.map(p=>xy(local(p))).join('L')+'Z'
  return `<g><title>${name}</title>
<pattern id="rows${i}" patternTransform="rotate(${direction.toFixed(1)})" patternUnits="userSpaceOnUse" width="5" height="5">
<rect width="5" height="5" fill="rgb(${r},${g},${b})"/>
<rect width="5" height="1.8" fill="#283b28" opacity="${(0.45*cut).toFixed(2)}"/></pattern>
<path d="${d}" fill="url(#rows${i})" stroke="#e8efae" stroke-width=".8"/></g>`
}).join('\n')

// Label end points for this crop. The dots always use the game pins.
const labels: Record<string,Point> = {
  saebol:[75,275], 'saebol-1':[87,473], 'saebol-3':[300,445], airport:[400,215],
  astun:[553,483], vonarland:[664,539], alfadalur:[933,539], villingadalur:[880,153],
  brekka:[1006,209], hraun:[1210,487], hals:[1495,501],
}
const pins = tracks.map(track=>{
  const [x,y] = geo([track.lon,track.lat])
  const [tx,ty] = labels[track.id]
  const dot = xy([x,y])
  const d = `M${dot}L${tx},${ty+(ty<y?13:-13)}`
  return `<g><path d="${d}" stroke="${ink}" stroke-width="3"/><path d="${d}" stroke="${white}" stroke-width="1.25"/>
<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6.3" fill="${red}" stroke="${white}" stroke-width="2.4"/>
<text x="${tx}" y="${ty+7}" text-anchor="middle" class="place">${track.name}</text></g>`
}).join('\n')
const roads = surveyRoads.map((line,i)=>{
  const d = path(line)
  return `<path d="${d}" stroke="${ink}" stroke-width="${i?3.6:7}"/><path d="${d}" stroke="${white}" stroke-width="${i?1.6:4}"/>`
}).join('\n')

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="688" viewBox="0 0 1600 688" role="img" aria-labelledby="title desc">
<title id="title">Ingjaldssandur · The hayfields of Need For Sandur</title>
<desc id="desc">From the coast and Sæból on the left, follow Road 624 inland past Flugvöllur and Ástún. The road crosses Áin near Brekka, then passes Hraun. The shaded plots show the direction of the cut in the game.</desc>
<style>
text{font-family:Arial,Helvetica,sans-serif;fill:${white}}
.place{font-weight:bold;font-size:23px;paint-order:stroke;stroke:${ink};stroke-width:6;stroke-linejoin:round}
.key{font-size:18px;font-weight:bold;letter-spacing:.4px}
.meta{font-size:14px;letter-spacing:2.8px;font-weight:bold}
</style>
<defs><clipPath id="map"><rect y="86" width="1600" height="500"/></clipPath></defs>
<rect width="1600" height="688" fill="${ink}"/>
<path d="M37 61l12-36h13L50 61zm19 0l12-36h6L62 61z" fill="${red}"/>
<text x="95" y="56" font-size="37" font-weight="bold">Ingjaldssandur</text>
<text x="1564" y="49" class="meta" text-anchor="end">NEED FOR SANDUR   /   ${plots.length} HAYFIELDS</text>
<g clip-path="url(#map)">
<rect y="86" width="1600" height="500" fill="#193836"/>
${contours()}
<path d="${path(coastline)}L-1700,-1500L-1700,2000Z" fill="#0c4057" stroke="#f4dfac" stroke-width="5"/>
${fields}
<g fill="none" stroke="${blue}" stroke-linecap="round" stroke-linejoin="round">
${rivers.map((line,i)=>`<path d="${path(line)}" stroke-width="${i?1.7:5}"/>`).join('\n')}
</g>
<path d="${path([airstrip.south,airstrip.north])}" stroke="#d19165" stroke-width="${airstrip.width*scale}"/>
<g stroke-linejoin="round" stroke-linecap="round" fill="none">${roads}</g>
${pins}
<text x="600" y="165" class="place" style="fill:${blue}">Áin</text>
<g transform="translate(1353,252)"><rect x="-26" y="-15" width="52" height="30" rx="5" fill="${white}"/>
<text y="7" text-anchor="middle" font-size="20" font-weight="bold" style="fill:${ink}">624</text></g>
<g transform="translate(89,157) rotate(${angle*180/Math.PI})">
<path d="M-28 0L26 -11L14 0L26 11Z" fill="${white}"/><path d="M-28 0H14L26 11Z" fill="#89b6b8"/></g>
<text x="39" y="148" class="key">N</text>
<g transform="translate(141,548)"><path d="M0 -7V0H160V-7M80 -5V0" fill="none" stroke="${white}" stroke-width="3"/>
<text y="-16" class="key">500 m</text></g></g>
<g class="key" transform="translate(40,620)">
<circle r="6" cy="-5" fill="${red}" stroke="${white}" stroke-width="2"/><text x="18">Course location</text>
<path d="M207 -6h35" stroke="${white}" stroke-width="4"/><text x="255">Road 624</text>
<path d="M396 -6h35" stroke="#d19165" stroke-width="8"/><text x="446">Airstrip</text>
<path d="M565 -6h35" stroke="${blue}" stroke-width="4"/><text x="615">Water</text>
<path d="M721 1l8-15m-1 15 8-15m-1 15 8-15m-1 15 8-15" stroke="#cae494" stroke-width="4"/><text x="767">Mowing direction</text>
<text x="1524" text-anchor="end" style="fill:#b3c7c2">Approximate in-game plots</text>
</g>
<text x="40" y="663" font-size="16" style="fill:#a9c0bd">Adapted from ÍslandsDEM and IS 50V · Náttúrufræðistofnun · CC BY 4.0     /     © OpenStreetMap contributors · ODbL     /     Contour interval 25 m</text>
</svg>\n`
writeFileSync('docs/images/hayfields/plots.svg', svg)
