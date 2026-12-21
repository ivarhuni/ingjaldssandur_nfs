// Lay down both curtains of spindrift by distance. Use only fresh road,
// so stopping or backing out of a drift never pumps snow from bare ice.
const spacing=.16
export class PloughSpray {
  private far=0
  private next=1
  advance(distance:number,speed:number,emit:(behind:number)=>void) {
    if(distance<=this.far)return
    const jump=distance-this.far
    this.far=distance
    if(speed<.8 || jump>3) {
      this.next=Math.floor(distance/spacing)+1
      return
    }
    while(this.next*spacing<=distance) {
      emit(distance-this.next*spacing)
      this.next++
    }
  }
}
