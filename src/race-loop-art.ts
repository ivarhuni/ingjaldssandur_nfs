import { fastNormals } from './fast-normals'
import * as T from 'three'
import { Craft, coral, ink, snow, type Point } from './race-festival-kit'
import { applyRaceLoop, loopHalfWidth, loopStations } from './race-loops'
import { raceStunts } from './race-stunts'
import type { SceneState } from './replay'
import { terrainFor } from './terrain-height'
import type { Track } from './types'

const alloy = 0x849cac, ice = 0x7feaff
const columns = 7
const keyWidth = (half:number) => 2*(half-1.28)/columns

// One draw for the temporary steel deck, truss, piers and inset lamps.
// The two texture coordinates are signed distance across and metres along
// the running surface, so the lighting does not stretch at the crossover.
function finish(half:number, keys:number[], pressure:Float32Array) {
  const paint = new T.MeshStandardMaterial({vertexColors:true, roughness:.53, metalness:.26})
  paint.customProgramCacheKey = () => 'festival-loop'
  paint.onBeforeCompile = shader => {
    shader.uniforms.loopWidth = {value:half}
    shader.uniforms.keyWidth = {value:keyWidth(half)}
    shader.uniforms.keyAlong = {value:keys}
    shader.uniforms.keyPressure = {value:pressure}
    const varyings = 'varying vec4 trim; varying vec2 deck;\n'
    shader.vertexShader = varyings + 'attribute vec4 silk;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', /* glsl */`
        #include <begin_vertex>
        trim = silk;
        deck = uv;
      `)
    shader.fragmentShader = varyings + /* glsl */`
      uniform float loopWidth, keyWidth;
      uniform vec3 keyAlong, keyPressure[${columns}];
    ` + shader.fragmentShader
      .replace('#include <color_fragment>', /* glsl */`
        #include <color_fragment>
        totalEmissiveRadiance += trim.rgb;
        if (trim.w > .5) {
          float x = abs(deck.x);
          float along = deck.y;
          float edge = loopWidth - x;
          float pixel = max(fwidth(deck.x),fwidth(along));
          float aa = clamp(.56 * pixel,.003,.16);
          vec3 steel = vec3(.17,.23,.3);
          vec3 red = vec3(.97,.055,.009);
          vec3 white = vec3(.86,.96,1.);
          vec3 blue = vec3(.061,.74,1.);
          float dash = abs(mod(along,6.)-3.);
          float block = smoothstep(1.5-aa,1.5+aa,dash);
          if (trim.w < 1.5) {
            // Deck plates have recessed joints, diamond tread and fasteners.
            vec2 plate = abs(mod(deck,vec2(2.4,3.))-vec2(1.2,1.5));
            float fine = 1. - smoothstep(.03,.13,pixel);
            float joint = 1. - smoothstep(.014-aa,.014+aa,min(plate.x,plate.y));
            float bolt = 1. - smoothstep(.046-aa,.046+aa,length(plate-.106));
            vec2 diamond = abs(fract(vec2(x+along,x-along)*6.)-.5);
            float tooth = smoothstep(.31,.4,diamond.x+diamond.y);
            diffuseColor.rgb *= 1. + fine * (.19*tooth - .62*joint);
            diffuseColor.rgb += steel * bolt * fine;

            // Seven rounded brass tongues across the steel deck. The same
            // countersunk pins and bevels remain when motion is off.
            vec3 gap = abs(keyAlong - along);
            float gleam = 0.;
            if (min(gap.x,min(gap.y,gap.z)) < 1.7 && edge > 1.15) {
              int row = gap.x<1.7 ? 0 : gap.y<1.7 ? 1 : 2;
              float centre = clamp(floor(deck.x/keyWidth+.5),-3.,3.);
              int col = int(centre+3.);
              vec2 key = vec2(deck.x-centre*keyWidth,along-keyAlong[row]);
              vec2 d = abs(key)-vec2(.5*keyWidth-.34,1.24);
              float inset = .26 - length(max(d,0.)) - min(max(d.x,d.y),0.);
              float bevel = smoothstep(.075-aa,.075+aa,inset);
              float face = smoothstep(.18-aa,.18+aa,inset);
              // Broad satin reflection across the face. Give the rolled
              // edge a bright and a dark side, following the rounded ends.
              float sheen = 1.-smoothstep(.03,.78,abs(key.x+.39-key.y*.24));
              vec3 brass = mix(vec3(.34,.168,.046),vec3(.62,.375,.096),.5+.48*deck.x/loopWidth);
              brass = mix(brass*(1.-.18*key.x),vec3(.91,.71,.38),.57*sheen);
              vec2 slope = max(d,0.)*sign(key);
              float light = smoothstep(-.14,.14,dot(slope,vec2(-1.,.84)));
              vec3 lip = mix(steel*.41,vec3(1.,.87,.59),light);
              vec3 cap = mix(vec3(.018,.026,.042),lip,bevel);
              cap = mix(cap,brass*smoothstep(.09,.27,inset),face);
              vec2 pin = key-vec2(0.,key.y<0.?-.96:.96);
              float socket = 1.-smoothstep(.212-aa,.212+aa,length(pin));
              float glint = 1.-smoothstep(.014-aa,.077+aa,length(pin+vec2(.053,-.047)));
              vec3 head = mix(steel*.43,white,smoothstep(-.12,.11,-pin.x+.45*pin.y));
              cap = mix(cap,steel*.17,socket);
              cap = mix(cap,head+.6*glint,1.-smoothstep(.157-aa,.157+aa,length(pin)));
              diffuseColor.rgb = mix(diffuseColor.rgb,cap,smoothstep(-aa,aa,inset));
              gleam = keyPressure[col][row]*bevel*(.69+.31*sheen)*(1.-.76*socket);
            }

            // Twin rows of climbing arrows leave the centre clear. Their
            // cool tips repeat on the crown, where the lamps face down.
            float arm = abs(edge - 3.);
            float wing = 1. - smoothstep(1.52-aa,1.52+aa,arm);
            float head = mod(along+arm*.78,12.)-6.;
            float arrow = wing * (1.-smoothstep(.48-aa,.48+aa,abs(head)));
            vec3 enamel = mix(red,white,smoothstep(.08-aa,.08+aa,head));
            diffuseColor.rgb = mix(diffuseColor.rgb,enamel,arrow);
            totalEmissiveRadiance += enamel * arrow * .55;
            totalEmissiveRadiance += vec3(.78,.32,.055) * gleam * (1.-arrow);
            float line = 1. - smoothstep(.08-aa,.08+aa,abs(edge-1.09));
            float rib = 1. - smoothstep(.88-aa,.88+aa,edge);
            diffuseColor.rgb = mix(diffuseColor.rgb,mix(red,white,block),rib);
            totalEmissiveRadiance += blue * (line + .24*exp(-edge*.86));
            // A reflected wash from the two rails picks the dark silhouette
            // of a car out against the shaded upper half of the ring.
            totalEmissiveRadiance += .065*diffuseColor.rgb + steel*(trim.w-1.)*.76;
          } else if (trim.w < 2.5) {
            // Segmented reflectors along the outside of the steel channel.
            diffuseColor.rgb = mix(red,white,block);
            totalEmissiveRadiance += .24*diffuseColor.rgb;
          } else {
            // Outward-facing marker lights on the ribs. The first view up
            // the runway is of the back of the returning strand.
            float spar = 1.-smoothstep(.24-aa,.24+aa,abs(edge-1.6));
            float inset = 1.-smoothstep(.19-aa,.19+aa,abs(edge-2.2));
            float lens = smoothstep(1.7-aa,1.7+aa,dash);
            diffuseColor.rgb += spar*red + inset*steel;
            totalEmissiveRadiance += .041*steel + .38*spar*red + .76*inset*lens*blue;
          }
        }
      `)
  }
  return paint
}

