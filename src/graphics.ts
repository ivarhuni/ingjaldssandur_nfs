import type { Profile } from './profile'

export const tiers = ['low', 'medium', 'high'] as const
export type Tier = typeof tiers[number]
export type Graphics = {
  msaa: 0 | 2 | 4 | 8
  model: Tier
  shader: Tier
  particles: Tier
  filter: 1 | 2 | 4 | 8 | 16
}
type Settings = Pick<Profile, 'quality' | 'graphics'>
const defaults: Record<Tier, Graphics> = {
  low:    { msaa: 4, model: 'low',    shader: 'low',    particles: 'low',    filter: 4 },
  medium: { msaa: 4, model: 'medium', shader: 'medium', particles: 'medium', filter: 8 },
  high:   { msaa: 4, model: 'high',   shader: 'high',   particles: 'high',   filter: 16 },
}
// The panel no longer offers Performance, but saved profiles keep it. It drew
// straight to the screen with trilinear filtering, so retain that cost.
const lightest: Graphics = { msaa: 0, model: 'low', shader: 'low', particles: 'low', filter: 1 }
const samples = [0, 2, 4, 8] as const
const filters = [1, 2, 4, 8, 16] as const
// Saved values come from JSON. Keep only exact members, as the canonical
// constant, so -0 or a numeric string never reaches the renderer.
const member = <V>(values: readonly V[], value: unknown) => values.find(v => v === value)

export function preset(p: Settings): Tier {
  return member(tiers, p.quality) ?? 'low'
}

function baseline(p: Settings): Graphics {
  return p.quality === 'performance' ? lightest : defaults[preset(p)]
}

export function graphics(p: Settings): Graphics {
  return { ...baseline(p), ...p.graphics }
}

export function setPreset(p: Settings, value: Tier) {
  p.quality = value
  delete p.graphics
}

export function isCustom(p: Settings) {
  return !!p.graphics && Object.keys(p.graphics).length > 0
}

export function setGraphics(p: Settings, value: Partial<Graphics>) {
  const all = { ...p.graphics, ...value }
  const base = baseline(p)
  const saved: Partial<Graphics> = {}
  for (const key of ['model', 'shader', 'particles'] as const) {
    const tier = member(tiers, all[key])
    if (tier && tier !== base[key]) saved[key] = tier
  }
  const msaa = member(samples, all.msaa), filter = member(filters, all.filter)
  if (msaa !== undefined && msaa !== base.msaa) saved.msaa = msaa
  if (filter !== undefined && filter !== base.filter) saved.filter = filter
  if (Object.keys(saved).length) p.graphics = saved
  else delete p.graphics
}

// Asset builders run synchronously on the active Stage. Store a snapshot, so
// changing the settings of a paused session cannot invalidate its live pools.
let current: Readonly<Graphics> = defaults.low
export function activeGraphics() { return current }
export function activateGraphics(p: Settings) {
  current = graphics(p)
}

/** Remembers the snapshot in force. Call the result to put it back. */
export function holdGraphics() {
  const held = current
  return () => { current = held }
}

// Benchmarks compare GPU cost at one pixel count on any window and preset.
// Only bench mode sets this; anything but a positive count clears it.
let forcedPixels: number | undefined
export function forceDrawingPixels(pixels?: number) {
  forcedPixels = pixels !== undefined && Number.isFinite(pixels) && pixels > 0 ? pixels : undefined
}

// Use the old adaptive budget for Low. Give less dense panels a supersampled
// image too. Respect the pixel budget, both texture dimensions and tall windows.
export function drawingScale(p: Settings, width: number, height: number, dpr: number, limit: number) {
  const [floor, ceiling, pixels] = p.quality === 'performance' ? [0,1,1.25e6]
    : preset(p) === 'high' ? [1.65,3,9e6]
    : preset(p) === 'medium' ? [1.2,2.1,5e6] : [0,1.5,2.75e6]
  const w = Math.max(1, width), h = Math.max(1, height)
  if (forcedPixels) return Math.min(Math.sqrt(forcedPixels / (w * h)), limit / Math.max(w, h))
  return Math.min(Math.max(dpr,floor),ceiling,Math.sqrt(pixels/(w*h)),limit/Math.max(w,h))
}

// Work in fractions of drawingScale so a 4K screen may still step down and
// a high-DPI laptop won't be forced down to a fixed fraction of a CSS pixel.
// Medium can give up its 1.2× supersampling. High and Performance stay fixed.
export function loadScale(p:Settings, scale:number, fps:number, refresh:number) {
  const target = Math.min(60,refresh)
  if(p.quality==='performance' || preset(p)==='high' || fps>=target*.90) return scale
  const floor = preset(p)==='medium' ? 1/1.2 : .68
  return scale<=floor ? scale : Math.max(floor,scale*Math.min(.9,Math.max(.76,Math.sqrt(fps/target))))
}
