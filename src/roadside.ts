import * as T from 'three'
import { onAirfieldRoad } from './airfield-fields'
import { airstrip } from './airstrip'
import { approach, bridge, isDescent, runout } from './descent'
import { activeGraphics } from './graphics'
import { openScenery } from './open-scenery'
import { runwayBlend } from './road-surface'
import { saebolVergeMask } from './saebol-lanes'
import { deadGrass, sedgeTexture, shadeSedge } from './verge-sedge'
import type { SkyLight } from './sky'
import { drain, type Steps } from './steps'
import type { terrainFor } from './terrain-height'

// Two opaque reliefs with the same vertex count share a draw. Each instance
// is a tuft or a fan of chips washed out along the road. The tuft is radial
// so it keeps its silhouette even when the camera looks along the bank.
function reliefs() {
  const blades: number[] = [], leaves: number[] = [], gravel: number[] = [], facets: number[] = []
  const tint = new T.Color()
  function paint(palette: number[], color: number, intensity = 1) {
    tint.setHex(color).multiplyScalar(intensity)
    palette.push(tint.r,tint.g,tint.b)
  }
  // Three overlapping fans support four folded leaves. Each leaf bends
  // at its lit ridge, ending in a fine point beyond the denser centre.
  const uv: number[] = []
  for (let i = 0; i < 3; i++) {
    const angle = i*Math.PI/3, x = .39*Math.cos(angle), z = .39*Math.sin(angle)
    const h = 1.1 - i*.12
    for (const j of [0,1,2,2,1,3]) {
      const side = j % 2 ? 1 : -1, tip = j > 1
      const spread = side * (tip ? 1 : .61)
      blades.push(x*spread,tip ? h : -.09,z*spread)
      uv.push(.5 * ((j%2) + i%2),tip ? 1 : 0)
      paint(leaves, i === 1 ? 0xb2a664 : 0x919b61,tip ? 1.28 : .65)
    }
  }
  for (let i = 0; i < 4; i++) {
    const angle = 2.4*i, u = Math.cos(angle), v = Math.sin(angle)
    const h = .72 + .17*Math.cos(i*1.76)
    function leaf(r: number,y: number,w: number,c: number) {
      blades.push(u*r-v*w,y,v*r+u*w)
      uv.push(-1,0)
      paint(leaves,c)
    }
    for (const j of [0,1,2,2,1,3,2,3,4]) {
      if (j < 2) leaf(.065,-.095,j ? .024 : -.024,j ? 0x53512c : 0x22291b)
      else if (j < 4) leaf(.18,.62*h,j === 2 ? -.016 : .012,j === 2 ? 0x666c34 : 0xa9a75a)
      else leaf(.43,h,0,i % 2 ? 0xbbb168 : 0xd3b775)
    }
  }
  // A broken plate and two smaller chips share the grass draw. Vary
  // the pale fractures and darken the edges that sink into the ground.
  function shard(x: number,z: number,r: number,c: number,
    points: number[][], faces: number[][]) {
    for (const [a,b,d,light] of faces) {
      for (const index of [a,b,d]) {
        const [i,j,k,shade] = points[index]
        gravel.push(x+i*r,j*r,z+k*r)
        paint(facets,c,light*shade)
      }
    }
  }
  shard(-.024,-.075,.209,0x767779,[
    [-.69,-.32,-.34,.09], [-.42,-.31,.47,.13], [.62,-.31,.29,.06], [.19,-.33,-.55,.1],
    [-.29,.17,-.15,.84], [-.12,.26,.22,1.58], [.32,.21,-.07,.73],
  ],[
    [0,1,4,.52], [1,5,4,.77], [1,2,5,.69], [2,6,5,.84],
    [2,3,6,.52], [3,4,6,.78], [3,0,4,.61], [4,5,6,1.19],
  ])
  // Sink the two small flakes back towards the anchor so they stay
  // seated over the apron or a sharp change of bank at a river.
  shard(-.44,.062,.126,0x9e9585,[
    [-.68,-.21,-.17,.08], [.44,-.24,.52,.14], [1.72,-1.76,-.74,.1],
    [-.16,.2,-.13,.88], [.25,.29,.12,1.33],
  ],[
    [0,1,3,.54], [1,4,3,1.15], [1,2,4,.69], [2,3,4,.78], [2,0,3,.61],
  ])
  shard(.414,.08,.098,0x696c71,[
    [-2.17,-2.26,-.83,.13], [.02,-.24,.64,.11], [.57,-.29,-.28,.09],
    [-.26,.23,-.04,.73], [.18,.32,.1,1.31],
  ],[
    [0,1,3,.63], [1,4,3,.71], [1,2,4,.49], [2,3,4,1.27], [2,0,3,.74],
  ])
  return {
    uv:new T.Float32BufferAttribute(uv,2),
    position:new T.Float32BufferAttribute(blades,3),color:new T.Float32BufferAttribute(leaves,3),
    gravel:new T.Float32BufferAttribute(gravel,3),facets:new T.Float32BufferAttribute(facets,3),
  }
}

