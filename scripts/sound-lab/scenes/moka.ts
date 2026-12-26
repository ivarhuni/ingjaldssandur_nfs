// The mucking out, beat by beat, as a player hears it: one short radio play for each
// beat, through the game's own mixer. They show what a single sound cannot: whether
// there is silence before a landing, and whether the landing stands clear of what goes on.
import { MokaSound } from '../../../src/missions/moka/sound'
import { PartySound } from '../../../src/party/sound'
import { JoinerSound } from '../../../src/joiner-sound'
import type { Loose, Scene } from '../scene'

type Cue = readonly [at: number, play: (s: MokaSound) => void]
const play = (seconds: number, cues: readonly Cue[], held: (s: MokaSound, t: number) => void = () => {}): Scene => ({ seconds, play: async kit => {
  const game: Loose = await kit.game({ scene: 'race' }), sound: MokaSound = game.soundKit('moka', (c: BaseAudioContext, out: AudioNode) => new MokaSound(c, out))
  const list = [...cues].sort((a, b) => a[0] - b[0])
  let next = 0
  kit.run(t => { while (next < list.length && t >= list[next][0]) list[next++][1](sound); held(sound, t) })
} })
const land = (at: number, quiet: number, strength: number, who: 0 | 1 = 0, pan = 0): readonly Cue[] => [[at - quiet, s => s.silence(quiet)], [at, s => { s.splat(strength, pan); s.springs(who, strength / 2.5) }]]
const ramp = (t: number, from: number, to: number) => Math.max(0, Math.min(1, (t - from) / (to - from)))
const hold = (t: number, from: number, to: number) => t > from && t < to ? 1 : 0

