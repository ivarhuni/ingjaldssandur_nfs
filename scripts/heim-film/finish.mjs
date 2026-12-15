// Mux the original capture and the small phone copy from one mastered mix.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, renameSync, statSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

process.chdir(resolve(import.meta.dirname,'../..'))
const dir='.studio/heim/film'
const chapterPath=dir+'/build/chapters.txt'
const title='Need For Speed: Ingjaldssandur — Hringurinn okkar'
const credit=[
  'Ingjaldssandur, Vestfirðir. Private film edit.',
  'Riders on the Storm (Fredwreck Remix), Snoop Dogg feat. The Doors. One uninterrupted excerpt from the supplied recording.',
  'Terrain and roads adapted from ÍslandsDEM and IS 50V, Náttúrufræðistofnun and Vegagerðin. Terrain under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). HMS Staðfangaskrá. Buildings © OpenStreetMap contributors (https://www.openstreetmap.org/copyright).'
].join(' ')
const chapters=JSON.parse(readFileSync(new URL('./chapters.json',import.meta.url)))
const cuts=JSON.parse(readFileSync(new URL('./cuts.json',import.meta.url)))
const probe=file=>JSON.parse(execFileSync('ffprobe',['-v','error','-show_format','-show_chapters','-show_streams','-of','json',file]))
const ff=(...args)=>execFileSync('ffmpeg',['-nostdin','-v','error','-xerror','-y',...args],{stdio:'inherit'})
const seconds=5510/60
const mix=dir+'/mix.wav'
const [wav]=probe(mix).streams
assert.deepEqual([+wav.sample_rate,wav.channels,+wav.duration_ts],[48000,2,5510*800])
assert.equal(cuts.at(-1)[0],seconds)
assert.equal(chapters[0][0],0)
assert(chapters.every(([at],i)=>at<(chapters[i+1]?.[0]??seconds) && cuts.some(c=>c[0]===at)))
mkdirSync(dir+'/build',{recursive:true})
writeFileSync(chapterPath,[';FFMETADATA1','title='+title,'comment='+credit,...chapters.flatMap(([s,label],i)=>
  ['[CHAPTER]','TIMEBASE=1/1000','START='+Math.round(s*1000),'END='+Math.round((chapters[i+1]?.[0]??seconds)*1000),'title='+label])].join('\n')+'\n')
for(const phone of [false,true]){
  if(phone && process.argv.includes('--master-only'))continue
  const dest=dir+(phone?'/heim-git.mp4':'/heim.mp4')
  const temporary=dest+'.tmp.mp4'
  ff('-i',dir+(phone?'/phone.mp4':'/picture.mp4'),'-i',mix,'-f','ffmetadata','-i',chapterPath,
    '-map','0:v','-map','1:a','-map_metadata','2','-map_chapters','2','-metadata:s:a:0','language=eng',
    '-c:v','copy','-c:a','aac','-b:a',phone?'192k':'256k','-movie_timescale','48000','-movflags','+faststart',temporary)
  const {streams,format,chapters:markers}=probe(temporary)
  const [v,a]=streams
  assert.deepEqual([v.codec_name,v.pix_fmt,v.width,v.height,+v.nb_frames,v.avg_frame_rate],['h264','yuv420p',1920,1080,5510,'60/1'])
  assert.deepEqual([a.codec_name,a.channels,+a.sample_rate],['aac',2,48000])
  assert.equal(+a.duration_ts,5510*800)
  assert(Math.abs(+v.duration-seconds)<.00001)
  assert.deepEqual(markers.map(c=>[+c.start_time,c.tags.title]),chapters.map(([s,label])=>[Math.round(s*1000)/1000,label]))
  assert.equal(format.tags.title,title)
  assert.equal(format.tags.comment,credit)
  if(phone)assert(statSync(temporary).size<100000000)
  ff('-i',temporary,'-map','0:v','-map','0:a','-f','null','-')
  const data=readFileSync(temporary)
  assert(data.indexOf('moov')>0 && data.indexOf('moov')<data.indexOf('mdat'))
  renameSync(temporary,dest)
  console.log(dest,data.length,createHash('sha256').update(data).digest('hex'))
}