export function roadside(land: ReturnType<typeof terrainFor>,light: SkyLight, map = sedgeTexture()) {
  return drain(roadsideSteps(land,light,map))
}

export function* roadsideSteps(land: ReturnType<typeof terrainFor>,light: SkyLight, map = sedgeTexture(), sown = false): Steps<T.Group> {
  const {track} = land
  const field = openScenery(track)
  const fine = activeGraphics().shader === 'high', dense = activeGraphics().model === 'high'
  const lane = dense ? saebolVergeMask(track) : undefined
  const root = new T.Group()
  root.name = 'Roadside | close detail'
  const descent = isDescent(track)
  const start = descent ? -approach : 0
  const end = track.length + (descent ? runout : 0)
  const grade = light === 'day' ? new T.Color() : light === 'sunset'
    ? new T.Color(.77,.54,.45) : new T.Color(.27,.34,.46)
  const material = new T.MeshBasicMaterial({
    color:grade, vertexColors:true, side:T.DoubleSide, toneMapped:false,
    // Anchors replace the ordinary vertex positions below. A stock
    // shadow pass would draw every chip and stem at the course origin.
    map, alphaTest:.39, alphaToCoverage:fine && activeGraphics().msaa>0, userData:{castShadow:false},
  })
  if (fine) material.customProgramCacheKey = () => 'sunlit-shoulder'
  material.onBeforeCompile = shader => {
    shadeSedge(shader,track,light,fine)
    shader.uniforms.gustTime = land.time
    shader.vertexShader = /* glsl */`
      attribute vec3 gravel;
      attribute vec3 facets;
      attribute vec4 anchor;
      attribute vec4 basis;
      attribute vec4 scatter;
      uniform float gustTime;
      uniform vec3 diffuse;
    ` + deadGrass.vertex + shader.vertexShader.replace('#include <color_vertex>', /* glsl */`
      bool plant = anchor.w > 0.;
      if (!plant) vMapUv.x = -1.;
      vStraw = straw(cameraPosition-anchor.xyz,uv.y) * scatter.z;
      vColor.rgb = (plant ? color : facets) * scatter.z;
      if (vMapUv.x >= 0.) vColor.rgb *= diffuse;
      vColor.rgb *= vec3(1. + scatter.w,1.,1. - scatter.w);
      #ifdef SUNLIT_SEDGE
        if (plant) vColor.rgb = sunlitBlade(vColor.rgb, cameraPosition-anchor.xyz, clamp(position.y,0.,1.));
      #endif
      #ifdef WINTER
        // The stones share this draw and keep their colour.
        if (plant) vColor.rgb = strawLight * (.82 + .36*fract(anchor.x*1.3));
      #endif
    `).replace('#include <begin_vertex>', /* glsl */`
      vec3 p = plant ? position : gravel;
      float fade = 1. - smoothstep(36.,65.,distance(cameraPosition,anchor.xyz));
      vec2 delta = mat2(basis.xy,vec2(-basis.y,basis.x)) * (p.xz*scatter.xy) * fade;
      float h = p.y * abs(anchor.w) * fade;
      // Unequal stalks and irregular stone chips in each patch.
      h *= clamp(1. + p.x*(scatter.x-1.)*2.1,.65,1.19);
      vec3 transformed = anchor.xyz + vec3(delta.x,h + dot(delta,basis.zw),delta.y);
      if (plant) {
        float phase = dot(anchor.xz,vec2(.52,.22)) + gustTime*3.45;
        float gust = .17 + .12*sin(phase) + .048*sin(phase*2.34 + p.x*3.);
        transformed.xz -= vec2(.92,.39) * max(h,0.) * gust;
        #ifdef WINTER
          // Of the three cards two are dead grass and the first lies flat round
          // its foot. The folded leaves are summer's: they fold away to nothing.
          transformed = anchor.xyz;
          if (vMapUv.x >= 0.) {
            bool flatCard = abs(position.z) < 1e-4, second = position.x*position.z < -1e-4;
            float side = second ? -sign(position.x) : sign(position.x), own = fract(anchor.x*.37 + anchor.z*.51);
            float tall = ${deadGrass.stands('anchor')} * fade * clamp(anchor.w + .10,.26,.66);
            vec3 stalk = vec3(0.);
            if (!flatCard) {
              float up = step(.5,uv.y);
              if (second) tall *= .74;
              stalk = deadStalk(side*up,up,tall,2.2*fract(anchor.x*1.7 + anchor.z*2.3) - 1.1 + (second ? .9 : 0.));
              stalk.xz -= vec2(.92,.39) * .4 * (gust-.17) * tall * up;
              vMapUv = vec2(.5 + .5*side*up + 2. + 2.*floor(own*61.) + (second ? 124. : 0.),up);
            }
            #ifdef SUNLIT_SEDGE
              else {
                stalk.xz = vec2(-.92,-.39) * tall * (1.1*uv.y - .3) + vec2(.39,-.92) * side * .42*tall;
                stalk.y = .012;
                vMapUv = vec2(1. + .5*side,uv.y);
              }
            #endif
            transformed += vec3(stalk.x,stalk.y + dot(stalk.xz,basis.zw),stalk.z);
          }
        #endif
      }
    `)
  }

  let state = track.seed ^ 0x33934
  const random = () => (state = (Math.imul(state,1664525) + 1013904223) >>> 0) / 4294967296
  // An independent sequence preserves every existing chip and plant site.
  let seed = track.seed ^ 0x664f
  const sprout = () => (seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 4294967296
  const forms = reliefs()
  const frame = track.at(start)
  const half = track.width / 2
  // Short patches give both sides a common culling sphere. The shader
  // shrinks every instance to its root before its patch disappears.
  const length = 88
  for (let section = start; section < end; section += length) {
    yield
    // Each anchor is a world-space root. Its signed height selects the
    // tuft (+) or stone (-). The two basis pairs are yaw and ground slope.
    const positions: number[] = [], axes: number[] = [], spreads: number[] = []
    const box = new T.Box3()
    const foot = new T.Vector3()
    for (let d = section + .46*random(); d < Math.min(end,section+length); d += .35 + .81*random()) {
      if (descent && Math.abs(d - bridge) < 64) continue
      const {position:p,forward:f,right:r,curvature} = track.at(d,frame)
      const runway = runwayBlend(track,d)
      if (runway > 0 && runway < 1) continue
      // Taper into the existing snow cover, retaining dark gravel on top.
      const meadow = 1 - T.MathUtils.smoothstep(p.y,135,343)
      const along = (d > track.length/2 ? d-track.length : d) + airstrip.start
      for (const side of [-1,1]) {
        if (runway && (along < (side > 0 ? 35 : 12) || along > airstrip.length-5)) continue
        const growth = .45 + .24*Math.sin(d*.49+side) + .21*Math.sin(d*.17-side)
        const plant = random() < meadow*(growth+.20)
        if (!plant && random() < .21) continue
        const edge = runway ? airstrip.width/2 : half
        // Keep even the tips at full gust beyond the edge light housings.
        // The narrow chip fan fits between the strip and the light bases.
        const offset = plant ? (runway ? 3.1 : 2.64) + 1.06*random()**2 : runway ? .57 : 1.58 + .87*random()
        const x = p.x + side*r.x*(edge+offset), z = p.z + side*r.z*(edge+offset)
        // Test the actual nearest segment too, including the return leg
        // on the inside of a hairpin and the approach to each threshold.
        if (land.nearbyRoad(x,z) < edge + offset - .24 || land.wet(x,z) || land.inYard(x,z) ||
            (!runway && land.stripOffset(x,z) < 3.1) || onAirfieldRoad(land.runway,x,z)) continue
        let y = land.height(x,z)
        if (y < 3 || Math.abs(y-p.y) > .38) continue
        let dx = land.height(x+.48,z)-y, dz = land.height(x,z+.48)-y
        dx /= .48
        dz /= .48
        if (dx*dx+dz*dz > .17) continue
        let yaw = Math.atan2(f.z,f.x)
        let h: number, u: number, v: number
        if (plant) {
          yaw += random()*Math.PI
          h = (.32 + .33*random()) * (.73 + growth*.38) * (.63 + .37*meadow)
          if (dense) h = Math.min(.74, h * (1.03 + .32*growth))
          u = .74 + .68*random()
          v = .65 + .65*random()
        } else {
          // Follow the road ribbon's two shoulder bevels. Flatten the fan
          // against the airport apron inside its row of temporary lights.
          const bevel = p.y - (runway ? .077 : .06 + .2*(offset-.9))
          if (bevel > y) {
            const slope = f.y / Math.max(.55,1 - curvature*side*(edge+offset))
            y = bevel
            dx = f.x*slope - side*r.x*(runway ? .04 : .2)
            dz = f.z*slope - side*r.z*(runway ? .04 : .2)
          }
          if (!runway) yaw += .66*(random()-.5)
          h = -(runway ? .44 : .54 + .64*random())
          u = .55 + .83*random()
          v = runway ? .46 : .59 + .72*random()
        }
        if (plant && sown) {
          // Standing grass grows here. The chips keep their places.
          random()
          random()
          continue
        }
        box.expandByPoint(foot.set(x,y,z))
        if (plant && field?.occupied(x,z,.25)) h *= .23
        positions.push(x,y,z,h)
        axes.push(Math.cos(yaw),Math.sin(yaw),dx,dz)
        spreads.push(u,v,.62 + .57*random(),plant ? -.06 + .21*random() : -.06 + .11*random())

        // Low, uneven skirts tie neighbouring tufts together, with the
        // strongest growth on the field side of the grass line. Recheck
        // every offset root against hairpins, farm entrances and wet ground.
        if (!dense || !plant || runway || meadow < .3) continue
        const shoots = growth > .69 ? 2 : 1
        for (let j = 0; j < shoots; ++j) {
          const along = (.28 + .54*sprout()) * (j ? -1 : 1)
          const across = (.10 + .84*sprout()) * side
          const px = x + along*f.x + across*r.x, pz = z + along*f.z + across*r.z
          if (land.roadEdge(px,pz) < 2.64 || land.stripOffset(px,pz) < 3.1 ||
              land.inYard(px,pz) || lane?.(px,pz) || onAirfieldRoad(land.runway,px,pz)) continue
          const py = land.height(px,pz)
          if (py < 3 || Math.abs(py-p.y) > .38 || land.wet(px,pz,py)) continue
          const sx = (land.height(px+.36,pz)-py)/.36, sz = (land.height(px,pz+.36)-py)/.36
          if (sx*sx+sz*sz > .17) continue
          const angle = yaw + 1.2 + 1.9*sprout()
          box.expandByPoint(foot.set(px,py,pz))
          positions.push(px,py,pz,h*(.38+.46*sprout()))
          axes.push(Math.cos(angle),Math.sin(angle),sx,sz)
          spreads.push(.82+.55*sprout(),.79+.48*sprout(),.67+.46*sprout(),-.18+.27*sprout())
        }
      }
    }
    if (!positions.length) continue
    const geometry = new T.InstancedBufferGeometry()
    for (const [name,attr] of Object.entries(forms)) geometry.setAttribute(name,attr)
    geometry.setAttribute('anchor',new T.InstancedBufferAttribute(new Float32Array(positions),4))
    geometry.setAttribute('basis',new T.InstancedBufferAttribute(new Float32Array(axes),4))
    geometry.setAttribute('scatter',new T.InstancedBufferAttribute(new Float32Array(spreads),4))
    geometry.instanceCount = positions.length/4
    const bounds = geometry.boundingSphere = box.getBoundingSphere(new T.Sphere())
    bounds.radius += 1.8
    const mesh = new T.Mesh(geometry,material)
    mesh.name = 'Roadside | seed heads and gravel'
    const patch = new T.LOD()
    patch.position.copy(bounds.center)
    mesh.position.copy(bounds.center).negate()
    patch.addLevel(mesh,0)
    patch.addLevel(new T.Object3D(),bounds.radius+66)
    root.add(patch)
  }
  return root
}
