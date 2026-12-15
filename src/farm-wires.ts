import * as T from 'three'
import type { Frame } from './farm-kit'

// Both strands share a single indexed mesh per scenery sector. Each side of
// the ribbon starts at the centreline, with its tangent and a signed edge.
function conductors(spans: [Frame,Frame][]) {
  const points: number[] = [], edges: number[] = [], indices: number[] = []
  const steps = 12, sag = 1.24
  for (const [n,[from,to]] of spans.entries()) for (const side of [-1,1]) {
    const a = from.point(side,7.88,0), b = to.point(side,7.88,0)
    const delta = b.clone().sub(a)
    const before = spans[n-1], after = spans[n+1]
    const tangent = new T.Vector3()
    for (let i = 0; i <= steps; i++) {
      const t = i/steps
      const point = a.clone().lerp(b,t)
      point.y -= 4*sag*t*(1-t)
      tangent.copy(delta).y -= 4*sag*(1-2*t)
      // Adjacent spans meet at the same cross-section on the insulator.
      if (i === 0 && before?.[1] === from) tangent.subVectors(b,before[0].point(side,7.88,0))
      if (i === steps && after?.[0] === to) tangent.subVectors(after[1].point(side,7.88,0),a)
      const k = points.length/3
      for (const edge of [-1,1]) {
        points.push(point.x,point.y,point.z)
        edges.push(tangent.x,tangent.y,tangent.z,edge)
      }
      if (i) indices.push(k-2,k-1,k, k,k-1,k+1)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('wire', new T.Float32BufferAttribute(edges,4))
  geometry.setIndex(indices)
  return geometry
}

// A 14 mm conductor quickly becomes smaller than a pixel. Expand the
// rasterized area, then integrate only the physical diameter into that pixel.
// Keeping both distances in metres gives perspective-correct interpolation.
const wireRadius = .007
const project = /* glsl */ `
  vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.);
  vec3 direction = mat3(modelViewMatrix) * wire.xyz;
  vec2 axis = direction.xy * -mvPosition.z + direction.z * mvPosition.xy;
  vec2 normal = vec2(-axis.y,axis.x) * inversesqrt(max(dot(axis,axis),1.e-10));
  float depth = max(.01,-mvPosition.z);
  float pixel = 2. * depth / (projectionMatrix[1][1] * viewHeight);
  float slope = dot(normal,mvPosition.xy)/depth;
  float radius = ${wireRadius} * sqrt(1. + min(4.,slope*slope));
  float offset = wire.w * (radius + 1.5*pixel);
  float visibility = 1. - smoothstep(45., 160., length(mvPosition.xyz));
  footprint = vec4(offset,radius,pixel,visibility);
  mvPosition.xy += normal * offset;
  gl_Position = projectionMatrix * mvPosition;
`

export function farmWires(spans: [Frame,Frame][]) {
  const height = new T.Uniform(1)
  const material = new T.MeshBasicMaterial({
    color:0x525656, side:T.DoubleSide, forceSinglePass:true, transparent:true, depthWrite:false,
  })
  material.onBeforeCompile = shader => {
    shader.uniforms.viewHeight = height
    shader.vertexShader = 'attribute vec4 wire; uniform float viewHeight; varying vec4 footprint;\n' +
      shader.vertexShader.replace('#include <project_vertex>', project)
    shader.fragmentShader = 'varying vec4 footprint;\n' +
      shader.fragmentShader.replace('#include <alphamap_fragment>', /* glsl */ `
        vec2 edge = (footprint.y - vec2(footprint.x,-footprint.x))/footprint.z;
        // Integral of a unit tent. Coverage transfers to the adjacent pixel
        // continuously as the wire moves between sample centres.
        vec2 t = max(1. - abs(edge), 0.);
        diffuseColor.a *= footprint.w * .5 * dot(sign(edge), 1. - t*t);
      `)
  }

  // The sun's orthographic depth pass only needs the true silhouette.
  const shadow = new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking, side:T.DoubleSide})
  shadow.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec4 wire;\n' + shader.vertexShader.replace('#include <project_vertex>', /* glsl */ `
      vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.);
      vec2 axis = (mat3(modelViewMatrix) * wire.xyz).xy;
      mvPosition.xy += vec2(-axis.y,axis.x) * inversesqrt(max(dot(axis,axis),1.e-10)) * (${wireRadius}*wire.w);
      gl_Position = projectionMatrix * mvPosition;
    `)
  }
  material.addEventListener('dispose', () => shadow.dispose())
  const mesh = new T.Mesh(conductors(spans),material)
  mesh.name = 'Farms · wires'
  mesh.castShadow = true
  mesh.customDepthMaterial = shadow
  const viewport = new T.Vector4()
  mesh.onBeforeRender = renderer => {
    height.value = renderer.getCurrentViewport(viewport).w
  }
  return mesh
}
