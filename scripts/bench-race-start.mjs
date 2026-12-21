// node --import tsx --expose-gc scripts/bench-race-start.mjs --trees before=<src>,after=<src> [--rounds 5] [--only starts|parts] [--json out.json]
// What a race start costs in JavaScript: no GPU, no shader compiler, no canvas
// raster (scripts/stub-webgl.mjs stands in for all three). bench-race-browser.mjs
// measures the whole freeze in a real build.
//
// starts: every sample is a new process, so its first race runs cold, as after
// a launch. "menu" gives each tree the idle work it does itself before every
// start, until there is none left. The order of the trees turns every round.
// parts: both trees in one warm process, by turns.
// Take medians, and hold the machine quiet around it.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { installBrowser } from './stub-webgl.mjs'

const option = (name, fallback) => {
  const i = process.argv.indexOf('--' + name)
  return i < 0 ? fallback : process.argv[i + 1]
}
const load = src => (name, optional) => {
  const url = pathToFileURL(src + '/' + name + '.ts').href
  return optional ? import(url).catch(error => { if (error.code === 'ERR_MODULE_NOT_FOUND') return; throw error }) : import(url)
}
const median = values => {
  const a = [...values].sort((x, y) => x - y)
  return (a[a.length >> 1] + a[(a.length - 1) >> 1]) / 2
}
const spread = values => [Math.min(...values), Math.max(...values)].map(v => +v.toFixed(1)).join(' to ')
const light = 'aurora', quality = 'high'

async function starts(src, menu) {
  const { host } = installBrowser({}), at = load(src)
  const [{ Stage }, { Race }, { Cup }, { readProfile }, { cars, makeTune }, { racingTracks }, { applyDriverPlate },
    { TerrainDraft }, { prepareHay }, { prepareMaps }, next] = await Promise.all([at('stage'), at('race'), at('cup'), at('profile'),
    at('cars'), at('tracks'), at('plates'), at('terrain-height'), at('hayfields'), at('descent-map'), at('next-race', true)])
  const p = { ...readProfile(null), quality, light }, course = id => racingTracks.find(track => track.id === id)
  const rounds = ['hals', 'saebol', 'brekka'].map(course), car = cars[0], slices = [], result = {}
  let stage, draft
  const open = () => {
    const t = performance.now()
    stage ??= new Stage(host, p)
    return performance.now() - t
  }
  // As the frame loop of src/main.ts does on a menu or a results page.
  function wait(view) {
    const plan = next?.nextRace(view), track = plan?.track ?? view.track
    if (draft?.track !== track) draft = new TerrainDraft(track)
    let done = false
    while (!done) {
      const t = performance.now()
      done = prepareMaps(1) && prepareHay(2) && draft.prepare(2)
      if (done) {
        draft.activate()
        if (plan) done = stage.prepareRace(plan, 2)
      }
      slices.push(performance.now() - t)
    }
  }
  function go(name, track, cup) {
    const view = { screen: cup?.results.length ? 'finish' : 'map', from: 'home', track, car, plate: 'Ásta', p, rounds, cup,
      passMode: false, saved: () => undefined }
    if (menu) wait(view)
    if (cup?.results.length) cup.next()
    const t = performance.now()
    if (!stage) open()
    if (draft?.track === track) draft.activate()
    draft = undefined
    applyDriverPlate(car.id, 'Ásta', 'classic')
    const race = new Race(cup?.raceTrack ?? track, car, makeTune(car), false, p.level, 0, p.assist, cup?.rivals)
    race.items.setSeed(624)
    race.seedGrid(624)
    stage.start(race, makeTune(car), undefined, light, false)
    result[name] = performance.now() - t
    for (let i = 0; i < 3; i++) {
      race.step(1 / 120, { steer: 0, throttle: 1, brake: 0 })
      stage.drawRace(race, 1 / 60)
    }
    return race
  }
  // The new tree makes its renderer in a quiet moment of the menu.
  if (menu && next) result.renderer = open()
  go('first', course('brekka'))
  go('rematch', course('brekka'))
  go('other', course('hraun'))
  const cup = new Cup(car, rounds, p.level)
  for (const [i, name] of ['cup1', 'cup2', 'cup3'].entries()) {
    const race = go(name, rounds[i], cup), finish = cup.raceTrack.length * cup.raceTrack.laps
    for (const [place, racer] of race.racers.entries()) {
      racer.distance = finish + 20 - place
      racer.finished = 100 + place
    }
    cup.record(race)
  }
  global.gc?.()
  const { heapUsed, arrayBuffers } = process.memoryUsage()
  result.racingMB = (heapUsed + arrayBuffers) / 2 ** 20
  stage.stop()
  global.gc?.()
  const after = process.memoryUsage()
  result.menuMB = (after.heapUsed + after.arrayBuffers) / 2 ** 20
  console.log(JSON.stringify({ result, slices }))
}

