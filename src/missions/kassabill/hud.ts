import './kassabill.css'
import type { Course } from './course'

// Little on the glass: the hill with his own car on it and the stack at its
// foot, the name of a find, one key, and the three figures of the start.

const car='<svg viewBox="0 0 40 40" aria-hidden="true" stroke="#1c2530" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" fill="#1c2530"><circle cx="20" cy="20" r="19" fill="#d51c29" stroke="none"/><path d="M5 20h30l-3 8H9Z" fill="#fff3d9"/><circle cx="12" cy="30" r="4.6"/><circle cx="28" cy="30" r="4.6"/><path d="M20 20V8M9 13q11-13 22 0Z" fill="#ffb51c"/></svg>'

export class Hud {
  readonly root=document.createElement('div')
  private readonly q=(s:string)=>this.root.querySelector(s) as HTMLElement
  private readonly dot:HTMLElement
  private shown={hint:'',tag:'',map:false}
  private readonly line:readonly [number,number][]
  private asked=''
  constructor(into:HTMLElement,private readonly course:Course) {
    this.root.className='kassabill'
    // The profile of the run, as the crow sees it from the sea.
    const top=course.middle(0), low=course.middle(course.length), n=60
    this.line=Array.from({length:n+1},(_,i)=>{const s=i/n*course.length;return [4+i/n*292,8+(1-(course.middle(s)-low)/(top-low))*44] as [number,number]})
    const path='M'+this.line.map(p=>p.map(v=>v.toFixed(1)).join(' ')).join('L')
    this.root.innerHTML='<div class="kb-map" hidden><svg viewBox="0 0 300 62" preserveAspectRatio="none" aria-hidden="true"><path class="kb-hill" d="'+path+'L296 62H4Z"/><path class="kb-way" d="'+path+'"/></svg><i class="kb-stack"></i><i class="kb-dot">'+car+'</i></div>'+
      '<div class="kb-tag" hidden></div><kbd class="kb-hint" hidden></kbd><div class="kb-count" hidden></div>'
    into.append(this.root)
    this.dot=this.q('.kb-dot')
  }
  private show(s:string,on:boolean) {const e=this.q(s);if(e.hidden===on)e.hidden=!on}
  racing(on:boolean) {this.shown.map=on;this.show('.kb-map',on)}
  update(me:number) {
    this.showKey()
    if(!this.shown.map)return
    const u=Math.max(0,Math.min(1,me/this.course.length)), i=Math.min(59,Math.floor(u*60)), t=u*60-i, a=this.line[i], b=this.line[i+1], {dot}=this
    dot.style.left=((a[0]+(b[0]-a[0])*t)/3).toFixed(2)+'%';dot.style.top=((a[1]+(b[1]-a[1])*t)/.62).toFixed(2)+'%'
  }
  /** The one key that is asked for in this frame. */
  hint(key:string) {this.asked=key}
  get asks() {return !!this.asked}
  private showKey() {
    const key=this.asked
    this.asked=''
    if(key===this.shown.hint)return
    this.shown.hint=key
    this.q('.kb-hint').textContent=key
    this.show('.kb-hint',!!key)
  }
  tag(text:string) {
    if(text===this.shown.tag)return
    this.shown.tag=text
    this.q('.kb-tag').textContent=text
    this.show('.kb-tag',!!text)
  }
  count(text:string) {const e=this.q('.kb-count');this.show('.kb-count',!!text);if(e.textContent!==text){e.textContent=text;e.classList.remove('kb-in');void e.offsetWidth;e.classList.add('kb-in')}}
  dispose() {this.root.remove()}
}
