// Served by scripts/material-stills.mjs: one surface of src/material-library.ts under a low sun, four ways.
import * as T from 'three'
import { activateGraphics } from '../../src/graphics'
import { dressGround, fittings, grounds, hangMaterials, hasMaterial, libraryMaterial, loadMaterials, materialsReady, metreUV, type FittingId, type GroundId } from '../../src/material-library'

const win = window as unknown as { show: (id: string, quality: 'low' | 'medium' | 'high', view: string) => Promise<unknown>, ready: boolean }
const r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
r.setPixelRatio(1); r.setSize(innerWidth, innerHeight); r.setClearColor('#a9c1d6'); document.body.append(r.domElement)
r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap
const asked = performance.now()
await loadMaterials('/materials/')
const loaded = Math.round(performance.now() - asked)

const wetGround = (id: GroundId) => `
  vec3 eye = normalize(cameraPosition - at), sun = inverseTransformDirection(directionalLights[0].direction, viewMatrix);
  g = groundDeep(${grounds.indexOf(id)}, at.xz, dx.xz, dy.xz, eye.xzy, sun.xzy, 20, lit);
  g = groundWet(g, .85, groundDepth[${grounds.indexOf(id)}] * (.42 + .2 * sin(at.x * .9) * sin(at.z * .7 + 1.)));
  up = groundNormal(up, vec3(1., 0., 0.), vec3(0., 0., 1.), g.slope);`

win.show = async (id, quality, view) => {
  activateGraphics({ quality } as never)
  const t0 = performance.now()
  void hangMaterials(r)
  r.toneMappingExposure = 1.05
  const scene = new T.Scene(), sun = new T.DirectionalLight('#ffeedb', 5.2), sky = new T.HemisphereLight('#bcd6f2', '#8a8375', 2.6)
  scene.add(sun, sun.target, sky); scene.background = new T.Color('#a9c1d6'); scene.fog = new T.Fog('#a9c1d6', 60, 420)
  sun.position.set(-34, 13, 18).multiplyScalar(2); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 200 }); sun.shadow.normalBias = .02
  const cam = new T.PerspectiveCamera(50, 1.6, .05, 900), shots: [number[], number[], number, T.Object3D][] = []
  const wide = new T.PlaneGeometry(800, 800).rotateX(-Math.PI / 2)
  if ((grounds as readonly string[]).includes(id)) {
    if (!hasMaterial(id as GroundId)) throw Error('No files for ' + id)
    const plain = () => new T.MeshStandardMaterial({ color: '#fff', roughness: 1, metalness: 0 })
    const dry = new T.Mesh(wide, dressGround(plain(), id as GroundId, { deep: 20 })), wet = new T.Mesh(wide, dressGround(plain(), id as GroundId, { code: wetGround(id as GroundId) }))
    const face = new T.Mesh(metreUV(new T.BoxGeometry(60, 26, 20)), dressGround(plain(), id as GroundId)); face.position.y = 13
    const hill = new T.Group(); hill.add(face, new T.Mesh(wide, dressGround(plain(), 'gravel-loose')))
    if (id === 'cliff') shots.push([[-7, 1.7, 26], [2, 6, 10], 55, hill], [[-1, 2, 13.2], [.2, 2.1, 10], 45, hill], [[-26, 12, 60], [2, 10, 10], 40, hill], [[14, 3, 17], [0, 9, 10], 60, hill])
    else shots.push([[0, 1.15, 0], [3, .62, -4], 58, dry], [[0, 1, 0], [.05, 0, -.45], 42, dry], [[0, 16, 0], [6, 0, -24], 50, dry], [[0, .9, 0], [-3, .32, 4], 58, wet])
  } else {
    const paints: Partial<Record<FittingId, string>> = { corrugated: '#6dad68', chipped: '#14233b' }, material = libraryMaterial(id as FittingId, { paint: paints[id as FittingId] }), group = new T.Group(), lay = (g: T.BufferGeometry, x: number, y: number, z: number, turn = 0) => {
      const m = new T.Mesh(metreUV(g), material); m.position.set(x, y, z); m.rotation.y = turn; m.castShadow = m.receiveShadow = true; group.add(m); return m }
    const floor = new T.Mesh(wide, dressGround(new T.MeshStandardMaterial({ metalness: 0, roughness: 1 }), 'gravel-loose', { deep: 12 })); floor.receiveShadow = true
    lay(new T.BoxGeometry(7, 3.2, .2), 0, 1.6, -1); lay(new T.BoxGeometry(1.2, 1.2, 1.2), 1.7, .6, 1.5, .5); lay(new T.BoxGeometry(5, .08, 3), -1, .06, 1.6)
    group.add(floor)
    shots.push([[-1.6, 1.6, 6.4], [.1, 1.1, 0], 45, group], [[-.9, 1.7, .5], [-.6, 1.55, -.9], 50, group], [[9, 5, 13], [0, 1, 0], 35, group], [[-1, .5, 3.6], [-.4, .1, 1.2], 55, group])
    scene.environment = new T.PMREMGenerator(r).fromScene(new T.Scene().add(new T.Mesh(new T.SphereGeometry(50), new T.ShaderMaterial({ side: T.BackSide, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec3 d; void main(){ float y = normalize(d).y; vec3 c = y > 0. ? mix(vec3(.72,.78,.84), vec3(.16,.32,.62), pow(y, .6)) : vec3(.14,.13,.11); gl_FragColor = vec4(c, 1.); }' }))), .02).texture
    scene.environmentIntensity = .75; sky.intensity = .3; r.toneMappingExposure = .82
  }
  await materialsReady()
  const hung = performance.now() - t0
  const w = innerWidth, h = innerHeight, one = view === 'all' ? -1 : Number(view)
  r.setScissorTest(true)
  shots.forEach(([eye, aim, fov, body], i) => {
    if (one >= 0 && i !== one) return
    if (one >= 0) { r.setViewport(0, 0, w, h); r.setScissor(0, 0, w, h) }
    else { const x = i % 2 * w / 2, y = (1 - (i >> 1)) * h / 2; r.setViewport(x, y, w / 2 - 3, h / 2 - 3); r.setScissor(x, y, w / 2 - 3, h / 2 - 3) }
    scene.add(body); cam.fov = fov; cam.aspect = w / h; cam.position.fromArray(eye); cam.lookAt(...(aim as [number, number, number])); cam.updateProjectionMatrix()
    r.render(scene, cam); scene.remove(body)
  })
  return { loaded, hung: Math.round(hung), gl: r.getContext().getError() }
}
win.ready = true
