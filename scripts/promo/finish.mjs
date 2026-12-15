// Combine the private music edit with the engine, weather and road stems.
// Both masters share the same audio timing, chapters and credits.
import { mkdirSync,writeFileSync,statSync,readFileSync,renameSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

process.chdir(resolve(import.meta.dirname,'../..'))
const film='.studio/promo',build=film+'/build'
for (const dir of [build,'media','release'])mkdirSync(dir,{recursive:true})
const title='Need For Speed: Ingjaldssandur — Sandur'
const credit=[
  'Ingjaldssandur, Vestfirðir. Private film edit.',
  'Riders on the Storm (Fredwreck Remix), Snoop Dogg feat. The Doors. Edited from the supplied recording.',
  'Terrain and roads adapted from ÍslandsDEM and IS 50V, Náttúrufræðistofnun and Vegagerðin. Terrain under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). HMS Staðfangaskrá. Buildings © OpenStreetMap contributors (https://www.openstreetmap.org/copyright).'
].join(' ')
const chapters=JSON.parse(readFileSync(new URL('./chapters.json',import.meta.url)))
const cuts=JSON.parse(readFileSync(new URL('./cuts.json',import.meta.url)))
const duration=cuts.at(-1)[0]
assert.equal(chapters.length,12)
assert(chapters.every(([at])=>cuts.some(([start])=>start===at)))
assert.equal(cuts.filter(([,id])=>id.startsWith('plate-')).length,11)
assert.equal(duration*60,6048)
assert.equal(chapters[0][0],0)
assert(chapters.every(([at],i)=>at<(chapters[i+1]?.[0]??duration)))
const meta=build+'/chapters.txt'
writeFileSync(meta,[';FFMETADATA1','title='+title,'comment='+credit,...chapters.flatMap(([s,label],i)=>
  ['[CHAPTER]','TIMEBASE=1/1000','START='+s*1000,'END='+(chapters[i+1]?.[0]??duration)*1000,'title='+label])].join('\n')+'\n')
const ff=(...args)=>execFileSync('ffmpeg',['-hide_banner','-v','error','-xerror','-y','-nostdin',...args],{stdio:'inherit'})
const mix=film+'/mix.wav'
const filters=[
  '[0:a]aresample=48000,volume=.92[music]',
  '[1:a]volume=.92[fx]',
  '[music][fx]amix=inputs=2:duration=longest:normalize=0,alimiter=limit=0.8:attack=5:release=82:level=false:latency=true,apad,atrim=end_sample='+duration*48000+'[final]'
]
ff('-i',film+'/music/music.wav','-i',film+'/foley/effects.wav',
  '-filter_complex',filters.join(';'),'-map','[final]','-ar','48000','-c:a','pcm_s24le',mix)
if(process.argv.includes('--audio-only'))process.exit(0)
for (const compact of [false,true]){
  const dest=(compact?'media':'release')+'/sandur.mp4'
  const temp=film+'/rendered.mp4'
  ff('-i',film+'/'+(compact?'git-':'')+'picture.mp4','-i',mix,'-f','ffmetadata','-i',meta,
    '-map','0:v','-map','1:a','-map_metadata','2','-map_chapters','2','-metadata:s:a:0','language=eng',
    '-c:v','copy','-c:a','aac','-b:a',compact?'192k':'256k','-movflags','+faststart',temp)
  const {streams,format,chapters:markers}=JSON.parse(execFileSync('ffprobe',['-loglevel','error','-show_format','-show_streams','-show_chapters','-of','json',temp]))
  const [v,a]=streams
  assert.deepEqual([v.codec_name,v.width,v.height,+v.nb_frames,v.avg_frame_rate,+v.duration],['h264',1920,1080,duration*60,'60/1',duration])
  assert.deepEqual([a.codec_name,a.channels,+a.sample_rate,+a.duration],['aac',2,48000,duration])
  assert.deepEqual(markers.map(c=>[+c.start_time,c.tags.title]),chapters)
  assert.equal(format.tags.title,title)
  assert.equal(format.tags.comment,credit)
  const size=statSync(temp).size
  if(compact)assert(size<70000000)
  ff('-i',temp,'-map','0:v','-map','0:a','-f','null','-')
  const hash=createHash('sha256').update(readFileSync(temp)).digest('hex')
  renameSync(temp,dest)
  console.log(dest,size,hash)
}