export const scenes: Readonly<Record<string, Scene>> = {
  'moka-1-shovels': play(13, [
    [1.4, s => s.schlupp(0, .2)], [1.45, s => s.snap(-.3)], ...land(3.1, .2, 1, 0, -.1),
    [4.6, s => s.schlupp(0, .7)], [4.9, s => s.schlupp(1, 1)], ...land(7, .4, 2.5),
    [9.4, s => s.schlupp(1, .1)], [10.2, s => s.silence(.2)], [10.4, s => s.splat(.9, .3)], [11, s => s.slide(1)],
  ], (s, t) => { s.roof(.6); s.scrape(0, hold(t, 1, 1.35) + hold(t, 4, 4.5)); s.scrape(1, hold(t, 4.3, 4.8) + hold(t, 9, 9.3)) }),
  'moka-2-loaders': play(12, [
    [.3, s => s.door()], [4.4, s => { for (let i = 0; i < 5; i++) s.splat(.2 + .06 * i, i / 3 - .7) }], ...land(8, .4, 2.5, 1, .2), [10, s => s.splat(.4, .5)],
  ], (s, t) => { s.roof(.4); s.motor(0, 'loader', t < 1.2 ? 0 : .2 + .7 * hold(t, 2, 7)); s.motor(1, 'loader', t < 1.6 ? 0 : .2 + .7 * hold(t, 2.6, 7.4)); s.wheel(0, .7 * hold(t, 2, 7)); s.scrape(0, .8 * hold(t, 2.2, 7)); s.scrape(1, .8 * hold(t, 2.8, 7.4)) }),
  'moka-3-lump': play(13, [
    [4.5, s => s.silence(.7)], [5.2, s => s.plopp()], [5.7, s => { s.splat(4, -.4); s.springs(0, 1) }], [6.9, s => s.bump(1)], [7.05, s => s.bump(0)], [7.6, s => s.flap(-.2)], [7.8, s => s.flap(.2)],
    [9.8, s => s.rinse(.8)],
  ], (s, t) => { s.roof(.3); s.motor(0, 'loader', t < 6 ? .3 + .6 * hold(t, 2, 4.5) : 0); s.motor(1, 'loader', t < 6 ? .3 + .6 * hold(t, 2, 4.5) : 0); s.creak(ramp(t, 2, 4.5)) }),
  'moka-4-lorries': play(17, [
    ...land(3, .2, 1.2, 0), [4.2, s => s.toss(0)], [5, s => s.splat(.55, .35)], ...land(6.4, .4, 2.5, 1), ...land(11, .7, 5, 0), [11.05, s => { s.splat(5, .3); s.springs(1, 1) }], [13, s => s.flap(-.3)], [13.6, s => s.wiper(0)], [15.4, s => s.sigh(0)], [15.7, s => s.sigh(1)],
  ], (s, t) => { for (const who of [0, 1] as const) { s.motor(who, 'lorry', t < 15 ? .85 : .15); s.wheel(who, t < 15 ? .9 : 0) } }),
  'moka-5-tip': play(9, [
    [.3, s => s.springs(0, .4)], [.5, s => s.springs(1, .4)], [3.6, s => s.silence(.7)], [4.3, s => { s.splat(7); s.springs(0, 1); s.springs(1, 1) }], [7.8, s => s.splat(.9, .5)],
  ], (s, t) => { s.creak(ramp(t, 1.4, 3.5)); for (const who of [0, 1] as const) s.motor(who, 'lorry', .15) }),
  'moka-6-field': play(26, [
    [14.6, s => s.silence(.4)], [15, s => s.flap(.3)], [16.4, s => s.polish(.3)], [18.6, s => s.umbrella()], [19.8, s => { s.kick(); s.silence(.2) }], [21, s => s.splat(1.4, .4)], [22.2, s => s.silence(.7)], [22.9, s => s.flap(.1)], [24.9, s => s.pling(.1)],
  ], (s, t) => {
    s.motor(1, 'massey', t < 22 ? .8 : .15); s.wheel(1, t < 22 ? .5 : 0)
    s.throwing(t > 1 && t < 22 ? t < 6 ? .25 : 1 : 0)
    if (t > 4 && t < 24) s.grow(t / 26)
  }),
  // The ladder, with the silence each has before it: a shovelful, the giant, the wall, the last lump, the third hump, the tip.
  'moka-ladder': play(27, [
    ...land(2, .2, 1), ...land(5, .4, 2.5), ...land(8.5, .4, 3.2), [11.8, s => s.silence(.7)], [12.5, s => s.plopp()], [13.1, s => { s.splat(4, -.2); s.springs(0, 1) }], ...land(17, .7, 5, 0, -.3), [17.05, s => { s.splat(5, .3); s.springs(1, 1) }], [21.3, s => s.silence(.7)], [22, s => { s.splat(7); s.springs(0, 1); s.springs(1, 1) }],
  ], (s, t) => { for (const who of [0, 1] as const) s.motor(who, 'lorry', .6); s.roof(.3) }),
  'moka-small': play(16, [
    ...[.5, 1.5, 2.5].map((t, i): Cue => [t, s => s.toss(i % 2 ? 1 : 0)]), [1.3, s => s.splat(.55, .35)], [2.3, s => s.splat(.55, -.35)],
    ...Array.from({ length: 8 }, (_, i): Cue => [4 + .31 * i, s => s.hop(i % 2 ? 1 : 0)]), [7, s => { s.hop(0); s.hop(1) }], [8.2, s => s.kick()], [9.6, s => s.kick()], [11, s => s.pling()], [12.5, s => s.bloom(2.5)],
  ]),
  'moka-7-done': play(4, [[.5, s => s.done(0)], [2.2, s => s.done(1)]]),
  // What the game already has on the same bus, one after the other: the blanket, the joiner, a hit.
  'moka-beside': { seconds: 9, play: async kit => {
    const game: Loose = await kit.game({ scene: 'race' })
    const party: PartySound = game.soundKit('party', (c: BaseAudioContext, out: AudioNode) => new PartySound(c, out)), joiner: JoinerSound = game.soundKit('joiner', (c: BaseAudioContext, out: AudioNode) => new JoinerSound(c, out))
    const list: (readonly [number, () => void])[] = [[.5, () => party.whump(1)], [2, () => party.fling(1)], [3.5, () => joiner.nail()], [5, () => joiner.board(2.4, 1)], [7, () => game.playImpact('boom', .9, { distance: 12 })]]
    let next = 0
    kit.run(t => { while (next < list.length && t >= list[next][0]) list[next++][1]() })
  } },
}
