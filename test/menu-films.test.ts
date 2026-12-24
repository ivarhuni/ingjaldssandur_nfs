import assert from 'node:assert/strict'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { cars } from '../src/cars'
import { carPicture, carShot, dressKey, mixPaint } from '../src/car-shots'
import { courseAir, courseMoment, courseReel, modeFilm, moving, tipFilm, tips, type Moving } from '../src/course-films'
import { cupRoutes } from '../src/cup-routes'
import { placeMetal, trophyShot, trophyTurn } from '../src/cup-shots'
import { setLanguage } from '../src/i18n'
import { racingTracks } from '../src/tracks'
import type { SkyLight } from '../src/sky'

// The modules bring their stylesheets through Vite.
registerHooks({
  resolve: (specifier, context, next) => specifier.endsWith('.css') ? { url: new URL(specifier, context.parentURL).href, shortCircuit: true } : next(specifier, context),
  load: (url, context, next) => url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, context),
})
const { courseView } = await import('../src/course-view')
const { cupRounds } = await import('../src/cup-selector')
const { loadingShow, nextTip } = await import('../src/loading-show')
const { modesShown, modeWindow } = await import('../src/mode-window')

const lights: SkyLight[] = ['day', 'sunset', 'aurora', 'rain']
const film = (name: string) => fileURLToPath(new URL('../public/films/' + name + '.webm', import.meta.url))
const there = (shot: Moving | undefined, what: string) => {
  assert.ok(shot, what)
  assert.ok(existsSync(fileURLToPath(shot.still)), what + ': still ' + shot.still)
  for (const name of shot.films) assert.ok(existsSync(film(name)), what + ': film ' + name)
}

test('every course has its flight in every light and season, and its set piece', () => {
  for (const { id } of racingTracks) {
    for (const light of lights) for (const winter of [false, true]) there(courseAir(id, light, winter), id + ' ' + light)
    there(courseMoment(id), id)
    assert.deepEqual(courseReel(id, 'aurora')!.films, [id + '-piece', id + '-aurora'])
  }
  for (const id of ['road-624', 'training']) for (const light of lights) there(courseAir(id, light), id)
  for (const tip of tips) there(tipFilm(tip), tip)
  for (const mode of ['arena', 'drift', 'roam', 'story', 'trial'] as const) there(modeFilm(mode), mode)
  there(trophyTurn, 'trophy')
  assert.equal(courseAir('nowhere'), undefined)
})

test('low sun and rain are the day in another light, night and snow are their own films', () => {
  assert.deepEqual(['day', 'sunset', 'rain', 'aurora'].map(light => courseAir('brekka', light as SkyLight)!.tone), ['', 'sunset', 'rain', ''])
  assert.deepEqual(courseAir('brekka', 'aurora', true), { ...courseAir('brekka', 'day', true)!, tone: 'night' })
  assert.match(moving(courseAir('hals', 'rain')!, 'wide'), /class="film wide" data-tone="rain" data-film="hals-day"/)
})

test('no film is left over and none is heavy', () => {
  const files = readdirSync(fileURLToPath(new URL('../public/films/', import.meta.url))).filter(name => name.endsWith('.webm'))
  const used = new Set([...trophyTurn.films, ...tips.flatMap(tip => tipFilm(tip).films), ...(['arena', 'drift', 'roam', 'story', 'trial'] as const).flatMap(mode => modeFilm(mode).films),
    ...[...racingTracks.map(t => t.id), 'road-624', 'training'].flatMap(id => [...lights.flatMap(light => [false, true].flatMap(winter => courseAir(id, light, winter)!.films)), ...courseMoment(id)?.films ?? []])] as string[])
  assert.deepEqual(files.map(name => name.slice(0, -5)).filter(name => !used.has(name)), [])
  for (const name of files) assert.ok(statSync(film(name.slice(0, -5))).size < 3e6, name)
})

test('every machine has its photograph, and those with a paint shop one in black and one in white', () => {
  for (const car of cars) {
    assert.ok(existsSync(fileURLToPath(carShot(car))), car.id)
    if (!car.id.startsWith('massey')) for (const kind of ['black', 'white'])
      assert.ok(existsSync(fileURLToPath(new URL(`../src/art/cars/${car.id}-${kind}.webp`, import.meta.url))), car.id + ' ' + kind)
  }
})

