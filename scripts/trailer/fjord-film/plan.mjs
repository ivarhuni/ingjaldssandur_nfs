import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
const dir=import.meta.dirname
const chapters=JSON.parse(readFileSync(join(dir,'../fjord-titles/chapters.json')))
const shots=[]
let t=0
function chapter(n,...list){
 const [from,to,course,title,car,sky]=chapters[n]
 if(from!==t)throw Error('Gap at '+t)
 let tick=2
 for(const [duration,camera,begin,scenic=false] of list){
  const startTick=begin??tick,count=duration*60
  const track=camera==='fjord'?'saebol':course
  const shot={i:shots.length,chapter:n,track,car,camera,sky,startTick,count,firstFrame:t*60,step:2,scenic}
  shots.push(shot)
  tick=startTick+count*2
  t+=duration
 }
 if(t!==to)throw Error('End '+t+' should be '+to)
}
chapter(0,[4,'valley',2,true],[4,'roof',null,true],[5,'grid',2],[5,'chase'],[3,'rail'],[3,'vanish'])
chapter(1,[5,'hayfields',2,true],[4,'estate',792],[3,'chase'],[4,'rise'])
chapter(2,[5,'hall',2,true],[4,'taxi',1200],[3,'chase'],[4,'lamps'])
chapter(3,[5,'banks',2,true],[4,'fjall',990],[3,'chase'],[4,'gorge'])
chapter(4,[5,'bends',2,true],[4,'side',900],[5,'wide'])
chapter(5,[5,'peak',2,true],[3,'nose',1420],[3,'chase'],[3,'over'])
chapter(6,[5,'cellar',2,true],[3,'pipes',1640],[4,'rod'],[4,'chase'])
chapter(7,[5,'farms',2,true],[4,'chase',5400],[5,'sweep'])
chapter(8,[5,'bay',2,true],[4,'heritage',998],[5,'wheel'])
chapter(9,[5,'church',2,true],[4,'cape',5140,true],[5,'chase'],[4,'shore'])
chapter(10,[5,'strip',2,true],[4,'super',636],[5,'wide'])
chapter(11,[4,'redline',164],[3,'blast'],[3,'speed'],[3,'chase'],[3,'lift'])
chapter(12,[5,'snow',860],[4,'chase',3650],[4,'hairpin',12640],[3,'wide',13120],[4,'chase',19040],[4,'river'],[8,'fjord',2,true])
writeFileSync(join(dir,'edl.json'),JSON.stringify({fps:60,hz:120,frames:t*60,seconds:t,shots},null,2)+'\n')
for(const s of shots)console.log(s.i,s.firstFrame/60,(s.firstFrame+s.count)/60,s.track,s.car,s.sky,s.camera,s.startTick)
