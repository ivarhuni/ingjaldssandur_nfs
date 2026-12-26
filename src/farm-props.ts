import type { Frame } from './farm-kit'
import { insects } from './farm-insects'
import { lampShare } from './farm-surface'
import { yardLight } from './farm-stand'
import { stand } from './farm-things'
import { icelandicFlag } from './farm-flag'

/** Things that belong to no yard are gathered with their neighbours. */
const nearby = (p: Frame) => `${Math.round(p.origin.x / 80)} ${Math.round(p.origin.z / 80)}`

const pale = 0xc3c4af, timber = 0x766552, wire = 0x565555, iron = 0xb7c5c7
const signs = [-1, 1]

export function powerPole(p: Frame) {
  if (stand('poles ' + nearby(p), { p, id: 'pole' })) return
  p.shape('drum', timber, 0, 3.81, 0, .18, 8.36, .18)
  p.box(0x696352, 0, 7.47, 0, 2.34, .14, .13)
  for (const s of signs) {
    p.beam(wire, [0, 6.67, 0], [s * .92, 7.47, 0], .04)
    p.shape('drum', 0x597b75, s, 7.7, 0, .12, .36, .12)
    p.shape('drum', iron, s, 7.82, 0, .16, .045, .16)
  }
}

export function spruce(p: Frame, h: number) {
  p.shade(.92 * h, .8 * h, .4)
  p.box(0x55483d, 0, h * .28, 0, .105, h * .87, .105, -.05)
  const w = .76 * h
  p.shape('rock', 0x283a29, 0, .42 * h, 0, .62 * w, .59 * h, .62 * w)
  p.shape('spruce', 0x344d32, 0, 0, 0, w, h, .87 * w)
}

export function bale(p: Frame) {
  // The flat strip touches the ground along the axis of the roll.
  p.shade(2.23, 2.56, .84, 'oval')
  p.kit.bales.push(p)
}

export function sheep(p: Frame, black: boolean) {
  p.shade(1.34, 2.15, .48)
  p.kit.flock.push({p,black})
}

function rubble(p: Frame, i: number, height: number) {
  const shade = [0x68665e, 0x47484a, 0x827d72, 0x545652][i % 4]
  p.shape('rock', shade, 0, height * .23, 0, 1.31, height, 1.24, i % 3 * .16)
  p.shape('rock', 0x676d42, 0, height * .61, 0, 1.29, .32, 1.19, (i % 3 - 1) * .15)
}

// Traces of collapsed farm walls, kept low and broken at the former sites.
export function remains(p: Frame, w: number, d: number, height: number) {
  let i = 0
  for (const side of signs) {
    for (let x = 0; x <= w; x++) {
      const h = height * (.67 + Math.sin(++i * 3.7) * .19 + Math.cos(x / 2) * .31)
      if (side === -1 || Math.abs(x - w * .5) > 1) rubble(p.ground(x - w / 2, side * d / 2, i), i, h)
    }
    for (let z = 1; z < d; z++) {
      const h = height * (.69 + Math.sin(++i * 5.2) * .18 + Math.sin(z * 1.05) * .37)
      if (h > .15) rubble(p.ground(side * w / 2, z - d / 2, i), i, h)
    }
  }
}

export function yardLamp(p: Frame, flatPool = true) {
  if (stand('lamp ' + nearby(p), { p, id: 'yardlamp' })) {
    const { light, winter } = p.kit, glow = lampShare(light)
    p.shade(1.3, 1.3, .5, 'oval')
    if (flatPool) p.at(1.4, 0, 0).pool(12, 12, .39)
    if (glow) yardLight(p.at(1.4, 5.75, 0), 16 * glow)
    if (glow && !winter && light !== 'rain') insects(p.at(1.4, 5.8, 0), glow)
    return
  }
  p.shade(1.5, 1.4)
  p.shape('drum', iron, 0, 2.65, 0, .128, 5.9, .128)
  p.shape('drum', wire, 0, .32, 0, .205, .88, .205)
  p.beam(iron, [0,5.57,0], [.34,6.05,0], .106)
  p.beam(iron, [.34,6.05,0], [1.31,6.05,0], .106)
  p.box(wire, 1.39, 6.04, 0, .67, .16, .34)
  p.shape('pane', 0xffedb3, 1.4, 5.92, 0, .5, .15, .28)
  for (let i = 0; i < 4; i++) {
    p.at(1.4, 5.91, 0, i * Math.PI / 2).shape('halo', 0xffb563, 0, 0, .18, 4, 4, 1)
  }
  if (flatPool) p.at(1.4, 0, 0).pool(12, 12, .39)
}

export function flagpole(p: Frame) {
  if (stand('flagpole ' + nearby(p), { p, id: 'flagpole' })) {
    p.shade(1.1, 1.1, .5, 'oval')
    icelandicFlag(p.at(.05, 7.62, 0))
    return
  }
  p.shape('drum', 0xf4f5eb, 0, 3.72, 0, .102, 8.17, .102)
  p.shape('rock', 0xdab671, 0, 7.86, 0, .17, .17, .17)
  p.box(pale, .099, 3.92, 0, .022, 7.41, .022)
}

/** The milk platform by the road: concrete with three cans on it. The same measures as the model (art/blender/farms/yard.py). */
export function milkTable(p: Frame) {
  const concrete = 0x9c9b93, can = 0x8d979b, snow = 0xe2ebf2
  p.shade(2.8, 2, .5)
  p.box(concrete, 0, .3, 0, 1.9, 1.4, 1.05)
  p.box(0xa9a89f, 0, 1.03, 0, 2.02, .1, 1.16)
  p.box(concrete, 1.12, .02, .2, .34, .3, .7)
  if (p.kit.winter) p.box(snow, 0, 1.1, 0, 1.94, .06, 1.08)
  for (const [x, z] of [[-.55, .05], [-.12, -.1], [.36, .12]]) {
    p.shape('drum', can, x, 1.33, z, .36, .5, .36)
    p.shape('drum', can, x, 1.64, z, .23, .14, .23)
    p.shape('drum', p.kit.winter ? snow : 0x747d81, x, 1.73, z, .28, .06, .28)
  }
}
/** A red box on a post, its door towards +z. */
export function postBox(p: Frame) {
  p.shade(.7, .8, .4)
  p.box(timber, 0, .5, 0, .1, 1.24, .1)
  p.box(0xb5332b, 0, 1.24, 0, .32, .34, .46)
  p.box(0x8d251f, 0, 1.24, .235, .26, .27, .02)
  if (p.kit.winter) p.box(0xe2ebf2, 0, 1.43, 0, .34, .06, .48)
}

const eaves = 0x313e49, stone = 0x818990
export function chimney(p: Frame, h: number, wall: number) {
  p.box(wall, 0, h - .4, 0, .48, 2.8, .51)
  p.box(stone, 0, h + 1.04, 0, .6, .1, .64)
  p.box(eaves, 0, h + 1.1, 0, .37, .07, .4)
}

export function lamp(p: Frame) {
  p.box(eaves, 0, .115, .08, .35, .09, .29)
  p.shape('pane', 0xffedb4, 0, 0, .12, .24, .18, .18)
  p.shape('halo', 0xffac4f, 0, -.28, .26, 4.5, 4.5, 1)
  p.at(0, 0, 1.6).pool(5.1, 6.4, .19)
}
