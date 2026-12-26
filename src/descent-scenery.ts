import { fastNormals } from './fast-normals'
import * as T from 'three'
import { approach } from './descent'
import { activeGraphics } from './graphics'
import type { terrainFor } from './terrain-height'

// Measured from the nearest edge of the bounding sphere. The placement of
// instances (including wind and lighting shaders) stays in world coordinates.
export function ranged(object: T.Object3D, distance: number, distant?: T.Object3D) {
  const bounds = new T.Box3().setFromObject(object).getBoundingSphere(new T.Sphere())
  const lod = new T.LOD()
  lod.position.copy(bounds.center)
  object.position.copy(bounds.center).negate()
  lod.addLevel(object, 0)
  if (distant) {
    distant.position.copy(object.position)
    lod.addLevel(distant, bounds.radius + distance, .06)
  }
  lod.addLevel(new T.Object3D(), bounds.radius + (distant ? 2100 : distance), .06)
  return lod
}

// Keep farm silhouettes down the valley without drawing every rail, wire,
// corrugation, lamp and contact shadow through kilometres of fog.
export function farmSector(full: T.Group) {
  const skyline = new T.Group()
  const matrix = new T.Matrix4(), tint = new T.Color(), scale = new T.Vector3()
  // The church walls, gable ends and glazing are a single custom mesh.
  // Its trim alone would leave the roof floating over Sæból. Also keep
  // small pieces inside the shell, including the stem of the gable cross.
  const church = full.getObjectByName('Sæbólskirkja · concrete and glazing')
  const shellBounds = church && new T.Box3().setFromObject(church)
  if (church) {
    const shell = church.clone()
    shell.name = 'Distant ' + church.name
    skyline.add(shell)
  }
  for (const source of full.children) {
    if (!(source instanceof T.InstancedMesh) || !/^Farms · (box|hip|gable|pane)$/.test(source.name)) continue
    const ids: number[] = []
    for (let i = 0; i < source.count; i++) {
      source.getMatrixAt(i, matrix)
      scale.setFromMatrixScale(matrix)
      if (scale.x * scale.y + scale.y * scale.z + scale.x * scale.z >= 1.2 ||
          shellBounds?.containsPoint(scale.setFromMatrixPosition(matrix))) ids.push(i)
    }
    if (!ids.length) continue
    // The windows know their turn one by one (home-by-hand.ts).
    const turns = source.geometry.getAttribute('homeTurn'), shape = turns ? source.geometry.clone() : source.geometry
    if (turns) shape.setAttribute('homeTurn', new T.InstancedBufferAttribute(Float32Array.from(ids.flatMap(id => [turns.getX(id), turns.getY(id), turns.getZ(id), turns.getW(id)])), 4))
    const mesh = new T.InstancedMesh(shape, source.material, ids.length)
    if (turns) mesh.onBeforeRender = source.onBeforeRender
    mesh.name = 'Distant ' + source.name
    ids.forEach((id, i) => {
      source.getMatrixAt(id, matrix)
      source.getColorAt(id, tint)
      mesh.setMatrixAt(i, matrix)
      mesh.setColorAt(i, tint)
    })
    skyline.add(mesh)
  }
  return ranged(full, 340, skyline.children.length ? skyline : undefined)
}

// Gaps at the approaches and turnoffs in production/road-624.md. The meadow
// edges and utility lines are art placements, as on the farm circuits.
export function openMeadow(d: number) {
  return d > 5080 && Math.abs(d - 5907) > 30 && (d < 6020 || d > 6280)
    && Math.abs(d - 7025) > 28 && Math.abs(d - 7301) > 28 && Math.abs(d - 7883) > 28
}

