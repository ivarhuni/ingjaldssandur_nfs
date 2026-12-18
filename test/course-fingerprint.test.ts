import assert from 'node:assert/strict'
import test from 'node:test'
import { courseCard, type CourseCard } from '../src/course-cards'
import { courseFingerprint } from '../src/course-fingerprint'
import type { PieceSpec } from '../src/set-piece'
import { racingTracks } from '../src/tracks'
import type { Track } from '../src/types'

test('the course fingerprint is stable and follows lengths, order and set-pieces',()=>{
  const today=courseFingerprint()
  assert.match(today,/^[0-9a-f]{8}$/)
  assert.equal(courseFingerprint(racingTracks.slice()),today)
  const stretched=(metres:number)=>racingTracks.map((t,i)=>i===3 ? {...t,length:t.length+metres} : t)
  assert.equal(courseFingerprint(stretched(.0004)),today)
  assert.notEqual(courseFingerprint(stretched(.001)),today)
  assert.notEqual(courseFingerprint([...racingTracks].reverse()),today)
  assert.notEqual(courseFingerprint(racingTracks.slice(1)),today)
  const edited=(change:(piece:PieceSpec)=>Partial<PieceSpec>)=>(track:Track)=>{
    const card=courseCard(track)!
    return {...card,pieces:card.pieces.map((p,i)=>i ? p : {...p,...change(p)})}
  }
  assert.equal(courseFingerprint(racingTracks,edited(()=>({}))),today)
  assert.notEqual(courseFingerprint(racingTracks,edited(p=>({id:p.id+'-b'}))),today)
  assert.notEqual(courseFingerprint(racingTracks,edited(p=>({start:p.start+1}))),today)
  assert.notEqual(courseFingerprint(racingTracks,edited(()=>({params:{height:2}}))),today)
  assert.notEqual(courseFingerprint(racingTracks,edited(()=>({combo:true}))),today)
  assert.notEqual(courseFingerprint(racingTracks,()=>undefined),today)
})

test('the fingerprint follows the whole card layout but not its prose or lap-two dress',()=>{
  const today=courseFingerprint()
  const card=(change:(card:CourseCard)=>Partial<CourseCard>)=>(track:Track)=>{
    const known=courseCard(track)!
    return track.id==='hraun' ? {...known,...change(known)} : known
  }
  for(const change of [
    (c:CourseCard)=>({rows:'first' in c.rows ? {...c.rows,first:c.rows.first+1} :
      {stations:c.rows.stations.map((s,i)=>i ? s : {...s,distance:s.distance+1})}}),
    (c:CourseCard)=>({rows:'lines' in c.rows ? {...c.rows,lines:[...c.rows.lines].reverse()} :
      {stations:[...c.rows.stations].reverse()}}),
    (c:CourseCard)=>({width:c.width+1}),
    (c:CourseCard)=>({plan:c.plan.map(([e,s],i)=>i ? [e,s] as const : [e+.5,s] as const)}),
    (c:CourseCard)=>({anchors:{...c.anchors,extra:10}}),
    (c:CourseCard)=>({silk:c.silk+'-b'}),
    (c:CourseCard)=>({rows:{stations:[{distance:400,line:'cogs' as const}]},forks:c.forks}),
    ()=>({forks:[{start:900,end:1000,fastSide:1 as const}]}),
    (c:CourseCard)=>({links:{...c.links,'bell.ramp':'hraun.jump-1'}}),
  ]) assert.notEqual(courseFingerprint(racingTracks,card(change)),today)
  for(const change of [
    ()=>({description:'Another language'}),
    ()=>({notes:['Another note']}),
    (c:CourseCard)=>({pieces:c.pieces.map(p=>({...p,lap2:{lights:2},costume:'paper'}))}),
    (c:CourseCard)=>({anchors:Object.fromEntries(Object.entries(c.anchors).reverse())}),
  ]) assert.equal(courseFingerprint(racingTracks,card(change)),today)
})
