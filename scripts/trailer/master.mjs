// Assemble a playable film with native seek chapters and a smaller 720p edition.
// The picture is encoded only once. Both editions keep the stereo mix.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync, writeFileSync, mkdirSync, mkdtempSync, statSync, rmSync, renameSync} from 'node:fs'
import {join, resolve} from 'node:path'

const chapters=JSON.parse(readFileSync(new URL('./fjord-titles/chapters.json',import.meta.url)))
const vehicle={
  cx30:'Mazda CX-30',volvo:'Volvo 240 Estate',lancer:'Mitsubishi Lancer',
  legacy01:'Subaru Legacy Wagon',legacy03:'Subaru Legacy',corolla:'Toyota Corolla',cx3:'Mazda CX-3',
  massey:'135 Heritage','massey-rally':'135 Fjall','massey-rod':'135 Lowboy',
  'massey-super':'135 Superstock','massey-max':'135 Redline'
}
const input=resolve(process.argv[2]??'.studio')
const output=resolve(process.argv[3]??'release')
const picture=join(input,'fjord-film/final/film.mp4')
const audio=join(input,'fjord-sound/fjord.wav')
const out=join(output,'need-for-sandur-trailer')
const film=out+'.mp4',small=out+'-small.mp4'
const mode=process.argv[4]??'both'
assert(['both','master','small'].includes(mode))
const timings=chapters.map(([start,end,key,name,car],i)=>{
  assert(start===(chapters[i-1]?.[1]??0) && end>start && vehicle[car])
  return [start,end,name+' · '+vehicle[car]]
})
const duration=timings.at(-1)[1]
assert.equal(duration,224)
assert.equal(new Set(chapters.map(c=>c[2])).size,12)
assert.equal(new Set(chapters.map(c=>c[4])).size,12)
const credit='Ingjaldssandur, Vestfirðir. Terrain and roads adapted from ÍslandsDEM and IS 50V, Náttúrufræðistofnun and Vegagerðin (https://creativecommons.org/licenses/by/4.0/). HMS Staðfangaskrá. Buildings © OpenStreetMap contributors (https://www.openstreetmap.org/copyright).'
const meta=[';FFMETADATA1','title=Need For Sandur · Ingjaldssandur','comment='+credit]
for(const [start,end,title] of timings)meta.push('[CHAPTER]','TIMEBASE=1/1000','START='+start*1000,'END='+end*1000,'title='+title)
mkdirSync(output,{recursive:true})
const work=mkdtempSync(join(output,'.trailer-'))
const ff=(...args)=>execFileSync('ffmpeg',['-nostdin','-hide_banner','-loglevel','error','-xerror','-y',...args],{stdio:['ignore','inherit','inherit']})
const probe=f=>JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-show_chapters','-of','json',f]))
function verify(file,fps) {
  const payload=probe(file)
  const v=payload.streams.find(s=>s.codec_type==='video')
  const a=payload.streams.find(s=>s.codec_type==='audio')
  assert.equal(v.codec_name,'h264')
  assert.equal(v.pix_fmt,'yuv420p')
  assert.equal(v.width,fps===60?1920:1280)
  assert.equal(v.height,fps===60?1080:720)
  assert.equal(+v.nb_frames,duration*fps)
  assert.equal(v.avg_frame_rate,fps+'/1')
  assert.equal(a.codec_name,'aac')
  assert.equal(a.channels,2)
  assert.equal(+a.sample_rate,48000)
  for(const s of [a,v]) {
    assert.equal(+s.start_time,0)
    assert.equal(+s.duration,duration)
  }
  assert.deepEqual(payload.chapters.map(ch=>[+ch.start_time,+ch.end_time,ch.tags.title]),timings)
  assert.equal(payload.format.tags.comment,credit)
  const bytes=statSync(file).size
  if(fps===30)assert(bytes<100000000,'Small film exceeded 100 MB')
  console.log(v.width+'x'+v.height,fps+' fps',a.channels+' channels',payload.chapters.length+' chapters',bytes+' bytes')
}
try{
  const info=join(work,'chapters.ffmeta')
  writeFileSync(info,meta.join('\n')+'\n')
  const tags=['-movflags','+faststart','-metadata:s:a:0','language=und']
  if(mode!=='small'){
    const v=probe(picture).streams[0], a=probe(audio).streams[0]
    assert.equal(v.avg_frame_rate,'60/1')
    assert.equal(+v.nb_frames,duration*60)
    assert.equal(+a.sample_rate,48000)
    assert.equal(a.channels,2)
    assert.equal(+a.duration_ts,duration*48000)
    const temp=join(work,'full.mp4')
    ff('-i',picture,'-i',audio,'-f','ffmetadata','-i',info,
      '-map','0:v:0','-map','1:a:0','-map_metadata','2','-map_chapters','2',
      '-c:v','copy','-c:a','aac','-b:a','256k',...tags,temp)
    verify(temp,60)
    renameSync(temp,film)
    console.log(film)
  }
  if(mode!=='master'){
    verify(film,60)
    const temp=join(work,'preview.mp4')
    const common=['-threads','4','-i',film,'-map','0:v:0','-vf','fps=30,scale=1280:720:flags=lanczos',
      '-c:v','libx264','-preset','fast','-threads','8','-pix_fmt','yuv420p',
      '-b:v','3010k','-maxrate','5200k','-bufsize','7800k','-g','60','-force_key_frames',timings.map(t=>t[0]).join(','),
      '-passlogfile',join(work,'x264')]
    ff(...common,'-pass','1','-an','-f','null','-')
    ff(...common,'-pass','2','-map','0:a:0','-map_chapters','0','-map_metadata','0','-c:a','copy',...tags,temp)
    verify(temp,30)
    renameSync(temp,small)
    console.log(small)
  }
}finally{rmSync(work,{recursive:true,force:true})}
