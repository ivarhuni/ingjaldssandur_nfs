// When the way lies behind, or out of the picture, one yellow arrowhead at the
// edge says to which side to turn. It stands still and says nothing else.

export class WayEdge {
  private readonly node=document.createElement('i')
  private side=0
  private on=false
  constructor(parent:HTMLElement) {
    this.node.className='way-edge'
    this.node.setAttribute('aria-hidden','true')
    this.node.innerHTML='<svg viewBox="7 7 48 86"><path d="M8 8 54 50 8 92 20 50Z"/></svg>'
    parent.append(this.node)
  }
  /** bearing: where the way is, seen from the nose. */
  update(on:boolean,bearing=0) {
    if(on&&!this.on) {
      // Right behind there is no left or right: it keeps the side it had, or takes the left.
      const side=Math.PI-Math.abs(bearing)<.35?this.side||-1:Math.sign(bearing)||-1
      this.side=side
      this.node.dataset.side=side>0?'right':'left'
    }
    if(on===this.on)return
    this.on=on
    this.node.toggleAttribute('data-on',on)
  }
  dispose() {this.node.remove()}
}
