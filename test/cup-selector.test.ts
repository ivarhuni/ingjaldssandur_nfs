import test from 'node:test'
import assert from 'node:assert/strict'
import { cupAction, actionIndex, cupGrid, cupHeading, cupMove, cupRounds } from '../src/cup-selector'
import { cupRoutes, cupRouteName } from '../src/cup-routes'
import { cupArt } from '../src/cup-art'
import { cupPostcard } from '../src/cup-postcards'
import { racingTracks } from '../src/tracks'
import { setLanguage } from '../src/i18n'

test('each selection has its own illustration and each round its own panorama in both languages', () => {
  const pins=cupRoutes.map(c=>cupArt(c.id))
  const views=racingTracks.map(cupPostcard)
  assert.equal(new Set(pins).size,cupRoutes.length)
  assert.equal(new Set(views).size,racingTracks.length)
  for(const svg of [...views,...pins]) {
    assert.match(svg,/^<svg /)
    assert.doesNotMatch(svg,/undefined|NaN|<image|<script|href=/)
  }
  for(const lang of ['is','en'] as const) {
    setLanguage(lang)
    cupRoutes.forEach((cup,i)=>{
      assert.equal(cupRouteName(cup.tracks),cup[lang])
      const grid=cupGrid(i,()=>undefined)
      assert.equal(grid.match(/aria-pressed="true"/g)?.length,1)
      assert.ok(grid.includes(`data-act="${cupAction(i)}" aria-pressed="true"`))
      const heading=cupHeading(cup.tracks)
      assert.equal(heading.match(/class="lit"/g)?.length,i+1)
      const rounds=cupRounds(cup.tracks,'','')
      assert.deepEqual([...rounds.matchAll(/<strong>(.*?)<\/strong>/g)].map(m=>m[1]),cup.tracks.map(t=>t.name))
    })
  }
})

test('D-pad traversal covers the shelf and the same badge always confirms the visible Cup', () => {
  for(const [index] of cupRoutes.entries()) {
    const id=cupAction(index)
    assert.equal(actionIndex(id),index)
    const next=cupMove(id,'right',index,false,false)!
    assert.equal(next,cupAction((index+1)%8))
    assert.equal(cupMove(next,'left',actionIndex(next),false,false),id)
    if(index<4) {
      assert.equal(cupMove(id,'down',index,false,false),cupAction(index+4))
      assert.equal(cupMove(cupAction(index+4),'up',index+4,false,false),id)
    }
    assert.equal(cupMove(id,'confirm',index,false,false),'cup-start')
    assert.equal(cupMove(id,'confirm',index,true,false),'cup-resume')
    // Tab can land on an unselected badge. Its own click must handle confirmation.
    assert.equal(cupMove(id,'confirm',actionIndex(next),false,false),undefined)
    assert.equal(cupMove('cup-start','left',index,false,false),id)
    // The player-count step owns two-player play, so Start ends the column.
    assert.equal(cupMove('cup-start','down',index,false,false),id)
    assert.equal(cupMove('back','up',index,false,false),'cup-start')
  }
})

test('custom rounds keep their cycle controls and the custom slot is reachable with the pad', () => {
  assert.equal(cupMove('cup-edit','right',0,false,true),'cup-custom')
  assert.equal(cupMove('cup-edit','right',0,false,false),'garage')
  assert.equal(cupMove('cup-custom','down',0,false,true),'round-1')
  for(const round of ['round-1','round-2','round-3']) {
    assert.equal(cupMove(round,'left',-1,false,false),undefined)
    assert.equal(cupMove(round,'right',-1,false,false),undefined)
  }
  assert.equal(cupMove('round-3','down',-1,true,false),'cup-resume')
  assert.equal(cupMove('round-3','down',-1,false,false),'cup-start')
})