async function parts(trees, rounds) {
  const T = await import('three'), { host } = installBrowser({}), times = new Map()
  const note = (part, tree, ms) => {
    const row = times.get(part) ?? {}
    ;(row[tree] ??= []).push(ms)
    times.set(part, row)
  }
  const clock = work => { const t = performance.now(); work(); return performance.now() - t }
  const chunks = { ...T.ShaderChunk }
  for (const tree of trees) {
    // The trees share one three. Each patches its fog, and expects it whole.
    Object.assign(T.ShaderChunk, chunks)
    const at = load(tree.src)
    const [{ Stage }, { Race }, { GridDetail }, { bakeItemAtlas }, { terrainFor }, { racingTracks }, { cars, makeTune },
      { readProfile }, { activateGraphics }, { stuntCourse }, { makeVehicle }, store, normals] = await Promise.all([at('stage'), at('race'),
      at('grid-detail'), at('item-atlas'), at('terrain-height'), at('tracks'), at('cars'), at('profile'), at('graphics'),
      at('stunt-course'), at('vehicle'), at('rival-store', true), at('fast-normals', true)])
    const p = { ...readProfile(null), quality, light }, stage = new Stage(host, p)
    const [one, two] = ['brekka', 'hals'].map(id => racingTracks.find(track => track.id === id))
    const normal = normals?.fastNormals ?? (geometry => geometry.computeVertexNormals())
    activateGraphics(p)
    const body = [], ground = new T.PlaneGeometry(1, 1, 299, 299)
    makeVehicle(cars[0], makeTune(cars[0])).root.traverse(node => {
      if (node instanceof T.Mesh && node.geometry.index) body.push(node.geometry.clone())
    })
    const race = new Race(one, cars[0], makeTune(cars[0]), false, 'rookie')
    const landscape = track => {
      stage.landscape(track, light, 'race', true, false, 'all')
      // The old tree adds the set pieces after its landscape.
      if (!store) stage.scene.add(stuntCourse(track, light, false, 'all', stage.reflected).root)
    }
    tree.round = () => {
      note('normals of a ground of 90,000 points', tree.name, clock(() => normal(ground)))
      note('normals of one road car, ' + body.length + ' meshes', tree.name, clock(() => body.forEach(normal)))
      store?.stockRivals.clear()
      for (const name of ['eleven rivals, first race', 'eleven rivals, next race']) {
        const grid = new GridDetail(race)
        // Taking the cars back is part of keeping them.
        note(name, tree.name, clock(() => {
          race.racers.slice(1).forEach(({ car }, i) => grid.rival(car, i + 1))
          grid.release?.()
        }))
      }
      note('item atlas, when nothing was baked ahead', tree.name, clock(() => bakeItemAtlas(624)))
      terrainFor(one)
      terrainFor(two)
      note('terrain of a course driven before', tree.name, clock(() => terrainFor(one)))
      stage.valleys?.clear()
      landscape(one)
      stage.stop()
      note('landscape, the same course again', tree.name, clock(() => landscape(one)))
      stage.stop()
      note('landscape, another course', tree.name, clock(() => landscape(two)))
      stage.stop()
      // Free Roam, the story and Karmageddon share this path. Their own parts come on top.
      note('landscape of Free Roam', tree.name, clock(() => stage.prepareField(stage.field(one, 'day', false, false))))
      stage.stop()
      note('landscape of Karmageddon', tree.name, clock(() => stage.prepareField(stage.field(one, light, true, false))))
      stage.stop()
    }
  }
  // Two rounds for the compiler, then those that count.
  for (let round = -2; round < rounds; round++) {
    for (const tree of round % 2 ? [...trees].reverse() : trees) {
      global.gc?.()
      tree.round()
    }
    if (round === -1) times.clear()
  }
  return [...times].map(([part, row]) => ({ part, ...row }))
}

