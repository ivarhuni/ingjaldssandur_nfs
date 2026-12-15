// The first promised bite is the one being chewed. Input samples may
// arrive between ticks, but only the page's bite clock can empty the line.
export const sheepCentres=[185,480,775]
export const sheepAt=(x:number)=>Math.max(0,Math.min(2,Math.round((x-185)/295)))

export class FeedHand {
  readonly bites=[0,0,0]
  readonly line:number[]=[]
  selected=0
  fresh=false
  down=false
  private start=0
  private column=0
  private direction=0
  private full=false
  private rest=0
  private dragged=false
  private x=0

  get dragX(){return this.down&&this.dragged?this.x:undefined}
  repeat(dt:number){
    if(!this.down||this.dragged)return false
    // A long hold starting on a full sheep must still finish dinner.
    this.rest+=dt
    if(this.rest>=.5)this.full=false
    return !this.full
  }
  promised(i:number){
    return this.line.reduce((n,sheep)=>n+Number(sheep===i),0)
  }
  private offer(i:number){
    if(this.bites[i]+this.promised(i)>=3)return false
    this.line.push(i)
    return true
  }
  // A button tap on a satisfied sheep still gives a neighbour a turn.
  tap(){
    for(let j=0;j<3;j++)if(this.offer((this.selected+j)%3))break
  }
  press(x:number){
    this.down=this.fresh=true
    this.start=this.x=x
    this.rest=this.direction=0
    this.dragged=false
    this.column=this.selected=sheepAt(x)
    this.full=!this.offer(this.column)
  }
  move(x:number){
    if(!this.down)return
    this.x=Math.max(56,Math.min(904,x))
    if(Math.abs(x-this.start)>=24)this.dragged=true
    // Cross a little way into the next column. A reversal only starts
    // another handful once a neighbour is reached, never on finger jitter.
    while(this.column<2 && x-sheepCentres[this.column]>=175)this.enter(1)
    while(this.column>0 && sheepCentres[this.column]-x>=175)this.enter(-1)
  }
  private enter(dir:number){
    if(this.direction===-dir)this.offer(this.column)
    this.direction=dir
    this.column+=dir
    this.selected=this.column
    this.offer(this.column)
  }
  release(cancel=false){
    // Wait until lift to distinguish a tap on a full rack from the start
    // of a sweep. Sharing must never redirect food to an unvisited sheep.
    if(this.down&&!cancel&&this.full&&!this.dragged)this.tap()
    this.down=false
  }
}
