import type { Drive } from './types'

export const recipe = ['mix','knead','shape','rise','bake','share'] as const
export type BakeStep = typeof recipe[number]
export const portions = {mix:5,knead:5,shape:3,rise:4,bake:4,share:3} as const
export type Stamp = -1 | 0 | 1
type Page = {step:BakeStep, progress:number, stamps:Stamp[]}
export type BakeryPhase = 'intro' | 'drive' | 'outro' | 'done'
const key='sandur.bakery.v1'
let unsaved:string|null|undefined

export function readBake():Page|undefined {
  let raw=unsaved
  if(raw===undefined) {
    try {raw=window.localStorage.getItem(key)} catch { /* Session-only save. */ }
  }
  if(!raw)return
  try {
    const {step,progress,stamps}=JSON.parse(raw) as Page
    if(!recipe.includes(step)||!Number.isInteger(progress)||progress<0||progress>=portions[step])return
    const count=step==='shape'?progress:recipe.indexOf(step)>2?3:0
    if(!Array.isArray(stamps)||stamps.length!==count||!stamps.every(x=>x===-1||x===0||x===1))return
    return {step,progress,stamps}
  } catch { return }
}

function save(page?:Page) {
  const raw=page?JSON.stringify(page):null
  try {
    if(raw)window.localStorage.setItem(key,raw)
    else window.localStorage.removeItem(key)
    unsaved=undefined
  } catch { unsaved=raw }
}

// A helper can tap each beat. Steering changes the tool, and a held pedal
// gently repeats the action. There is no missed beat, overbaking or timeout.
export class BakePlay {
  phase:BakeryPhase='intro'
  readonly page:Page
  stamp:Stamp=0
  private hold=0
  get holdFraction() {return this.hold/.82}
  private last:Stamp=0
  constructor(resume:boolean) {
    const book=resume?readBake():undefined
    this.page=book??{step:'mix',progress:0,stamps:[]}
    if(book)this.phase='drive'
    else save()
  }
  advance() {
    if(this.phase==='intro') {
      this.phase='drive'
      save(this.page)
    } else if(this.phase==='outro') {
      this.phase='done'
      save()
    }
  }
  tick(dt:number,input:Pick<Drive,'steer'|'throttle'|'item'>) {
    if(this.phase!=='drive')return false
    const turn:Stamp=input.steer<-.37?-1:input.steer>.37?1:0
    const swung=turn!==0&&turn!==this.last
    this.last=turn
    this.stamp=turn
    const powered=input.throttle>.12
    if(powered||turn!==0)this.hold+=dt*(powered?1:.75)
    else this.hold=0
    // Steering alone can mix and knead, and pick a pattern without
    // stamping it immediately. A held direction also works by itself.
    const {step}=this.page
    if(input.item||this.hold>=.82||(swung&&(step==='mix'||step==='knead')))return this.tap()
    return false
  }
  tap() {
    if(this.phase!=='drive')return false
    this.hold=0
    const page=this.page
    if(page.step==='shape')page.stamps.push(this.stamp)
    if(++page.progress===portions[page.step]) {
      const next=recipe[recipe.indexOf(page.step)+1]
      if(!next) {
        // Keep the last handoff replayable until the goodbye is accepted.
        this.phase='outro'
        return true
      }
      page.step=next
      page.progress=0
    }
    save(page)
    return true
  }
}
