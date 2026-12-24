// The photo booth of the garage: every part and every vehicle, photographed from the game's own models.
// Runs inside a page that has the garage open (window.stage), and gives back [name, picture] pairs.
// The head of develop.py says how the pictures get into src/art/garage.
async (only) => {
  const { cars, makeTune } = await import('/src/cars.ts')
  const { rims, tractorRims, finishes, compounds, spoilers, cabStyles } = await import('/src/parts.ts')
  const stage = window.stage, { barn } = stage, canvas = stage.canvas.domElement, out = []
  const Colour = stage.scene.background.constructor, rest = () => new Promise(done => setTimeout(done))
  stage.p.motion = false
  stage.angle = -.78
  stage.drawGarage(0)
  // look: from where round the car (0 its nose), how far, how high, at what, through which lens.
  const shot = (name, look, wide = 256, tall = 256, floor = false) => {
    const { angle, far, high, aim, fov = 20, steer = 0 } = look, view = stage.view
    stage.drawGarage(0)
    if (!floor) barn.root.removeFromParent()
    stage.scene.background = new Colour(floor ? 0x0a0706 : 0x1b2532)
    if (steer) stage.garage.update(1, 0, steer, false, false)
    view.clearViewOffset()
    view.fov = fov
    view.position.set(aim[0] + Math.sin(angle) * far, high, aim[2] - Math.cos(angle) * far)
    view.lookAt(...aim)
    view.updateProjectionMatrix()
    stage.roomShow.focus.lens = 0
    stage.focus = undefined
    barn.table.rotation.y = 0
    barn.shade(stage.garage.root, 0)
    stage.renderView(0)
    const c = Object.assign(document.createElement('canvas'), { width: wide * 2, height: tall * 2 }), h = canvas.height, w = h * wide / tall
    c.getContext('2d').drawImage(canvas, (canvas.width - w) / 2, 0, w, h, 0, 0, wide * 2, tall * 2)
    out.push([name, c.toDataURL('image/png')])
    if (!floor) stage.scene.add(barn.root)
  }
  const wanted = name => !only || only.test(name)
  const build = (id, change) => { const car = cars.find(c => c.id === id); stage.showroom(car, { ...makeTune(car), ...change }); return stage.garage }
  for (const car of cars) for (const kit of ['street', 'rally', 'turbo']) {
    const name = 'car-' + car.id + '-' + kit
    if (!wanted(name)) continue
    build(car.id, { kit })
    const { tallCab, bike } = stage.garage.root.userData
    shot(name, { angle: -.72, far: tallCab ? 13.6 : bike ? 7.1 : 10.3, high: tallCab ? 1.8 : 1.2, aim: [0, tallCab ? 1.30 : bike ? .72 : .70, 0], fov: 17 }, 256, 176, true)
    await rest()
  }
  for (const [set, id, styles] of [['road', 'cx30', rims], ['tractor', 'massey', tractorRims], ['bike', 'motorbike', rims]]) {
    const wheel = more => {
      const { front, rear, radius, rearTyre } = stage.garage.axles, z = set === 'tractor' ? rear : front, side = set === 'bike' ? 0 : -(rearTyre?.x ?? .8)
      return { angle: -Math.PI / 2 + .24, far: radius * 11, high: radius * 1.35, aim: [side, radius, z], fov: 12.6, ...more(radius, z, side) }
    }
    for (const rim of styles) if (wanted(set + '-rim-' + rim)) { build(id, { rim }); shot(set + '-rim-' + rim, wheel(() => ({}))); await rest() }
    for (const finish of finishes) if (wanted(set + '-finish-' + finish)) { build(id, { finish, rim: set === 'tractor' ? 'stock' : 'blade' }); shot(set + '-finish-' + finish, wheel((r, z, x) => ({ angle: -Math.PI / 2 + .5, far: r * 11, high: r * 2.4, fov: 6.4, aim: [x, r * 1.05, z] }))); await rest() }
    for (const tyres of compounds) if (wanted(set + '-tyres-' + tyres)) { build(id, { tyres }); shot(set + '-tyres-' + tyres, wheel((r, z, x) => ({ angle: set === 'tractor' ? -Math.PI + .72 : -.70, far: r * 11, high: r * 2.1, fov: 11.5, aim: [x, r * .96, z] }))); await rest() }
    for (const spoiler of [...spoilers, 'off']) if (wanted(set + '-spoiler-' + spoiler)) {
      build(id, spoiler === 'off' ? { wing: false } : { wing: true, spoiler })
      const { rear } = stage.garage.axles
      shot(set + '-spoiler-' + spoiler, set === 'tractor' ? { angle: 2.45, far: 14, high: 4.4, aim: [0, 1.95, rear - .2], fov: 13.5 } : set === 'bike' ? { angle: -1.12, far: 6, high: 1.2, aim: [0, .84, -.70], fov: 7 } : { angle: 2.55, far: 10, high: 2.1, aim: [0, 1.06, rear + .3], fov: 12 })
      await rest()
    }
  }
  for (const cab of cabStyles) if (wanted('tractor-cab-' + cab)) { build('massey', { cab }); shot('tractor-cab-' + cab, { angle: -1.0, far: 14, high: 2.5, aim: [0, 1.95, .5], fov: 11 }); await rest() }
  for (const neon of [true, false]) if (wanted('neon-' + neon)) { build('cx30', { neon, accent: '#33e2ed', paint: '#1a2027' }); shot('neon-' + neon, { angle: -1.12, far: 8.6, high: 1.5, aim: [-.3, .30, 0], fov: 17 }, 256, 176, true); await rest() }
  return out
}
