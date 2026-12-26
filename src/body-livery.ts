import { paintBrand } from './brand-badge'
import { vehicleCanvas } from './vehicle-detail'
import { CanvasTexture, SRGBColorSpace } from 'three'
import type { Car, Tune } from './types'
import { paintWord } from './wordmark'
import { racingPanels } from './body-stripes'
import { boltGlass } from './bolt-livery'
import { paintPlate } from './plates'
import { repaintable } from './plate-repaint'
import { hasBolt } from './cars'
import type { UV } from './body-mesh'

export const atlas = (x: number, y: number): UV => [x / 2048, 1 - y / 1024]
// Share the unused end of the model-name tile with both raised badges.
export const brandUV = (u:number, v:number) => atlas(811+u*168, 1013-v*92)
export const sideUV = (side: number, u: number, v: number) => atlas(4 + 1528 * u, (side > 0 ? 388 : 4) + (1 - v) * 376)
export const topUV = (x: number, z: number) => atlas(1792 + x * 244, 5 + z * 1014)

// Paint the wrap in metres normalized to the panels. Both sides have their
// own lettering so the lettering stays legible when the artwork is mirrored.
// A modelled body wears its names cut out, without the dark ribbon behind them.
export function makeLivery(car: Car, tune: Tune, number: string, cut = false): CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const { canvas, ctx: c } = vehicleCanvas(2048, 1024)
  if (!c) return null
  const black = '#0b1019', ice = '#f6f8ff'
  const crystal = car.id === 'cx30' && tune.paint === car.paint && tune.accent === car.accent
  const accent = crystal ? '#c0c7cb' : tune.accent
  const text = (label: string, x: number, y: number, size: number, color: string, width: number, italic = false) => {
    c.fillStyle = color
    c.textAlign = 'center'
    c.font = (italic ? 'italic ' : '') + '900 ' + size + 'px Arial, sans-serif'
    c.fillText(label, x, y, width)
  }
  const polygon = (color: string, ...p: number[]) => {
    c.fillStyle = color
    c.beginPath()
    for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1])
    c.closePath()
    c.fill()
  }
  c.fillStyle = tune.paint
  c.fillRect(0, 0, 2048, 1024)
  racingPanels(c,car,tune,number,accent)
  paintPlate(c,car.id,0,776,512,128)
  c.fillStyle = black
  c.fillRect(525, 778, 1000, 121)
  for (let i = 0; i < 3; i++) {
    const k = 40 * i
    polygon(i === 2 ? accent : ice, 609 + k, 881, 658 + k, 795, 691 + k, 795, 642 + k, 881)
  }
  paintWord(c, 'INGJALDSSANDUR', 763, 797, 700, 83, ice)
  c.fillStyle = '#131d27'
  // On silver the name of the model is dark, or nobody could read it.
  const letters = car.id === 'cx3' ? '#141b26' : '#d5e8f4'
  if (cut) {
    c.clearRect(0, 902, 1525, 122)
    // A breath of their own colour round the letters, or their edges blend towards black.
    c.globalAlpha = .06
    c.fillStyle = letters
    c.fillRect(0, 902, 798, 122)
    c.fillStyle = accent
    c.fillRect(996, 902, 529, 122)
    c.globalAlpha = 1
    if (tune.bolt && hasBolt(car)) boltGlass(c)
  } else c.fillRect(0, 918, 1525, 100)
  const estate = car.id === 'volvo'
  const model = estate ? 'V O L V O' : car.model.toUpperCase()
  c.font = (estate ? '' : 'italic ') + '900 94px Arial, sans-serif'
  c.save()
  c.scale(706 / c.measureText(model).width, 1)
  text(model, c.measureText(model).width / 2 * 1.1, 1001, 94, letters, 1000, !estate)
  c.restore()
  if (estate) {
    text('240', 1126, 1002, 94, ice, 197)
    text(tune.kit.toUpperCase(), 1362, 1002, 74, accent, 216, true)
  } else text(tune.kit.toUpperCase(), 1246, 1002, 94, accent, 416, true)
  // Transparent gutter prevents neighbouring letters leaking into distant mip levels.
  c.clearRect(798,910,198,114)
  paintBrand(c,car,811,921,168,92)
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.anisotropy = 4
  return repaintable(tex, () => makeLivery(car, tune, number, cut))
}