test('a car is only repainted for another colour or another plate, and a Massey stays red', () => {
  const cx30 = cars.find(c => c.id === 'cx30')!, massey = cars.find(c => c.id === 'massey')!
  assert.equal(dressKey(cx30, {}), '')
  assert.equal(dressKey(cx30, { paint: cx30.paint.toUpperCase(), plate: 'Aron Máni' }), '')
  assert.equal(dressKey(cx30, { plate: 'Halla' }), 'cx30||classic|Halla')
  assert.equal(dressKey(cx30, { paint: '#0088FF' }), 'cx30|#0088ff|')
  assert.equal(dressKey(massey, { paint: '#0088ff', plate: 'Siggi' }), '')
  assert.ok(!carPicture(cx30, { plate: '"><b>' }).includes('"><b>'))
})

test('paint mixes between the black and the white photograph', () => {
  const dark = () => new Uint8ClampedArray([10, 10, 10, 255, 60, 60, 60, 128]), light = new Uint8ClampedArray([200, 200, 200, 255, 60, 60, 60, 128])
  assert.deepEqual([...mixPaint(dark(), light, '#000000')], [...dark()])
  assert.deepEqual([...mixPaint(dark(), light, '#ffffff')], [...light])
  const red = mixPaint(dark(), light, '#ff0000')
  assert.deepEqual([...red], [200, 10, 10, 255, 60, 60, 60, 128])
})

test('the loading screen shows the course, the seats, the laps and one trick', () => {
  const [car, other] = cars
  const shown = tips.map(() => nextTip())
  assert.deepEqual([...shown].sort(), [...tips].sort(), 'three races teach all three')
  const html = loadingShow({ title: 'Sæból & co', course: 'saebol', light: 'day', laps: 3, seats: [{ car, driver: 'aron', name: 'Aron Máni' }, { car: other, driver: 'joi', name: 'Jói Afi' }], key: () => 'RB' })
  assert.match(html, /data-seats="2"/)
  assert.equal(html.match(/<figure /g)!.length, 2)
  assert.equal(html.match(/show-laps">(<svg.*?<\/svg>)+/)![0].match(/<svg/g)!.length, 3)
  assert.match(html, /data-film="saebol-day"/)
  assert.match(html, /<kbd class="">RB<\/kbd>/)
  assert.ok(html.includes('Sæból &amp; co'))
  // A second try goes straight back in, and a place without a flight still has its machine.
  assert.ok(!loadingShow({ title: 'x', course: 'saebol', light: 'day', seats: [{ car }], again: true }).includes('show-tip'))
  assert.match(loadingShow({ title: 'Drift', light: 'day', seats: [{ car }] }), /no-air/)
})

test('the cup shows its three courses as photographs, the first one open', () => {
  for (const { tracks } of cupRoutes) {
    const html = cupRounds(tracks, '<', '>', 'sunset', false)
    assert.match(html, /data-open="0"/)
    assert.deepEqual([...html.matchAll(/data-film="([^"]+)"/g)].map(m => m[1]), tracks.map(t => t.id + '-piece ' + t.id + '-day'))
    assert.equal(html.match(/data-tone="sunset"/g)!.length, 3)
  }
})

test('a mode has a moving window with its sticker, and the one with the focus is open', () => {
  const html = modeWindow('drift')
  assert.deepEqual([...html.matchAll(/class="mode-pane on" data-mode="([^"]+)"/g)].map(m => m[1]), ['drift'])
  assert.equal(html.match(/class="menu-picture"/g)!.length, modesShown.length)
  for (const [, names] of html.matchAll(/data-film="([^"]+)"/g)) for (const name of names.split(' ')) assert.ok(existsSync(film(name)), name)
})

test('the course view carries the description for a screen reader and its figures for the eye', () => {
  setLanguage('is')
  const html = courseView(courseReel('hraun'), 'Áin "og" brúin', [['Hringir', 3]], '<i>met</i>')
  assert.ok(html.includes('aria-label="Áin &quot;og&quot; brúin"'))
  assert.ok(html.includes('<div>Hringir<b>3</b></div>'))
  assert.ok(html.includes('<i>met</i>'))
  assert.ok(!courseView(undefined, '', []).includes('specs'))
})

test('three metals for three places', () => {
  assert.deepEqual([1, 2, 3, 4].map(placeMetal), ['gold', 'silver', 'bronze', undefined])
  for (const metal of ['gold', 'silver', 'bronze'] as const) assert.ok(existsSync(fileURLToPath(trophyShot(metal))))
})
