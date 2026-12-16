import type { StoryId } from './story-book'
import { backdrop, box, oval, type GameInput, type Pen, type StoryGame } from './story-game-kit'
import { festivalGame } from './story-games-festival'
import { FeedHand } from './story-feed-hand'
import { flockGame } from './story-games-flock'
import { hayGame } from './story-games-hay'
import type { StoryInput } from './story-controls'
import { notes } from './story-song'

export function storyGame(id:StoryId):StoryGame {
  switch(id) {
    case 'sheep':case 'feed':case 'snowmobile':return flockGame(id)
    case 'mow':case 'rake':case 'bale':case 'wrap':return hayGame(id)
    case 'rubbish':case 'bonfire':case 'rally':return festivalGame(id)
  }
}

const ribbon=['#f45638','#ffdd4f','#6feece','#fffae6']
const cheer=1.4

// No extra clock, timer or document listener. Pause freezes both the toy
// and its final flourish. Retry constructs a fresh page with the chapter.
export class StoryPage {
  readonly play:StoryGame
  time=0
  releasePedal=false
  pointAtPedal=false
  private releaseDismissed=false
  private celebration=0
  private lastTap=-1
  private tapped=false
  private pressed=false
  private point?:GameInput['pointer']
  private ripple?:GameInput['pointer']
  private scene?:HTMLCanvasElement
  private readonly mitten?:FeedHand

  constructor(readonly id:StoryId,readonly motion:boolean,private readonly chime?:(hz:number)=>void) {
    if(id==='feed')this.mitten=new FeedHand()
    this.play=this.mitten?flockGame('feed',this.mitten):storyGame(id)
  }

  get won() {return this.play.score===this.play.total}
  get active() {return this.time-this.lastTap<.16}

  press(point?:GameInput['pointer']) {
    this.pressed=this.tapped=true
    this.point=point
    if(point)this.mitten?.press(point.x)
  }
  move(point:GameInput['pointer']) {
    if(!this.pressed)return
    this.point=point
    if(point)this.mitten?.move(point.x)
  }
  release(end?:GameInput['pointer'],cancel=false) {
    if(this.mitten && end)this.move(end)
    this.mitten?.release(cancel)
    if(this.pressed && this.point && !cancel)this.play.release?.(end??this.point)
    this.pressed=false
  }

  update(dt:number,input:StoryInput) {
    this.time+=dt
    if(this.won) {
      this.celebration+=dt
      return this.celebration>=cheer
    }
    const tap=this.tapped || !!input.item
    const held=(this.mitten&&this.point?this.mitten.repeat(dt):this.pressed) || input.throttle>.1
    const pointer=this.pressed || this.tapped ? this.point : undefined
    if(tap || held) {
      this.lastTap=this.time
      this.ripple=pointer
    }
    // A touch or the other player's spare button also solves a blocked
    // prompt. Only show it again for a new hold, e.g. after swapping seats.
    if(!input.releasePedal)this.releaseDismissed=false
    else if(tap || held)this.releaseDismissed=true
    this.releasePedal=!!input.releasePedal && !this.releaseDismissed
    this.pointAtPedal=this.releasePedal || !!input.pointAtPedal
    this.tapped=false

    const {play}=this, before=play.score
    play.note=undefined
    play.update(dt,{tap,held,steer:input.steer,pointer,motion:this.motion})
    if(play.note!==undefined || before!==play.score) {
      const pitch=play.note??Math.round(6*play.score/play.total)
      this.chime?.(notes[pitch]??notes[6])
    }
    return false
  }

  draw(canvas:HTMLCanvasElement) {
    const c=canvas.getContext('2d',{alpha:false})
    if(!c)return
    const scale=canvas.width/960
    if(!this.scene) {
      const scene=canvas.ownerDocument.createElement('canvas')
      scene.width=canvas.width
      scene.height=canvas.height
      const view=scene.getContext('2d',{alpha:false})!
      view.scale(scale,scale)
      backdrop(view,this.id)
      this.scene=scene
    }
    c.save()
    c.scale(scale,scale)
    c.drawImage(this.scene,0,0,960,480)
    c.save()
    this.play.draw(c,this.time,this.motion)
    c.restore()
    if(this.motion) {
      if(this.won)streamers(c,this.celebration,this.id)
      else if(this.ripple && this.active) {
        const r=22+(this.time-this.lastTap)*90
        oval(c,this.ripple.x,this.ripple.y,r,r,'','#fffcecb8',4)
      }
    }
    c.restore()
  }
}

// Two arcs of coloured paper leave the centre free for the last landing,
// bow, snowy jump or strum to finish in full view.
function streamers(c:Pen,t:number,id:StoryId) {
  for(let i=0;i<48;i++) {
    const x=(i*127%285+65)*t,y=435-(580+i*93%395)*t+440*t*t
    c.save()
    // Keep the six faces in the surf and the earned sky lights visible.
    if(id==='rubbish')c.globalAlpha=.12+.88*Math.min(1,Math.abs(y-141)/81)
    if(id==='snowmobile')c.globalAlpha=Math.min(1,Math.max(0,(y-85)/74))
    c.translate(i%2?x:960-x,y)
    c.rotate(i+t*(4+i%7))
    box(c,-5,-10,6+5*Math.abs(Math.sin(i+9*t)),20,2,ribbon[i%4],'#26395a99',1.5)
    c.restore()
  }
}
