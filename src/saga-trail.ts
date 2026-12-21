import { tr } from './i18n'
import { neonPicture, switchPicture } from './neon-art'
import { neonHex, neonPlaces, neonSite, type NeonPlace } from './neon-save'
import { eventTitle, isMission, sagaChapters, storyIndexOf, type SagaPath, type SagaStep } from './saga-chapters'
import { atlasPicture, atlasPlace, type AtlasId } from './story-atlas'
import { storyBook } from './story-book'
import { storyIcon } from './story-hud'
import { assistive } from './hud-things'

// The saga as pictures: ten signs in a row, this chapter's jobs under them,
// and one button that always goes on to the next thing.
export const stepTitle=(id:SagaStep)=>storyBook[storyIndexOf(id)]?.title??
  (isMission(id)?atlasPlace(id as AtlasId).title:eventTitle(id))
export const stepPicture=(id:SagaStep)=>storyIndexOf(id)>=0?storyIcon(storyBook[storyIndexOf(id)].id):
  isMission(id)?atlasPicture(id as AtlasId):storyIcon('rally')
export function pullText(place:NeonPlace) {
  const how=sagaChapters[neonPlaces.indexOf(place)].switch
  return how==='cord'?tr('Pull the cord','Togaðu í snúruna'):how==='great'?tr('Pull the big switch','Taktu í stóra rofann'):
    how==='bridge'?tr('Drive over the bridge','Aktu yfir brúna'):tr('Pull the lever','Taktu í rofann')
}
export const switchOf=(place:NeonPlace)=>switchPicture(sagaChapters[neonPlaces.indexOf(place)].switch)

/** Ten signs in story order, and the jobs of the chapter that is open. */
export function sagaStrip(path:SagaPath) {
  const lit=neonPlaces.filter((_,i)=>path.states[i]==='lit')
  const chapter=path.current===undefined?undefined:sagaChapters[path.current]
  const done=tr('Done','Lokið')
  const signs=neonPlaces.map((id,i)=>
    `<i data-state="${path.states[i]}" style="--sign:${neonHex[id]}">${neonPicture(id,path.states[i]==='lit','-strip')}</i>`).join('')
  const steps=chapter?.missions.map(id=>
    `<i${path.done.has(id)?' data-done':id===path.next?' data-next':''} title="${stepTitle(id)}">${stepPicture(id)}</i>`).join('')??''
  const spoken=[tr('Signs lit','Skilti sem loga')+' · '+(lit.map(neonSite).join(', ')||tr('none','engin')),
    chapter?[chapter.title,...chapter.missions.map(id=>stepTitle(id)+(path.done.has(id)?' · '+done:''))].join(', '):
      tr('The whole valley is lit','Allur dalurinn logar')].join('. ')
  return `<div class="saga-strip" role="img" aria-label="${spoken}"${chapter?` style="--sign:${neonHex[chapter.place]}"`:''}>
    <span class="saga-signs" aria-hidden="true">${signs}</span>
    <span class="saga-chapter" aria-hidden="true">${chapter?`<b>${chapter.title}</b><span class="saga-steps">${steps}<i class="saga-switch"${path.lever?' data-next':''}>${switchOf(chapter.place)}</i></span>`
      :`<b>${tr('The whole valley is lit','Allur dalurinn logar')}</b>`}</span></div>`
}

/** The button that goes on from a finish card: the next job on the trail, or
    the lever. Undefined when the trail has no more to give. */
export function onward(path:SagaPath) {
  const next=path.next
  if(!path.lever&&next===undefined)return
  const place=path.lever??sagaChapters[path.current!].place
  const act=path.lever?'lever-'+path.lever:'saga-next'
  const label=path.lever?pullText(path.lever):stepTitle(next!)
  const picture=path.lever?switchOf(path.lever):stepPicture(next!)
  return {act,html:`<button class="action saga-onward" data-act="${act}" style="--sign:${neonHex[place]}">${picture}<span>${
    path.lever?'':`<small class="${assistive}">${tr('Next','Næst')} · </small>`}${label}</span>${neonPicture(place,!!path.lever,'-onward')}</button>`}
}
