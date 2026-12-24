import assert from 'node:assert/strict'
import test from 'node:test'
import { storyBook } from '../src/story-book'
import { StoryPlay, storyRoute } from '../src/story-play'
import { storyWay } from '../src/way-story'

test('the hayfield shows no sign at its marks, only at the barn, and every other stop keeps its own',()=>{
  for(const id of ['sheep','mow','rake','bale','wrap'] as const) {
    const story=new StoryPlay(storyBook.find(c=>c.id===id)!,false,undefined,{getItem:()=>null,setItem(){}}),way=storyWay()
    assert.equal(way(story),undefined)
    story.phase='drive'
    for(const [step,goals] of storyRoute(id).entries())for(const [target,{x,z}] of goals.entries()) {
      Object.assign(story,{step,target})
      const goal=way(story)
      if((id==='mow'||id==='rake')&&!step)assert.equal(goal,undefined)
      else assert.deepEqual([goal?.x,goal?.z],[x,z])
    }
  }
})
