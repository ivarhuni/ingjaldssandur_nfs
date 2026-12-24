import '@fontsource/barlow/latin-600.css'
import '@fontsource/barlow/latin-800.css'
import '@fontsource/barlow-condensed/latin-800-italic.css'
import { Stage } from '../../src/stage'
import { loadStores } from '../../src/stores'
import { readProfile } from '../../src/profile'
import { graphics, loadTitles } from './titles'
import { setup, type Mic } from './director'
import cuts from './cuts.json'

const profile=readProfile(null)
profile.quality='high'
profile.motion=true
await loadStores('/public/')
const stage = new Stage(document.querySelector('#scene')!,profile)
const renderer=stage['canvas']
const gl=renderer.getContext(), film=document.querySelector<HTMLCanvasElement>('#film')!
const g=film.getContext('2d',{alpha:false})!
g.imageSmoothingQuality='high'
const fps=60
async function render(index:number,preview:boolean) {
  const [start,id,caption]=cuts[index] as [number,string,string]
  const count=Math.round(Number(cuts[index+1][0])*fps)-Math.round(start*fps)
  const seconds=count/fps
  stage.stop()
  const mic: Mic[] = []
  const draw=setup(stage,id,mic)
  const buffers:Uint8Array<ArrayBuffer>[]=[], marks:number[]=[]
  const time=(i:number)=>Math.round(i*1e6/fps)
  let fail:unknown
  const encoder=preview?null:new VideoEncoder({
    output(chunk) {
      const bytes=new Uint8Array(chunk.byteLength)
      chunk.copyTo(bytes);buffers.push(bytes);marks.push(chunk.timestamp)
    },
    error(error){fail=error}
  })
  encoder?.configure({codec:'avc1.64002a',width:1920,height:1080,framerate:fps,bitrate:34000000,
    hardwareAcceleration:'prefer-hardware',bitrateMode:'variable',latencyMode:'realtime',avc:{format:'annexb'}})
  const poster=Math.round(.5*count), checks:number[]=[Math.round(.1*count),poster,Math.round(.9*count)]
  let jpeg=''; const samples:string[]=[]
  try {
    for(let i=0;i<count;i++){
      const visible=!preview||checks.includes(i)
      draw(i/(count-1),1/fps,visible)
      if(!visible)continue
      g.drawImage(renderer.domElement,0,0,1920,1080)
      g.save()
      graphics(g,id,caption,start,i/fps,seconds,mic.at(-1))
      g.restore()
      if(i===poster)jpeg=film.toDataURL('image/jpeg',.92).split(',')[1]
      if(!encoder){samples.push(film.toDataURL('image/jpeg',.87).split(',')[1]);continue}
      const frame=new VideoFrame(film,{timestamp:time(i),duration:time(i+1)-time(i)})
      encoder.encode(frame,{keyFrame:i%120===0})
      frame.close()
      if(encoder.encodeQueueSize>3) await new Promise(resolve=>encoder.addEventListener('dequeue',resolve,{once:true}))
      if(fail)throw fail
    }
    if(encoder)await encoder.flush()
  } finally { encoder?.close() }
  if(gl.getError()!==0||gl.isContextLost())throw Error('WebGL '+id)
  if(!preview && (marks.length!==count||marks.some((t,i)=>t!==time(i))))throw Error('Missing frame in '+id)
  const data=preview?'':await new Promise<string>((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(String(reader.result).split(',')[1])
    reader.onerror=reject
    reader.readAsDataURL(new Blob(buffers))
  })
  return {data,jpeg,samples,count:marks.length,name:id,mic}
}
await Promise.all([loadTitles(),document.fonts.load('italic 800 72px "Barlow Condensed"'),document.fonts.load('600 32px Barlow'),document.fonts.load('800 30px Barlow')])
Object.assign(window,{renderShot:render,ready:{gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')!.UNMASKED_RENDERER_WEBGL),buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight]}})