function build(track:Track, start:number, end:number, root:T.Group) {
  const p = new Craft(), half = loopHalfWidth(track)
  const segments = Math.ceil((end-start)*1.5)
  let length = 0, last:T.Vector3|undefined
  const rows = Array.from({length:segments+1},(_,i)=>{
    const distance = start + (end-start)*i/segments
    const frame = track.at(distance)
    applyRaceLoop(track,distance,frame)
    const {position, right, forward} = frame
    const up = right.clone().cross(forward)
    if (last) length += position.distanceTo(last)
    last = position
    const foot = Math.min(distance-start,end-distance)
    const taper = T.MathUtils.smoothstep(foot,0,6)
    const at = (x:number,y:number) => position.clone().addScaledVector(right,x)
      .addScaledVector(up,y>0 ? y*taper : y)
    return {length,forward,at}
  })
  // Trace the closed cross-section clockwise as seen on approach. Divide
  // the top across lanes too, so the triangles follow the twist of the deck.
  function band(hex:number, x0:number,y0:number, x1:number,y1:number, across=1, pattern=0) {
    const g = new T.PlaneGeometry(1,1,across,segments)
    const {position,uv} = g.attributes
    for (let i=0;i<=segments;i++) for (let k=0;k<=across;k++) {
      const j = i*(across+1)+k
      const x = T.MathUtils.lerp(x0,x1,k/across)
      const point = rows[i].at(x,T.MathUtils.lerp(y0,y1,k/across))
      position.setXYZ(j,point.x,point.y,point.z)
      uv.setXY(j,x,rows[i].length)
    }
    fastNormals(g)
    const silk = p.add(hex,g)
    if (pattern) for (let j=0;j<silk.count;j++) {
      const shade = pattern===1 ? Math.max(0,-g.attributes.normal.getY(j)) : 0
      silk.setW(j,pattern+.4*shade)
    }
  }

  band(0x495e70, half,0,-half,0,10,1)
  band(0x243447, -half,-.52, half,-.52,3,3)
  for (const side of [-1,1]) {
    const x = side*half, lip = x-side*.26
    const edge = (color:number, x0:number,y0:number, x1:number,y1:number, pattern=0) => {
      if (side>0) band(color,x0,y0,x1,y1,1,pattern)
      else band(color,x1,y1,x0,y0,1,pattern)
    }
    edge(coral,x,-.52,x,.18,2)
    p.shine(ice,1.18)
    edge(ice,x,.18,lip,.32)
    p.shine()
    edge(ink,lip,.32,lip,0)
  }

  // An open triangular web carries the two edge channels. Its outside
  // chord also traces the complete ring from the far side of the valley.
  const bays = Math.ceil(length/6)
  const at = (t:number,x:number,h:number) => rows[Math.round(t*segments)].at(x,h).toArray()
  for (let i=0;i<bays;i++) {
    const a=i/bays, b=(i+1)/bays
    p.bar(alloy,.17,at(a,-half,-.56),at(a,half,-.56),6)
    for (const side of [-1,1]) {
      const x=side*(half-.14)
      const joint=at((a+b)/2,x,-1.76)
      p.bar(alloy,.12,at(a,x,-.51),joint,5)
      p.bar(alloy,.12,at(b,x,-.51),joint,5)
      p.shine(0x0c79ac,.46)
      p.bar(0x186b8f,.22,at(a,x,-1.76),at(b,x,-1.76),6)
      p.shine()
    }
  }

  // Footings use the rendered terrain, including the cut beside the strip.
  const ground = terrainFor(track)
  function shoe(head:Point, anchor:T.Vector3, size:number) {
    const {x,z} = anchor
    const y = ground.height(x,z)
    p.box(0x626b76,[size*4.5,1.16,size*4.5],[x,y-.15,z])
    p.bar(ink,size,[x,y+.2,z],head,8,size*.64)
    p.shine(coral,.7)
    p.bar(coral,size*1.08,[x,y+.47,z],[x,y+.69,z],8)
    p.shine()
  }
  for (const side of [-1,1]) {
    for (const t of [.125,.215,.285]) {
      const row = rows[Math.round((side<0 ? t : 1-t)*segments)]
      const x = side*(half-.9)
      shoe(row.at(x,-.45).toArray(),row.at(x,.01),.58)
    }
    // Two splayed outriggers brace the vertical part from the outside.
    const wall = rows.reduce((a,b)=>side*a.forward.y < side*b.forward.y ? a : b)
    const head = wall.at(side*(half-.6),-.53)
    for (const splay of [6,21]) {
      const foot = wall.at(side*(half+2.2),-splay)
      shoe(head.toArray(),foot,.78)
    }
    p.shine(ice,.7)
    p.bar(snow,.21,wall.at(side*half,-.8).toArray(),wall.at(side*half,-2.1).toArray(),8)
    p.shine()
  }
  // Interpolate between the actual sampled rows. The stretched, twisting
  // ring's texture coordinate measures deck length, not lap distance.
  const stations = loopStations({start,end})
  const keys = stations.map(d=>{
    const row = segments*(d-start)/(end-start), i = Math.floor(row)
    return T.MathUtils.lerp(rows[i].length,rows[i+1].length,row-i)
  })
  const pressure = new Float32Array(columns*stations.length)
  const mesh = p.finish(root,'Festival loop · steel deck and lattice',finish(half,keys,pressure))
  mesh.receiveShadow = true
  return {stations,pressure}
}

