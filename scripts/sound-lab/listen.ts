// npx tsx scripts/sound-lab/listen.ts <folder of paired WAVs> <output.html>
// No server, speaker access, runtime fonts or network needed by the result.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { randomInt } from 'node:crypto'
import { loudness } from './metrics'
import { readWav } from './wav'

const input = resolve(process.argv[2]), out = resolve(process.argv[3])
const names = ['listen-idle','listen-launch','listen-boxer','listen-massey','listen-tunnel','listen-bazooka','pass-30','listen-ghost']
// A ninth pair can come from a controlled drive recorded in both builds.
// If either half is present, require the other so the page cannot mislabel it.
if (['today', 'next'].some(take => existsSync(join(input, 'listen-pace-' + take + '.wav')))) names.push('listen-pace')
const page = readFileSync(join(import.meta.dirname,'listen.html'),'utf8')

// Match the pair in loudness, with the same headroom for both. Keep the
// original recordings untouched. PCM16 is also readable by Safari offline.
function pair(name: string) {
  const takes = ['today','next'].map(take => {
    const file = join(input,name+'-'+take+'.wav')
    const samples = readWav(file), meter = loudness(samples)
    if (!Number.isFinite(meter.integrated) || meter.truePeak < -70) throw new Error('No signal in ' + file)
    return {samples, meter}
  })
  const target = Math.min(-21, ...takes.map(({meter:m})=>m.integrated - m.truePeak - 2))
  const cuts = takes.map(({samples:{left,right,rate},meter}) => {
    const gain = 10 ** ((target - meter.integrated) / 20), bytes = left.length * 4
    const wav = Buffer.alloc(44 + bytes)
    wav.write('RIFF'); wav.writeUInt32LE(36 + bytes,4); wav.write('WAVEfmt ',8); wav.writeUInt32LE(16,16)
    wav.writeUInt16LE(1,20); wav.writeUInt16LE(2,22); wav.writeUInt32LE(rate,24); wav.writeUInt32LE(rate * 4,28)
    wav.writeUInt16LE(4,32); wav.writeUInt16LE(16,34); wav.write('data',36); wav.writeUInt32LE(bytes,40)
    const sample = (x:number) => Math.max(-32768, Math.min(32767, Math.round(x * gain * 32767)))
    for (let i=0; i<left.length; i++) {
      wav.writeInt16LE(sample(left[i]),44 + 4*i)
      wav.writeInt16LE(sample(right[i]),46 + 4*i)
    }
    return 'data:audio/wav;base64,' + wav.toString('base64')
  })
  const next = randomInt(2)
  return {next, cuts:next ? cuts : cuts.reverse()}
}

const root = resolve(import.meta.dirname,'../..')
const embedded = page.replace(/font-file\(([a-z0-9-]+)\)/g, (_, file) =>
  'url(data:font/woff2;base64,' + readFileSync(join(root, 'site/fonts', file + '.woff2')).toString('base64') + ')')
const licence = readFileSync(join(root,'site/fonts/OFL-barlow.txt'),'utf8')
writeFileSync(out, embedded.replace('<style>', () => '<style>\n/* ' + licence + ' */').replace('/*recordings*/[]', () => JSON.stringify(names.map(pair))))
console.log(names.length + ' blind listening pairs saved to ' + out)
