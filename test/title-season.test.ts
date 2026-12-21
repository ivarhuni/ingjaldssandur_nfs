import assert from 'node:assert/strict'
import test from 'node:test'
import { readProfile } from '../src/profile'
import { seasonInIceland, titleSeasonNow, titleSeasons } from '../src/title-season'

// Spring April-May, summer June-August, autumn September-October, winter November-March.
const expected=['winter','winter','winter','spring','spring','summer','summer','summer','autumn','autumn','winter','winter']

test('Auto follows the month in Iceland, every month',()=>{
  const p=readProfile(null)
  assert.equal(p.titleSeason,'auto')
  for(let month=0;month<12;month++) {
    for(const day of [1,15,28]) {
      const date=new Date(Date.UTC(2026,month,day,12))
      assert.equal(titleSeasonNow(p,date),expected[month],month+1+'/'+day)
      assert.equal(seasonInIceland(date),expected[month])
    }
  }
})

test('the season turns at midnight in Iceland, which keeps UTC all year',()=>{
  const p=readProfile(null)
  const at=(iso:string)=>titleSeasonNow(p,new Date(iso))
  assert.equal(at('2026-03-31T23:59:59Z'),'winter')
  assert.equal(at('2026-04-01T00:00:00Z'),'spring')
  assert.equal(at('2026-05-31T23:59:59Z'),'spring')
  assert.equal(at('2026-06-01T00:00:00Z'),'summer')
  assert.equal(at('2026-08-31T23:59:59Z'),'summer')
  assert.equal(at('2026-09-01T00:00:00Z'),'autumn')
  assert.equal(at('2026-10-31T23:59:59Z'),'autumn')
  assert.equal(at('2026-11-01T00:00:00Z'),'winter')
  // An hour west of Iceland it is still the last of March there.
  assert.equal(at('2026-03-31T23:30:00-01:00'),'spring')
  assert.equal(at('2026-12-18T02:00:00Z'),'winter')
})

test('a chosen season overrides the date',()=>{
  const p=readProfile(null)
  for(const season of ['spring','summer','autumn','winter'] as const)
    for(let month=0;month<12;month++)
      assert.equal(titleSeasonNow({...p,titleSeason:season},new Date(Date.UTC(2026,month,10))),season)
})

test('the profile keeps the title season and the split screen, and reads junk as the defaults',()=>{
  for(const titleSeason of titleSeasons)
    assert.equal(readProfile(JSON.stringify({titleSeason})).titleSeason,titleSeason)
  for(const split of ['side','stack','dynamic'])
    assert.equal(readProfile(JSON.stringify({split})).split,split)
  const junk=readProfile(JSON.stringify({titleSeason:'monsoon',split:'diagonal'}))
  assert.equal(junk.titleSeason,'auto')
  assert.equal(junk.split,'side')
  // A save from before these rows reads as Auto and side by side.
  const old=readProfile(JSON.stringify({camera:2}))
  assert.equal(old.titleSeason,'auto')
  assert.equal(old.split,'side')
  // A junk value that reaches the getter still gives a season.
  assert.equal(titleSeasonNow({titleSeason:'monsoon' as never},new Date(Date.UTC(2026,6,1))),'summer')
})
