import * as T from 'three'
import { begun, finished, notAhead } from './ahead'
import { plots } from './hay-plots'
import { rowsGLSL } from './hay-rows'
import { advance, type Steps } from './steps'

// Two metres per texel. Shearing the atlas along the valley keeps it
// narrow even though the upper plots lie well east of the lower ones.
const width=512, height=2048, shear=.32, west=-384, north=-160
let pixels:Uint8Array<ArrayBuffer> | undefined

// Clip each edge to a scanline with a 20.5 m margin before measuring
// distances. Most of each long meadow needs only a flat fill. The sorted
// crossing pairs handle the concave plots that wrap around the yards.
const reach=20.5
function* paintFields():Steps<Uint8Array<ArrayBuffer>> {
  const data=new Uint8Array(width*height*4)
  const distances=new Float64Array(width)
  const crossings:number[]=[]
  for(const [, [dx,dz],warmth,cut,ring] of plots) {
    const heading=Math.round((Math.atan2(dz,dx)/Math.PI+.5)*127)
    const tint=Math.round(warmth*255), cutAmount=Math.round(cut*255)
    const edges=ring.map(([x,z],i)=>{
      const [u,v]=ring[(i+1)%ring.length]
      const a=u-x, b=v-z
      return {x,z,a,b,v,inverse:1/(a*a+b*b)}
    })
    const us=ring.map(([x,z])=>(x-shear*z-west)*.5)
    const vs=ring.map(([,z])=>(z-north)*.5)
    const start=Math.floor(Math.min(...us))-3, end=Math.ceil(Math.max(...us))+3
    const top=Math.floor(Math.min(...vs))-3, bottom=Math.ceil(Math.max(...vs))+3
    for(let row=top;row<bottom;row++) {
      if(row%8===0)yield
      const z=north+row*2+1, shift=west+shear*z+1
      crossings.length=0
      distances.fill(reach*reach,start,end)
      for(const e of edges) {
        if(z<Math.min(e.z,e.v)-reach || z>Math.max(e.z,e.v)+reach)continue
        const v=z-e.z
        if((e.z>z)!==(e.v>z)) crossings.push(e.x+e.a*v/e.b)
        const a=e.b===0?0:Math.max(0,Math.min(1,(v-reach)/e.b))
        const b=e.b===0?1:Math.max(0,Math.min(1,(v+reach)/e.b))
        const l=Math.max(start,Math.ceil((e.x+Math.min(a*e.a,b*e.a)-reach-shift)*.5))
        const r=Math.min(end-1,Math.floor((e.x+Math.max(a*e.a,b*e.a)+reach-shift)*.5))
        for(let col=l;col<=r;col++) {
          const u=col*2+shift-e.x
          const t=Math.max(0,Math.min(1,(u*e.a+v*e.b)*e.inverse))
          const ax=u-t*e.a, az=v-t*e.b
          distances[col]=Math.min(distances[col],ax*ax+az*az)
        }
      }
      crossings.sort((a,b)=>a-b)
      let edge=0
      for(let col=start;col<end;col++) {
        while(edge<crossings.length && col*2+shift>=crossings[edge])edge++
        const inside=edge%2===1
        const nearest=distances[col]
        if(!inside && nearest>=25) continue
        const value=Math.round(50+(inside?10:-10)*Math.sqrt(nearest))
        const i=4*(row*width+col)
        if(value<=data[i])continue
        data[i]=value
        data[i+1]=heading
        data[i+2]=tint
        data[i+3]=cutAmount
      }
    }
  }
  return data
}

// Share the existing menu preparation budget. A driver who launches
// immediately finishes the same print synchronously during loading.
let pending:ReturnType<typeof paintFields> | undefined, failed=false
export function prepareHay(budgetMs:number) {
  if(pixels || failed && budgetMs!==Infinity)return true
  const print=pending
  // One that throws is no longer there to be finished.
  pending=undefined
  if(budgetMs===Infinity) pixels=finished(print,paintFields,'hay meadows')
  else try {
    const steps=print??begun('hay',paintFields()), step=advance(steps,budgetMs)
    if(step.done) pixels=step.value
    else pending=steps
  } catch(error) {
    failed=true
    notAhead('hay meadows',error)
  }
  return !pending
}

/** Metres inside the edge of the nearest hay plot (-5 far from any), x and z from the valley's own origin. */
export function hayAt(x:number, z:number) {
  prepareHay(Infinity)
  const px=x+676.46, pz=z+1917.8
  const col=Math.floor((px-shear*pz-west)/2), row=Math.floor((pz-north)/2)
  if(col<0 || row<0 || col>=width || row>=height)return -5
  const value=pixels![4*(row*width+col)]
  return value ? value/10-5 : -5
}

