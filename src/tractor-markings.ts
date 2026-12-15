import { vehicleCanvas, vehicleDensity } from './vehicle-detail'
import { CanvasTexture, RepeatWrapping } from 'three'
import { paintWord } from './wordmark'

// One shared, mipmapped strip. Red holds the sidewall stamp, green its angular
// average, and blue a pair of opposing cuts repeated across each tread lug.
let lettering: CanvasTexture | undefined

export function tractorMarkings() {
  if (typeof document === 'undefined') return null
  if (lettering && lettering.image.width === 1024 * vehicleDensity()) return lettering
  const { canvas, ctx, density } = vehicleCanvas(1024, 64)
  if (!ctx) return null
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, 1024, 64)
  ctx.font = 'italic 900 34px Arial, sans-serif'
  ctx.textAlign = 'center'
  for (const c of [256, 768]) {
    ctx.save()
    ctx.translate(c, 32)
    if (c !== 256) ctx.rotate(Math.PI)
    ctx.fillStyle = '#ff0000'
    if (c===256) paintWord(ctx,'INGJALDSSANDUR',-104,-12,208,24,'#ff0000')
    else ctx.fillText('1 3 5',0,12)
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const x = s * ((c === 256 ? 122 : 75) + i * 15)
        ctx.fillStyle = ['#a00000', '#620000', '#390000'][i]
        ctx.beginPath()
        ctx.moveTo(x-9, 9)
        ctx.lineTo(x+1, -10)
        ctx.lineTo(x+11, -10)
        ctx.lineTo(x+1, 9)
        ctx.fill()
      }
    }
    ctx.restore()
  }
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
  for (let y = 0; y < canvas.height; y++) {
    const start = y * canvas.width * 4
    let sum = 0
    // Faint mould ribs wrap around the shoulders above and below the type.
    for (let x = 0; x < canvas.width; x++) {
      const pixel = start + 4*x
      const rim = Math.abs(y/density-32)
      const slot = (Math.floor(x/density) + Math.floor(y/density/2)) % 8
      if (rim > 21 && rim < 29 && slot < 3) pixels.data[pixel] = slot === 0 ? 19 : 8
      sum += pixels.data[pixel]
    }
    for (let x = 0; x < canvas.width; x++) {
      const pixel = start + 4*x
      pixels.data[pixel+1] = sum / canvas.width
      if (x >= 256*density) continue
      const t = y / canvas.height, u = x / (256*density) + .14 * (t - .5)
      const groove = Math.min(t < .62 ? Math.abs(u-.31) : 1, t > .38 ? Math.abs(u-.69) : 1)
      pixels.data[pixel+2] = (groove < .013 ? 35 : groove < .023 ? 204 : 159) + ((x*171+y*97+x*y)%23)
    }
  }
  ctx.putImageData(pixels, 0, 0)
  lettering = new CanvasTexture(canvas)
  lettering.wrapS = RepeatWrapping
  lettering.addEventListener('dispose', event => {
    if (lettering === event.target) lettering = undefined
  })
  return lettering
}