export function makeRaceLoops(track:Track) {
  const root = new T.Group()
  root.name = 'Festival loops'
  const loops = raceStunts(track).loops.map(({start,end})=>build(track,start,end,root))
  const width = keyWidth(loopHalfWidth(track))
  function reset() {
    for (const loop of loops) loop.pressure.fill(0)
  }
  function update(scene:SceneState, motion:boolean) {
    reset()
    if (!motion || scene.countdown>0) return
    // Sample the visible pose, including on a replay seek. Tyres on the
    // same key share its response, so a pack never overexposes the brass.
    for (const {stations,pressure} of loops) for (const r of scene.racers) {
      if (r.finished!==null && scene.time-r.finished>3) continue
      const lap = r.distance-Math.floor(r.distance/track.length)*track.length
      for (let row=0;row<stations.length;row++) {
        const past = lap-stations[row]
        const tail = Math.max(6,r.speed*.21)
        if (past<-.9 || past>tail) continue
        const weight = T.MathUtils.smoothstep(past,-.9,0)*(1-T.MathUtils.smoothstep(past,1,tail))
        for (let col=0;col<columns;col++) {
          const side = Math.abs((col-3)*width-r.lateral)
          const index = col*stations.length+row
          pressure[index] = Math.max(pressure[index],weight*(1-T.MathUtils.smoothstep(side,1.5,4.65)))
        }
      }
    }
  }
  return Object.assign(root,{update,reset})
}
