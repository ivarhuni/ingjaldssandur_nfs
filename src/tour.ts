import { Vector3 } from 'three'
import { tr } from './i18n'
import { terrainFor, TerrainDraft } from './terrain-height'
import { tracks } from './tracks'
import { brekkaView } from './tour-brekka'
import { mountainView } from './tour-mountain'
import { riverView } from './tour-river'
import { coastView } from './tour-coast'
import type { Stage } from './stage'
import { advance, type Steps } from './steps'
import type { Track } from './types'

const stops = [
  { name:'Brekka', light:'aurora', view:brekkaView },
  { name:'Þorsteinshornið', light:'aurora', view:mountainView },
  { name:'Áin', light:'sunset', view:riverView },
  { name:'Sæbólsvík', light:'day', view:coastView },
] as const

export const seconds = 9
export const tourStops = stops.map(({name, light, view}) => {
  const track = tracks.find(t=>t.id===view.track)!
  return {name, light, track, view}
})

export function cameraPath(stop:typeof tourStops[number]) {
  const terrain=terrainFor(stop.track)
  function point([x,h,z]:readonly number[]) {
    return new Vector3(x,Math.max(terrain.water,terrain.height(x,z))+h,z)
  }
  const {from,to,focus,fov}=stop.view
  return {from:point(from),to:point(to),focus:point(focus),fov}
}

// Keep just one rendered scene. During the tour, retain the four CPU
// elevation grids so reversing direction doesn't need another survey pass.
export class ValleyTour {
  private fields: TerrainDraft[]
  private index = 0
  private elapsed = 0
  private path!:ReturnType<typeof cameraPath>
  private dirty = true
  private fade = 0
  private loaded = false
  private loading?:Steps<void>
  private asked = false
  readonly eye = new Vector3()
  private bar
  private veil
  private button
  private title
  private race
  private counter
  private segments
  private viewportRevision = -1
  constructor(private stage:Stage, ui:HTMLElement, public playing:boolean, menu?:TerrainDraft) {
    this.fields=tourStops.map(s=>menu?.track===s.track ? menu : new TerrainDraft(s.track))
    this.bar=ui.querySelector<HTMLElement>('.tour-meter')!
    this.veil=ui.querySelector<HTMLElement>('.tour-veil')!
    this.button=ui.querySelector<HTMLButtonElement>('[data-act="tour-play"]')!
    this.title=ui.querySelector('h2')!
    this.race=ui.querySelector<HTMLElement>('[data-act="tour-race"] span')!
    this.counter=ui.querySelector<HTMLElement>('[data-stop]')!
    this.segments=ui.querySelectorAll<HTMLElement>('.tour-meter i')
    this.select(0)
  }
  get track():Track { return tourStops[this.index].track }
  get light() { return tourStops[this.index].light }
  private syncPlay() {
    this.button.setAttribute('aria-label',this.playing
      ? tr('Pause tour','Gera hlé á útsýnisferð') : tr('Play tour','Hefja útsýnisferð'))
    this.button.classList.toggle('playing',this.playing)
  }
  toggle() {
    this.playing=!this.playing
    this.syncPlay()
    this.dirty=true
  }
  select(delta:number) {
    if(delta) this.playing=false
    this.index=(this.index+delta+tourStops.length)%tourStops.length
    this.loaded=false
    this.loading=undefined
    this.asked=false
    this.elapsed=this.playing?0:seconds/2
    this.fade=this.playing?1:0
    this.veil.style.opacity='1'
    this.dirty=true
    this.syncPlay()
  }
  save() {
    // Behind the veil there is no view yet: the photo is taken as soon as it stands.
    this.asked=!this.loaded
    if(this.asked) return
    // A paused tour may have no retained WebGL drawing buffer.
    this.dirty=true
    this.draw(0)
    this.shoot()
  }
  private shoot() {
    this.stage.savePhoto('sandur-'+this.track.id+'-'+Date.now()+'.jpg')
  }
  // The land and all that stands on it, then the view. The veil hides the stage meanwhile.
  private *visit(stop:typeof tourStops[number]):Steps<void> {
    const field=this.fields[this.index]
    while(!field.prepare(6)) yield
    field.activate()
    yield* this.stage.visitSteps(stop.track,stop.light)
    this.path=cameraPath(stop)
  }
  /** True once the view stands. */
  private arrive(budgetMs:number) {
    const stop=tourStops[this.index]
    if(!this.loading) {
      this.title.textContent=stop.name
      this.race.textContent=tr('Race ','Keppa · ')+this.track.name
      this.counter.textContent=String(this.index+1).padStart(2,'0')
      this.segments.forEach((segment,i)=>segment.classList.toggle('current',i===this.index))
      this.loading=this.visit(stop)
    }
    if(!advance(this.loading,budgetMs).done) return false
    this.loading=undefined
    return this.loaded=true
  }
  draw(dt:number) {
    if(this.elapsed>=seconds && this.playing && dt>0) {
      this.index=(this.index+1)%tourStops.length
      this.select(0)
    }
    if(!this.loaded) {
      if(!this.arrive(12)) return
      dt=0
    }
    // Prepare only the next stop. Manual skips take over the same job.
    if(dt>0) this.fields[(this.index+1)%this.fields.length].prepare()
    if(!this.playing && !this.dirty && this.viewportRevision===this.stage.viewportRevision) return
    this.dirty=false
    if(this.playing) this.elapsed+=dt
    const t=Math.min(1,this.elapsed/seconds)
    const {from,to,focus,fov}=this.path
    // Ease at either end without slowing the entire sweep to a crawl.
    this.eye.lerpVectors(from,to,t*t*(3-2*t))
    this.stage.drawTour(this.eye,focus,fov,this.playing?dt:0)
    this.viewportRevision=this.stage.viewportRevision
    this.bar.style.setProperty('--played',String(t))
    this.fade=this.playing?Math.max(0,this.fade-dt*2.7,1-(seconds-this.elapsed)*2.7):0
    this.veil.style.opacity=String(Math.min(1,this.fade))
    if(this.asked) {
      this.asked=false
      this.shoot()
    }
  }
  dispose() {
    this.fields.length=0
  }
}