// Fractured ledges with a chipped lip, a dark underside and a tilted top.
// Each instance gets its own orientation, proportions and mineral tint.
function basalt(detail:boolean) {
  const vertices: number[] = [], shades: number[] = []
  const rim = [[.92,.21,.1],[.44,.42,.78],[-.38,.53,.71],[-.93,.35,.27],
    [-.78,.23,-.46],[-.29,.31,-.76],[.55,.17,-.61]]
  // The bevel is actual geometry, keeping its silhouette as the car passes.
  const base = rim.map(([x,,z]) => [x * 1.12,-.86,z * 1.12])
  // Pull the upper two rings back over a broad, broken foot. Keep the
  // same seven edges per ring and reserve a notch through the crown.
  const top = rim.map(([x,y,z]) => detail
    ? [.54*x-.06,.71-.095*x+.13*y+.11*z,.58*z+.03]
    : [.7*x-.14,.76-.24*x+.08*z,.78*z+.03])
  const bevel = rim.map(([x,y,z]) => [.84*x-.03,.395-.079*x+.27*y+.068*z,.86*z+.01])
  if (detail) for (const p of rim) p[1] = p[1]*.84-.041
  function face(...points: number[][]) {
    for (const p of points) {
      vertices.push(...p)
      const value = Math.max(.1, .47 + p[1] * .66)
      shades.push(value,value,value)
    }
  }
  for (let i = 0; i < rim.length; ++i) {
    const j = (i+1) % rim.length
    face(base[i],rim[i],rim[j], rim[j],base[j],base[i])
    if (detail) {
      face(rim[i],bevel[i],bevel[j], bevel[j],rim[j],rim[i])
      face(bevel[i],top[i],top[j], top[j],bevel[j],bevel[i])
    } else face(rim[i],top[i],top[j], top[j],rim[j],rim[i])
    face(top[i],[-.06,detail ? .89 : .82,.01],top[j])
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(shades,3))
  fastNormals(geometry)
  if (detail) {
    // Ease only the edge normals. A remnant of each split plane still
    // catches the light, without making every triangle a separate slab.
    const normals = geometry.getAttribute('normal')
    const n = new T.Vector3(), radial = new T.Vector3()
    for (let i=0;i<normals.count;i++) {
      radial.fromArray(vertices,i*3)
      radial.y = Math.max(-.18,radial.y-.065)
      n.fromBufferAttribute(normals,i).lerp(radial.normalize(),.58).normalize()
      normals.setXYZ(i,n.x,n.y,n.z)
    }
  }
  return geometry
}