function compare(rows, label, names) {
  const table = rows.map(row => {
    const out = { [label]: row[label] }
    for (const name of names) if (row[name]) out[name] = +median(row[name]).toFixed(2)
    const [a, b] = names
    // Sub-tenth-millisecond lookups are too short to give a meaningful ratio.
    if (row[a] && row[b]) out.factor = median(row[b]) < .1 ? '<0.1 ms' : +(median(row[a]) / median(row[b])).toFixed(2)
    for (const name of names) if (row[name]) out[name + ' range'] = spread(row[name])
    return out
  })
  console.table(table)
  return table
}

if (process.argv.includes('--child')) await starts(option('child'), option('menu') === '1')
else {
  const trees = option('trees', 'after=src').split(',').map(pair => {
    const [name, src] = pair.split('=')
    return { name, src: resolve(src) }
  })
  const rounds = Number(option('rounds', '5')), only = option('only'), names = trees.map(({ name }) => name), out = { rounds, node: process.version }
  if (only !== 'parts') {
    const samples = []
    for (let round = 0; round < rounds; round++) for (const menu of [0, 1]) for (const tree of round % 2 ? [...trees].reverse() : trees) {
      const text = execFileSync(process.execPath, ['--import', 'tsx', '--expose-gc', process.argv[1], '--child', tree.src, '--menu', String(menu)],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 2 ** 26 })
      samples.push({ tree: tree.name, menu, round, ...JSON.parse(text.trim().split('\n').at(-1)) })
    }
    const rows = []
    for (const menu of [0, 1]) for (const start of ['renderer', 'first', 'rematch', 'other', 'cup1', 'cup2', 'cup3', 'racingMB', 'menuMB']) {
      const row = { start: (menu ? 'after menu time: ' : 'at once: ') + start }
      for (const name of names) {
        const values = samples.filter(s => s.tree === name && s.menu === menu).map(s => s.result[start]).filter(v => v !== undefined)
        if (values.length) row[name] = values
      }
      if (Object.keys(row).length > 1) rows.push(row)
    }
    out.starts = compare(rows, 'start', names)
    out.slices = names.map(name => {
      const runs = samples.filter(s => s.tree === name && s.menu), all = runs.flatMap(s => s.slices).sort((a, b) => b - a)
      const over = ms => +(all.filter(v => v > ms).length / runs.length).toFixed(1)
      return { tree: name, 'frames a session': Math.round(all.length / runs.length), 'ms a session': Math.round(all.reduce((a, b) => a + b, 0) / runs.length),
        'median of the longest': +median(runs.map(s => Math.max(...s.slices))).toFixed(1), 'over 2.5 ms': over(2.5), 'over 4 ms': over(4), 'over 8 ms': over(8) }
    })
    console.log('Idle work, a frame at a time with 2 ms each')
    console.table(out.slices)
    out.samples = samples
  }
  if (only !== 'starts') {
    const rows = await parts(trees, rounds)
    out.parts = compare(rows, 'part', names)
    out.partSamples = rows
  }
  if (option('json')) writeFileSync(option('json'), JSON.stringify(out, null, 1))
}
