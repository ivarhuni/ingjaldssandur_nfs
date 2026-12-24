import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { rowMove } from '../src/missions/row'

test('page two: right walks card by card and stops at the last, left at the first',()=>{
  const row=['mission-a','mission-b','mission-c','mission-d','mission-e']
  let at=row[0]
  for(let i=0;i<4;i++)at=rowMove(row,at,'right')
  assert.equal(at,row[4]);assert.equal(rowMove(row,at,'right'),row[4])
  for(let i=0;i<9;i++)at=rowMove(row,at,'left')
  assert.equal(at,row[0])
  assert.equal(rowMove(row,row[2],'up'),'back');assert.equal(rowMove(row,'back','down'),row[0])
})
test('no adventure climbs a scale of chimes, and no word is thrown over the hero',()=>{
  const src=new URL('../src/',import.meta.url), found:string[]=[]
  // The others join this list as their lanes come in.
  const files=[...['kassabill','motokross','fjallaskutl','thvottur-brekka','thvottur-fjos','thvottur-hlada','dilkar'].flatMap(m=>readdirSync(new URL('missions/'+m+'/',src)).map(f=>'missions/'+m+'/'+f)),...readdirSync(src).filter(f=>/^mission-.*\.ts$/.test(f))].filter(f=>f.endsWith('.ts'))
  for(const f of files)for(const [i,line] of readFileSync(new URL(f,src),'utf8').split('\n').entries()) {
    for(const m of line.matchAll(/chime\??\.?\(([^;]*)/g))if(/\*|\+this\.|Math\.random/.test(m[1]))found.push(f+':'+(i+1))
    if(/\bshout\(|hud\.pop\(/.test(line))found.push(f+':'+(i+1))
  }
  assert.deepEqual(found,[])
})
