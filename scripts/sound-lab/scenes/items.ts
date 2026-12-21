// The item game as one seat hears it: each weapon told in one strip (ready,
// fired, in the air, landing, over), the warning from three sides, the cog and
// the pockets, and the family for heat, twins, draft, tail and catch. The
// events and shots are the ones race-items.ts raises; the booms are the ones
// track-powers.ts sends with them.
import { engineSpec } from '../../../src/audio'
import { boomMoment, impactEmits, type ItemKind } from '../../../src/item-core'
import { RaceFoley } from '../../../src/racing-foley'
import { makeRace, type Kit, type Loose, type Scene } from '../scene'
import type { Expect } from '../subjects'

interface Stage {
  t: number
  race: Loose
  foley: Loose
  event(kind: string, more?: Loose): void
  // metres ahead of the player, and metres to the right of them
  shot(kind: string, life: number, more?: Loose): Loose
  boom(kind: ItemKind, distance: number, delay?: number, pan?: number): void
  launch(delay: number): void
}
type Cue = readonly [at: number, play: (s: Stage) => void]

// Plays the cues in order. frame moves the shots.
function tell(seconds: number, cues: readonly Cue[], frame: (s: Stage, dt: number) => void = () => {}, expect?: Expect, more: Partial<Scene> = {}): Scene {
  return {seconds, expect, ...more, play: async (kit: Kit) => {
    const game = await kit.game(), s = game.studio, race = makeRace({rivals: true}), items = race.items
    // The circuits' deck: this race is a plain drive, which deals the old one.
    Object.defineProperty(items, 'legacyDeck', {value: false})
    race.player.speed = 30
    race.throttle = 1
    race.racers.forEach((car: Loose, i: number) => { if (car !== race.player) { car.distance = race.player.distance + 300 + 20 * i; car.lateral = 0 } })
    items.events.length = items.shots.length = 0
    const out = s.bus(s.roadLevel), bed = s.bus(out)
    const foley: Loose = new RaceFoley(s, out, race, false, false, false, bed.gain, engineSpec('cx30'),
      (t, kind, intensity, pan) => s.impact(s.booms, t, kind, intensity, {pan}))
    let id = 1, next = 0, last = 0
    const stage: Stage = {
      t: 0, race, foley,
      event(kind, {item = null, racer = 0, ahead = 0, side = 0, ...rest} = {}) {
        items.events.push({id: id++, kind, racer, item, age: 0, distance: race.player.distance + ahead, lateral: race.player.lateral + side, ...rest})
      },
      shot(kind, life, {ahead = 0, side = 0, ...rest} = {}) {
        const shot = {id: id++, kind, owner: 0, target: -1, distance: race.player.distance + ahead, lateral: race.player.lateral + side, speed: 60, sideSpeed: 0, life, ...rest}
        items.shots.push(shot)
        return shot
      },
      boom(kind, distance, delay = 0, pan = 0) { const m = impactEmits[boomMoment(kind)]; game.playImpact(m.kind, m.intensity, {distance, pan}, {delay}) },
      launch(delay) { const m = impactEmits.launch; game.playImpact(m.kind, m.intensity, {distance: 0}, {delay}) },
    }
    kit.run(t => {
      const dt = t - last
      last = t
      stage.t = t
      for (const shot of items.shots) shot.life -= dt
      for (let i = items.shots.length; i--;) if (items.shots[i].life <= 0) items.shots.splice(i, 1)
      for (const e of items.events) e.age += dt
      for (const state of items.states) {
        for (const key of ['shield', 'turbo', 'activeLeft', 'rolling', 'warning']) state[key] = Math.max(0, state[key] - dt)
        if (!state.activeLeft) state.active = null
      }
      frame(stage, dt)
      while (next < cues.length && t >= cues[next][0]) cues[next++][1](stage)
      foley.update(t, 1 / 60)
    })
  }}
}
const me = (s: Stage) => s.race.items.states[0]
const ready = (item: ItemKind, at = .2): Cue => [at, s => { Object.assign(me(s), {held: item, rolling: 0}); s.event('reveal', {item}) }]
const use = (item: ItemKind, more: (s: Stage) => void = () => {}, at = 1.6): Cue => [at, s => { me(s).held = null; s.event('use', {item}); more(s) }]
const runs = (item: ItemKind, seconds: number) => (s: Stage) => { Object.assign(me(s), {active: item, activeLeft: seconds}) }
const drop = (s: Stage, kind: string) => { const {shots} = s.race.items; shots.splice(0, shots.length, ...shots.filter((x: Loose) => x.kind !== kind)) }
// Flies away from the player at rel m/s.
const fly = (rel: number) => (s: Stage, dt: number) => { for (const shot of s.race.items.shots) shot.distance += (shot.rel ?? rel) * dt }
const weapon: Expect = {truePeak: -1, momentary: [-17, -8]}