export function hayTexture() {
  // Each scene owns its sampler. Only the immutable field print is shared.
  prepareHay(Infinity)
  const map=new T.DataTexture(pixels!,width,height)
  map.name='Ingjaldssandur · hay meadows'
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

// Keep the print fixed in valley coordinates as courses change. Distances
// and angles describe the path of each pass. Wind changes the highlights
// on the stems without sliding the rows or the ground beneath them.
export const hayGLSL=/* glsl */`
  uniform sampler2D hay;
  // What hayfields() has found: 1 inside a plot, and 1 on the uncut strip along its edge.
  vec2 hayLie = vec2(0.);
  ${rowsGLSL}
  vec3 hayfields(vec3 original, vec2 base, float area, float gust, float range,
                 vec4 broad, vec4 mottle, vec4 turf, float gritLight) {
    vec2 p = base + vec2(676.46,1917.8);
    vec2 uv = (vec2(p.x - ${shear} * p.y,p.y) - vec2(${west}.,${north}.)) / vec2(${2*width}.,${2*height}.);
    vec2 dx = dFdx(uv), dy = dFdy(uv);
    vec2 px = dFdx(p), py = dFdy(p);
    float footprint = max(length(px),length(py));
    if (area < .001 || range > 2700.) return original;
    #if defined(HIGH_PASTURE) && !defined(WINTER)
      // Stretched clumps of moss and sunlit bent grass, a visual interpretation
      // of the uncut ground beyond the verges. Keep the stems rooted while
      // the same gust as the roadside grass picks out the higher crowns.
      mat2 axis = mat2(.936,.352,-.352,.936);
      vec2 scale = vec2(137.,387.);
      vec2 fold = (axis*p + 23.*broad.gr + 3.8*mottle.rg) / scale;
      vec4 roots = textureGrad(noiseMap,fold,(axis*px)/scale,(axis*py)/scale);
      float crown = .88*(roots.r-.49) + .43*(roots.g-.56) + .37*(broad.r-.49)
                  + .41*(mottle.r-.49) + .12*(roots.a-.5);
      float hollow = 1. - smoothstep(-.16,.035,crown);
      float straw = smoothstep(.02,.21,crown);
      float sheen = (gust-.31) * (.14 + .13*straw);
      vec3 grass = 1. + sheen + vec3(.24,.11,.04)*straw - vec3(.27,.16,.05)*hollow;
      original *= mix(vec3(1.),grass,area * (1. - smoothstep(780.,1680.,range)));
    #endif
    if (any(lessThan(uv,vec2(0.))) || any(greaterThan(uv,vec2(1.)))) return original;
    vec4 tile = textureGrad(hay,uv,dx,dy);
    if (tile.r < .048) return original;
    float age = tile.b;
    float strength = tile.a;
    float edge = tile.r * 25.5 - 5.;
    float soil = 1.21 * (turf.r - .49) + .71 * (mottle.g - .43) + 2.1 * gritLight;
    float margin = edge + soil + .86 * (broad.g - .45);
    float interior = smoothstep(-.14,2.53,margin);
    float rim = smoothstep(-2.7,.08,margin) * (1. - interior);
    hayLie = area * vec2(interior,rim);

    // On the longer straight runs the rows change direction between
    // plots. Near the headland a couple of passes follow the perimeter.
    float swath = 0.;
    #if defined(HIGH_PASTURE) && !defined(WINTER)
    if (edge > 0. && footprint < 16.) {
      // Heading and tool width are discrete per field. Their mip average
      // would swing the rows as the camera moved towards a boundary.
      vec2 tool = textureLod(hay,uv,0.).gb;
      float angle = (floor(tool.x*255.+.5)/127.-.5)*PI;
      vec2 row = vec2(-sin(angle),cos(angle));
      float width = 3.62 + 1.32*tool.y;
      // Filter across, not along, the cut. From a low chase camera the
      // long direction often spans several metres in a single pixel.
      float span = length(vec2(dot(row,px),dot(row,py))) / width;
      float pass = dot(p,row) + 2.3*broad.r + .62*mottle.g + .2*soil;
      float lane = pass*(2.*PI/width);
      float reach = smoothstep(4.5,10.5,margin);
      float cut = cos(lane);
      float lift = (.135*cut - .083*sin(lane)) * (1. - smoothstep(.18,.52,span));
      float ridge = smoothstep(.51,.98,cut) * (1. - smoothstep(.05,.26,span));
      // Neighbouring passes lay the grass in opposite directions. Only
      // the alternating sheen remains when the narrower raked lip fades.
      float sweep = .096*sin(.5*lane) * (1. - smoothstep(.34,.94,span));
      float turn = .129*cos(1.58*(edge + .42*soil)) * (1. - smoothstep(.65,2.,footprint));
      float intact = .59 + .57*smoothstep(.29,.68,roots.a+.62*crown);
      swath = mix(turn,sweep+lift+.142*ridge,reach) * intact * (1. - smoothstep(7.,16.,footprint));
    }
    #else
    float detail = 1. - smoothstep(.72,2.1,footprint);
    if (detail > .001 && edge > 0.) {
      float angle = (floor(tile.g*255.+.5)/127.-.5)*PI;
      vec2 row = vec2(-sin(angle),cos(angle));
      float pass = dot(p,row) + 3.2*broad.r + .99*mottle.g + .41*soil;
      float stepSize = 3.45 + 1.17*age;
      float lane = pass * (2.*PI/stepSize);
      float turn = (edge + .47*soil) * 1.58;
      float reach = smoothstep(3.8,10.5,edge + 2.3 * (mottle.r-.5));
      float crest = mix(cos(turn),cos(lane),reach);
      float tilt = mix(sin(turn),sin(lane),reach);
      float ridge = smoothstep(.45,.99,crest) * (1. - smoothstep(.23,.79,footprint));
      swath = (.067*crest - .046*tilt + .053*ridge - .014) * detail;
    }
    #endif
    // The same wind is much less conspicuous on close-cut fields. Older
    // swaths have warmer stubble, the taller uncut rims stay dark green.
    vec3 crop = mix(vec3(.742,.925,.773),vec3(1.179,1.081,.83),age);
    #if defined(DAY) && defined(HIGH_PASTURE) && !defined(WINTER)
      // Upright clumps break up the raked sheen near the headlands on the
      // low coastal fields. Reuse the mip-filtered root and soil prints.
      float lip = (1.-smoothstep(15.,29.,point.y)) * (1.-smoothstep(6.,21.,edge)) * (1.-smoothstep(110.,330.,range));
      float upright = smoothstep(.21,.72,roots.a + 1.1*crown + .38*soil);
      swath = mix(swath,.185*(upright-.62),lip*(.94-.42*upright));
      crop *= 1.-.12*lip*gust*(1.-upright);
    #endif
    #if defined(DAY) && defined(HIGH_PASTURE) && !defined(WINTER) && !defined(DESCENT)
      // At grazing angles, break the sheen of mown grass with standing
      // tufts and damp hollows. Keep the elongated ground-space
      // footprint of a chase-camera pixel for both filtered samples.
      float meadow = (1.-smoothstep(16.,29.,point.y)) * smoothstep(18.,39.,range)
                   * (1.-smoothstep(145.,288.,range)) * (1.-smoothstep(5.,16.,footprint));
      if (meadow > .001) {
        mat2 turn = mat2(.721,.693,-.693,.721);
        vec2 tuft = turn*p + 2.1*roots.gr + 1.7*mottle.rg;
        vec2 sx = turn*px, sy = turn*py;
        vec4 grass = textureGrad(noiseMap,tuft/25.,sx/25.,sy/25.);
        vec2 stand = vec2(96.,68.);
        vec4 wet = textureGrad(noiseMap,tuft/stand,sx/stand,sy/stand);
        float straw = smoothstep(.16,.81,grass.a+.57*(grass.g-.56)+.38*(wet.r-.49));
        float sod = smoothstep(.11,.74,wet.a+.33*(roots.g-.56)-.21*straw);
        vec3 tips = vec3(.69,.78,.88) + vec3(.47,.42,.28)*straw - vec3(.31,.24,.08)*sod;
        swath *= 1.-meadow*(.95-.53*straw);
        crop *= mix(vec3(1.),tips,meadow);
      }
    #endif
    float ripple = (gust-.31) * (.055 + .052*(1.-age));
    crop *= .987 + swath + .27*gritLight + .109*(mottle.r-.5) + ripple;
    // At a grazing angle keep each larger field readable after individual
    // swaths disappear. The warm cuts alternate with cool, taller grass.
    float vista = smoothstep(95.,450.,range);
    vec3 fringe = vec3(.64,.82,.65) * (1.+.28*soil+.18*(gust-.31));
    #if defined(HIGH_PASTURE) && !defined(WINTER)
      // Golden stubble against uncut seams and cool newly mown ground.
      crop *= 1. + (age-.52)*vec3(.36,.19,-.062);
      vista = .48 + .52*vista;
    #endif
    // Whoever looks down from the air sees between the stalks: there the ripe fields were a shout of yellow.
    vista *= 1. - .65 * smoothstep(.10,.35,(cameraPosition.y - point.y) / range) * smoothstep(40.,90.,range);
    crop *= 1. + vista * (age-.44) * vec3(.86,.5,-.21);
    #if defined(HIGH_PASTURE) && !defined(WINTER)
      // Where the hay lies in rows the meadow piles it up (meadow.ts). From afar and from the air it is this.
      if (edge > 5. && footprint < 5.) {
        float lying = hayRow(p,textureLod(hay,uv,0.).ga,edge,broad,mottle) * (1. - smoothstep(1.4,5.,footprint));
        crop = mix(crop,vec3(2.25,1.62,2.0) * (.86 + .5*(turf.r-.5)),.85*lying);
      }
    #endif
    float headland = smoothstep(-3.4,.1,margin) * (1. - smoothstep(.2,4.4,margin));
    float amount = area * (1. - smoothstep(1240.,2700.,range));
    return original * (1.+amount*(strength*interior*(crop-1.) + (.32+.42*strength)*rim*(fringe-1.)
                    - headland * vista * vec3(.22,.17,.24)));
  }
`
