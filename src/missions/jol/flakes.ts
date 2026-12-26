import * as T from 'three'

// The first snow of the night, slow and far apart. The flakes stand in a box
// that goes with the lens and never end; nobody places one.

const many = 900, box = 30, tall = 15

export function flakes() {
  const geometry = new T.InstancedBufferGeometry(), seeds = new Float32Array(4 * many)
  geometry.setIndex([0, 1, 2, 2, 3, 0])
  geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  let n = 624
  const lot = () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < seeds.length; i++) seeds[i] = lot()
  geometry.setAttribute('seed', new T.InstancedBufferAttribute(seeds, 4))
  geometry.instanceCount = many
  const time = { value: 0 }, amount = { value: 0 }
  const mesh = new T.Mesh(geometry, new T.ShaderMaterial({
    name: 'Heim fyrir jól · hundslappadrífa', uniforms: { time, amount }, transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: /* glsl */`
      attribute vec4 seed;
      uniform float time, amount;
      varying vec2 corner;
      varying float level;
      void main() {
        const vec3 room = vec3(${box.toFixed(1)},${tall.toFixed(1)},${box.toFixed(1)});
        float a = 6.283 * seed.w;
        vec3 fall = vec3(.22 * time + .35 * sin(time * (.5 + .4 * seed.w) + a), -time * (.62 + .3 * seed.w), .10 * time + .35 * cos(time * (.45 + .3 * seed.x) + a));
        vec3 p = cameraPosition + mod(seed.xyz * room + fall - cameraPosition,room) - .5 * room;
        vec4 q = viewMatrix * vec4(p,1.);
        float depth = max(.01,-q.z);
        q.xy += position.xy * max(.012 + .012 * seed.x,depth * .0009);
        gl_Position = projectionMatrix * q;
        corner = position.xy;
        // None close to the glass, and none that ends at the wall of the box.
        level = smoothstep(1.6,3.6,depth) * smoothstep(15.,10.,length(p - cameraPosition)) * step(seed.w,amount) * .8;
      }`,
    fragmentShader: /* glsl */`
      varying vec2 corner;
      varying float level;
      void main() {
        float r = dot(corner,corner);
        if (r > 1. || level <= 0.) discard;
        gl_FragColor = vec4(.80,.87,.98,level * (1. - r));
        #include <colorspace_fragment>
      }`,
  }))
  mesh.name = 'Heim fyrir jól · hundslappadrífa'
  mesh.frustumCulled = false
  mesh.renderOrder = 5
  return {
    mesh,
    /** much: 0 none, 1 all of them. t in seconds. */
    fall(t: number, much: number) { time.value = t; amount.value = much; mesh.visible = much > 0 },
    dispose() { mesh.removeFromParent(); geometry.dispose(); mesh.material.dispose() },
  }
}