const incoming = (ahead: number, closing: number, side: number, kind = 'homing.rocket', item: ItemKind = 'homing') => {
  const lands = Math.abs(ahead) / closing
  return tell(lands + 2.2, [
    [.2, s => { s.shot(kind, 5, {owner: 2, target: 0, ahead, side, rel: -Math.sign(ahead) * closing}); me(s).warning = 1.25; s.event('warning', {item, ahead, side}) }],
    [.2 + lands, s => { drop(s, kind); s.event('blast', {item, owner: 2}); s.event('hit', {item, owner: 2, reaction: 'flip'}); s.boom(item, 0) }],
  ], fly(0), {truePeak: -1})
}

const stories: Record<string, Scene> = {
  'weapon-bazooka': tell(5, [ready('bazooka'),
    use('bazooka', s => { s.launch(.06); s.shot('bazooka.rocket', 3) }),
    [2.5, s => { drop(s, 'bazooka.rocket'); s.event('blast', {item: 'bazooka', racer: 1, owner: 0, ahead: 54, side: 3}); s.event('hit', {item: 'bazooka', racer: 1, owner: 0, ahead: 54, side: 3}); s.boom('bazooka', 40, 0, .1) }],
  ], fly(60), weapon),
  'weapon-homing': tell(6, [ready('homing'),
    use('homing', s => { s.launch(.06); s.race.racers[2].distance = s.race.player.distance + 70; s.shot('homing.rocket', 7, {target: 2}) }),
    [3.6, s => { drop(s, 'homing.rocket'); s.event('blast', {item: 'homing', racer: 2, owner: 0, ahead: 70, side: -2}); s.event('hit', {item: 'homing', racer: 2, owner: 0, ahead: 70, side: -2}); s.boom('homing', 40, 0, -.1) }],
  ], fly(34), weapon),
  'weapon-gatling': tell(5, [ready('gatling'),
    use('gatling', s => { s.shot('gatling.stream', 1.25, {speed: 0}) }),
    [2.1, s => { s.event('hit', {item: 'gatling', racer: 1, owner: 0, ahead: 18, count: 3}) }],
    [2.6, s => { s.event('hit', {item: 'gatling', racer: 1, owner: 0, ahead: 18, count: 3}) }],
  ], fly(0), weapon),
  'weapon-mine': tell(7, [ready('mine'),
    use('mine', s => { s.launch(.03); s.shot('mine.mine', 15.85, {rel: 24}) }),
    [2.45, s => { for (const shot of s.race.items.shots) { shot.rel = 0; shot.speed = 0; shot.life = 15 } }],
    [5.5, s => { drop(s, 'mine.mine'); s.event('blast', {item: 'mine', racer: 1, owner: 0, ahead: 20}); s.event('hit', {item: 'mine', racer: 1, owner: 0, ahead: 20}); s.boom('mine', 20, .08) }],
  ], fly(0), weapon),
  'weapon-shockwave': tell(4, [ready('shockwave'), use('shockwave', runs('shockwave', .25)),
    [1.85, s => { s.event('blast', {item: 'shockwave', owner: 0}); s.boom('shockwave', 0); s.event('hit', {item: 'shockwave', racer: 1, owner: 0, ahead: 6, side: 3}) }],
  ], undefined, {truePeak: -1, momentary: [-14, -6]}),
  'weapon-shield': tell(6, [ready('shield'), use('shield', s => { me(s).shield = 3 })], undefined, weapon),
  'weapon-shield-hit': tell(3.2, [[.2, s => { me(s).shield = 3 }], [1.2, s => { me(s).shield = 0; s.event('block', {item: 'homing', owner: 2}); s.boom('gatling', 0) }]], undefined, weapon),
  'weapon-shield-perfect': tell(4, [[.2, s => { me(s).shield = 3 }],
    [.4, s => { me(s).shield = 0; s.event('block', {item: 'homing', owner: 2}); s.shot('shield.reflect', 7, {owner: 0, target: 2}) }]], fly(45),
    {truePeak: -1, momentary: [-17, -8], tone: {low: 1300, high: 1340, prominence: 15}}),
  'weapon-turbo': tell(5.5, [ready('turbo'), use('turbo', runs('turbo', 2.2))], undefined, weapon),
  'weapon-ride': tell(8, [ready('ride'), use('ride', s => { runs('ride', 4)(s); s.launch(.8) })], undefined, weapon),
  'weapon-firework': tell(8, [ready('firework'),
    use('firework', s => { s.launch(.06); s.shot('firework.rocket', 3.25, {target: 2}) }),
    [4.6, s => { drop(s, 'firework.rocket'); s.event('blast', {item: 'firework', racer: 2, owner: 0, ahead: 180}); s.boom('firework', 40) }],
  ], fly(60), weapon),
  'weapon-firework-overhead': tell(6, [
    [.2, s => { s.shot('firework.rocket', 3.25, {owner: 3, target: 0, ahead: -150, rel: 50}) }],
    [1.95, s => { me(s).warning = 1.25; s.event('warning', {item: 'firework', ahead: -60}) }],
    [3.2, s => { drop(s, 'firework.rocket'); s.event('blast', {item: 'firework', owner: 3}); s.event('hit', {item: 'firework', owner: 3}); s.boom('firework', 0) }],
  ], fly(0), {truePeak: -1}),
  'weapon-balebomb': tell(6, [ready('balebomb'),
    use('balebomb', s => { s.launch(.03); s.shot('balebomb.bale', 6.25, {speed: 45}) }),
    [4, s => { drop(s, 'balebomb.bale'); s.event('blast', {item: 'balebomb', racer: 0, owner: 0, ahead: 36}); s.event('hit', {item: 'balebomb', racer: 1, owner: 0, ahead: 37}); s.boom('balebomb', 36) }],
  ], fly(15), weapon),
  'weapon-wave': tell(7, [ready('wave'), use('wave', runs('wave', 2.5))], undefined, weapon),
  'weapon-jet': tell(8, [ready('jet'), use('jet', runs('jet', 3.1))], undefined, weapon),

  'warning-behind': incoming(-50, 40, -2),
  'warning-ahead': incoming(55, 44, 2),
  'warning-near-miss': tell(3, [[.2, s => { s.shot('bazooka.rocket', 3, {owner: 2, ahead: -45, side: 2.4}) }]], fly(55), {truePeak: -1}),

  'cog-pickup': tell(3.2, [[.2, s => { Object.assign(me(s), {held: 'bazooka', rolling: 1.5}); s.event('pickup') }], ready('bazooka', 1.7)], undefined, {truePeak: -1, momentary: [-21, -13]}),
  'cog-slam': tell(2, [[.2, s => { Object.assign(me(s), {held: 'turbo', rolling: 1.5}); s.event('pickup') }], [.6, s => { me(s).rolling = .25 }], ready('turbo', .85)], undefined, {truePeak: -1}),
  // Three pockets fill, and a fourth cog finds no room.
  'pockets-fill': tell(5, [0, 1, 2].map(n => [.2 + 1.3 * n, (s: Stage) => {
    Object.defineProperty(s.race.items, 'pockets', {value: 3, configurable: true})
    me(s).rack = Array.from({length: n + 1}, () => ({kind: 'mine', rolling: 0}))
    s.event('reveal', {item: ['mine', 'turbo', 'bazooka'][n]})
  }] as Cue).concat([[4.2, s => s.event('full')]]), undefined, {truePeak: -1}),
  // The same rocket cold and with one, two and three flames.
  'heat-bazooka': tell(8, [0, 1, 2, 3].map(heat => [.2 + 2 * heat, (s: Stage) => { s.launch(.06); s.event('use', {item: 'bazooka', heat}) }] as Cue), undefined, {truePeak: -1}),
  'heat-purr': tell(6, [], s => {
    Object.assign(me(s), {held: 'bazooka', rolling: 0})
    s.race.items.heatOf = () => s.t < .3 ? 0 : s.t < 2 ? 1 : s.t < 4 ? 2 : s.t < 5.6 ? 3 : 0
  }, {truePeak: -1, momentary: [-36, -24], tone: {low: 385, high: 399, prominence: 12}}),
  'style-air': tell(1.6, [[.2, s => { s.launch(.06); s.event('use', {item: 'homing', heat: 1, tags: 4}) }]], undefined, {truePeak: -1}),
  'style-draft': tell(3, [], s => { const fill = Math.min(1, Math.max(0, (s.t - .2) / 1.5)); Object.assign(me(s), {sog: fill, sogReady: fill >= 1 ? 4 : 0}) }, {truePeak: -1}),
  'style-twins': tell(5, [[.2, s => s.event('style', {item: 'bazooka', level: 2, tags: 128})], [2.2, s => s.event('style', {item: 'bazooka', level: 3, tags: 128})]], undefined, {truePeak: -1}),
  'style-tail': tell(4, [[.2, s => { me(s).trail = true }], [2.4, s => { me(s).trail = false; s.event('block', {item: 'homing', owner: 2, tags: 32}) }]], undefined, {truePeak: -1}),
  'style-catch': tell(3.4, [[.2, s => s.event('style', {item: 'homing', tags: 64})], [2, s => s.event('style', {tags: 256})]], undefined, {truePeak: -1}),
}
export const scenes = stories