// Art distribution follows the DEM bank on each side of the surveyed line.
// Clusters are densest below a steep cut. The broken toe reaches closer to
// the shoulder than the parent ledge. Test every rock against both hairpins.
export function passRocks(land: ReturnType<typeof terrainFor>, texture: T.Texture, winter=false) {
  const { track } = land
  const detail = activeGraphics().model === 'high'
  const slab = basalt(detail)
  const rock = new T.MeshLambertMaterial({vertexColors:true,toneMapped:false})
  rock.customProgramCacheKey = () => detail ? 'basalt-crags' : 'basalt'
  rock.onBeforeCompile = shader => {
    shader.uniforms.strata = { value:texture }
    if (detail) {
      shader.defines = {...shader.defines, STEPPED_LEDGE:1}
      shader.uniforms.winterCover = { value:+winter }
    }
    const varyings = 'varying vec3 bed;\n' + (detail ? 'varying vec4 ledge;\n' : '')
    shader.vertexShader = varyings + shader.vertexShader.replace('#include <begin_vertex>', /* glsl */`
      vec3 transformed = position;
      float shear = fract(dot(instanceMatrix[3].xz,vec2(.41,.67))) - .5;
      transformed.x += shear * .47 * position.y;
      transformed.z += shear * .33 * position.x;
      #ifdef STEPPED_LEDGE
        // A cut through the lip and a tilted top break up the silhouette.
        // Anchor both sides of the joint to the same local coordinate.
        float tilt = fract(dot(instanceMatrix[3].zx,vec2(.61,.37))) - .5;
        float cut = position.x + (.21 + .5*tilt)*position.z + .18*shear;
        float chip = sin(5.4 * position.z + 6. * shear + 2.3 * position.x);
        float cleft = (1. - smoothstep(.035,.31,abs(cut))) * (.54 + .84*tilt);
        transformed.y += .49*tilt*position.x + .36*shear*position.z + .094*chip
                       - .28*cleft*smoothstep(.26,.81,position.y);
        transformed.xz *= 1. + .089*chip - .18*cleft;
        ledge = vec4(cut,position.y,tilt,normal.y);
      #endif
      bed = (instanceMatrix * vec4(transformed,1.)).xyz;
      float range = length(cameraPosition - instanceMatrix[3].xyz);
      transformed *= 1. - smoothstep(315.,520.,range);
    `).replace('#include <color_vertex>', /* glsl */`
      #include <color_vertex>
      #ifndef STEPPED_LEDGE
        float frost = smoothstep(350.,475.,instanceMatrix[3].y) * smoothstep(.67,.94,normal.y);
        vColor.rgb = mix(vColor.rgb,vec3(.55,.65,.74),frost * .85);
      #endif
    `)
    // The dark faces share the surrounding slope's erosion and grain tile.
    // Two oblique projections cover the horizontal and vertical fractures.
    // High adds a third, facet-weighted crust across the turned edges.
    shader.fragmentShader = varyings + 'uniform sampler2D strata; uniform float winterCover;\n' +
      shader.fragmentShader.replace('#include <color_fragment>', /* glsl */`
        #include <color_fragment>
        vec4 grit = texture2D(strata,(bed.xz + bed.y * vec2(.56,.49)) / 2.44);
        vec4 seam = texture2D(strata,vec2(dot(bed.xz,vec2(.61,-.79)),bed.y*1.7) / 7.7);
        float crack = smoothstep(.47,.78,seam.g + grit.g*.22);
        #ifdef STEPPED_LEDGE
          vec3 dx = dFdx(bed), dy = dFdy(bed);
          vec3 facet = normalize(cross(dx,dy));
          vec3 axis = facet * facet;
          axis /= dot(axis,vec3(1.));
          vec3 crustUV = bed * vec3(.49,.71,.49);
          vec4 crust = axis.x * texture2D(strata,crustUV.zy)
                     + axis.y * texture2D(strata,crustUV.xz)
                     + axis.z * texture2D(strata,crustUV.xy);
          // Dark vertical splits interrupt tilted cooling beds. Lose the
          // narrow breaks before a pixel spans both sides of the joint.
          float nearRock = 1. - smoothstep(.026,.113,max(length(dx),length(dy)));
          float joint = abs(ledge.x + .23*(seam.r-.5) + .13*(crust.g-.43));
          float cut = 1. - smoothstep(.014,.069+.57*fwidth(ledge.x),joint);
          float strataY = bed.y*2.1 + dot(bed.xz,vec2(.23,-.19)) + .37*seam.r + .22*grit.g;
          float stepEdge = abs(fract(strataY)-.5);
          float shelf = (1.-smoothstep(.022,.104,stepEdge)) * smoothstep(.28,.51,crust.g);
          float faults = dot(bed,vec3(.83,.29,.61)) + .23*crust.r + .13*grit.g;
          float spall = (1.-smoothstep(.019,.064,abs(fract(faults)-.5))) * smoothstep(.34,.59,seam.g);
          float split = max(max(shelf,spall),cut) * nearRock;
          float relief = 1.66*(crust.r-.5) + 1.39*(grit.r-.5) + .82*(grit.a-.5) - .43*crack;
          diffuseColor.rgb *= max(.32,1.39 + relief);
          // Flecks of yellow-green crust cling to the weathered shoulders.
          float foot = smoothstep(.012,.48,ledge.y+.21*(grit.r-.5));
          float lichen = smoothstep(.056,.21,.74*(seam.r-.5) + .88*(crust.g-.43)
                       + .56*(grit.r-.5) + .16*ledge.z) * foot;
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.245,.238,.128)*max(.34,1.+relief),.78*lichen);
          diffuseColor.rgb *= (.71 + .29*foot) * (1. - .78*split);
          // Thawed crowns keep a little rime only in sheltered pockets.
          // Winter snow catches on broken ledges, leaving the split exposed.
          float lip = .092*facet.y + .37*ledge.w + .56*ledge.y + .79*(seam.r-.5)
                    + .71*(crust.g-.43) + .36*(grit.a-.5);
          float winterCap = smoothstep(.31,.65,lip);
          float summerCap = smoothstep(438.,516.,bed.y) * smoothstep(.89,1.21,lip) * .19;
          float snow = mix(summerCap,winterCap,winterCover) * (1. - .76*split);
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.55,.65,.77)*(1.+.36*relief),snow);
        #else
          float fleck = .87*(grit.a-.5) + .81*(grit.b-.5) + .62*(seam.a-.5);
          diffuseColor.rgb *= max(.26,1.28 + fleck - .71*crack + 1.37*(grit.r-.5));
        #endif
      `)
  }
  const contact = new T.MeshBasicMaterial({
    vertexColors:true, transparent:true, depthWrite:false, polygonOffset:true,
    polygonOffsetFactor:-1, polygonOffsetUnits:-1,
  })
  contact.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>', /* glsl */`
      #include <color_vertex>
      vColor.a *= 1. - smoothstep(215.,330.,length(cameraPosition - position));
    `)
  }
  const clusters: T.LOD[] = []
  const pose = new T.Object3D(), tint = new T.Color()
  let state = 0x62416
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let start = -approach; start < 4550; start += 360) {
    const matrices: T.Matrix4[] = [], colors: number[] = []
    const points: number[] = [], dark: number[] = [], indices: number[] = []
    const shadow = (x:number,y:number,z:number,size:number) => {
      const k = points.length / 3
      points.push(x,y+.025,z)
      dark.push(.009,.015,.029,.66)
      for (let i = 0; i < 7; i++) {
        const angle = i * 2 * Math.PI / 7
        const u = x + Math.cos(angle) * size * 1.5, v = z + Math.sin(angle) * size * 1.5
        points.push(u,land.height(u,v)+.026,v)
        dark.push(.009,.015,.029,0)
        indices.push(k,k + 1 + (i+1)%7,k + 1 + i)
      }
    }
    for (let d = start + random()*11; d < Math.min(4550,start+360); d += 7 + 22 * random()) {
      const { position:p, right:r, forward:f } = track.at(d)
      const rise = (s: number) => land.height(p.x+s*r.x,p.z+s*r.z) - p.y
      const left = rise(-26), right = rise(26)
      const side = random() < .23 ? (random() < .5 ? 1 : -1) : left > right ? -1 : 1
      const cut = T.MathUtils.smoothstep(side === 1 ? right : left,.5,6)
      const offset = 8.5 + random() * (9 + 17 * cut)
      const high = T.MathUtils.smoothstep(p.y,200,375)
      const scale = (.68 + .82 * high + (2.35 - .83 * high) * cut) * (.49 + .7 * random())
      const bearing = Math.atan2(-f.z,f.x)
      const count = 5 + Math.floor(random() * 7 + cut * 7 + high * 3)
      for (let j = 0; j < count; ++j) {
        const block = j < 3
        const size = block ? scale * (.4 + .75 * random()) : .12 + (.3 + .3 * cut) * random() ** 2
        const along = (random() - .5) * (block ? 4 + 3 * scale : 19)
        const across = side * (block ? offset + random() * 3 : 6.5 + random() * (offset - 5))
        const x = p.x + f.x * along + r.x * across, z = p.z + f.z * along + r.z * across
        if (land.distance(x,z) < 6.1 + 1.3 * size || land.wet(x,z) || land.inYard(x,z)) continue
        const y = land.height(x,z)
        pose.position.set(x,y-.117*size,z)
        pose.rotation.set(.25 * (random() - .5),bearing + random() * 1.27,.32 * (random() - .5))
        const relief = detail && block ? 1 + high * (.76 + .24 * Math.sin(x)) : 1
        const height = size * (.29 + .39 * random()) * relief
        pose.scale.set(size,Math.min(size,height),size * (.49 + .48 * random()))
        pose.updateMatrix()
        matrices.push(pose.matrix.clone())
        tint.setHex(random() < .18 ? 0x79746f : 0x6d7580)
        tint.multiplyScalar(.49 + .52 * random())
        colors.push(tint.r,tint.g,tint.b)
        // A second, lower fracture at the toe shares the contact apron
        // and the batch. Keep its footprint out of the shelter clearing.
        if (detail && !j && d>72 && high>.7 && size>1.1) {
          const u=x+f.x*.74*size, v=z+f.z*.74*size
          if (land.nearbyRoad(u,v)>6.1+size && !land.wet(u,v) && !land.inYard(u,v)) {
            pose.position.set(u,land.height(u,v)-.063*size,v)
            pose.rotation.y=bearing+.38*Math.sin(z)
            pose.scale.set(.6*size,.31*size,.56*size)
            pose.updateMatrix()
            matrices.push(pose.matrix.clone())
            colors.push(tint.r*.87,tint.g*.87,tint.b*.87)
          }
        }
        // The last chips of a detached ledge spill out beyond its heel.
        // Keep them on the same shadow apron with the same culling range.
        if (detail && block && size > 1.25 && high > .64 && d > 90) {
          const u = x - f.x * .85 * size, v = z - f.z * .85 * size
          if (land.nearbyRoad(u,v) > 6.1 + .67*size && !land.wet(u,v) && !land.inYard(u,v)) {
            pose.position.set(u,land.height(u,v)-.052*size,v)
            pose.rotation.y = bearing - .81*Math.sin(x)
            pose.scale.set(.47*size,.42*size,.38*size)
            pose.updateMatrix()
            matrices.push(pose.matrix.clone())
            colors.push(tint.r*.78,tint.g*.78,tint.b*.78)
          }
        }
        if (size < .34) continue
        shadow(x,y,z,size)
      }
    }
    // Only the summer pass has low, exposed heels between the large
    // boulders. A separate seed keeps every original stone in place.
    // A handful of fragments share their slab geometry and shadow batch.
    if (detail && !winter && start < 920) {
      let seed = 0x63203 + start
      const pick = () => (seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 4294967296
      for (let d = Math.max(start,75) + 6; d < Math.min(920,start+360); d += 10 + 17*pick()) {
        const {position:p,right:r,forward:f} = track.at(d)
        const side = pick() > .49 ? 1 : -1
        const outer = pick() > .53
        const offset = outer ? 14 + 18*pick() : 7.2 + 3.1*pick()
        const radius = outer ? .68 + .81*pick() : .18 + .32*pick()
        const count = 2 + Math.floor(3*pick())
        for (let j=0; j<count; j++) {
          const size = j ? radius * (.23 + .47*pick()) : radius
          const along = j * (.77 + 2.12*pick()), across = side * (offset + j*(pick()-.47))
          const x = p.x + f.x*along + r.x*across, z = p.z + f.z*along + r.z*across
          if (land.nearbyRoad(x,z) < 6.1 + 1.3*size || land.wet(x,z) || land.inYard(x,z)) continue
          const y = land.height(x,z)
          pose.position.set(x,y-.106*size,z)
          pose.rotation.set(.29*(pick()-.5),Math.atan2(-f.z,f.x)+1.14*pick(),.24*(pick()-.5))
          pose.scale.set(size,size*(.43 + .33*pick()),size*(.53 + .41*pick()))
          pose.updateMatrix()
          matrices.push(pose.matrix.clone())
          tint.setHex(pick()>.69 ? 0x91806b : 0x707883).multiplyScalar(.55+.46*pick())
          colors.push(tint.r,tint.g,tint.b)
          if (size >= .28) shadow(x,y,z,size)
        }
      }
    }
    if (!matrices.length) continue
    const group = new T.Group()
    const stones = new T.InstancedMesh(slab,rock,matrices.length)
    stones.name = 'Sandsheiði | fractured basalt and scree'
    matrices.forEach((matrix,i) => {
      stones.setMatrixAt(i,matrix)
      stones.setColorAt(i,tint.fromArray(colors,i*3))
    })
    group.add(stones)
    if (points.length) {
      const shadow = new T.BufferGeometry()
      shadow.setAttribute('position',new T.Float32BufferAttribute(points,3))
      shadow.setAttribute('color',new T.Float32BufferAttribute(dark,4))
      shadow.setIndex(indices)
      const shade = new T.Mesh(shadow,contact)
      shade.name = 'Sandsheiði | embedded stone shadows'
      group.add(shade)
    }
    clusters.push(ranged(group,525))
  }
  return clusters
}
