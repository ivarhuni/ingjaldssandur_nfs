import { box, line, poly, type Pen } from './story-game-kit'

const red='#ea3232', cherry='#9b2535'
let loop:Path2D|undefined

function grow(t:number) {
  const p=Math.min(1,Math.max(0,t))
  return p*p*(3-2*p)
}

// One drawing for the parcel and the winter feeding mitten. The wrapper
// pulls the left loop out first and tightens both tails on the last beat.
export function kollaBow(c:Pen,x:number,y:number,scale:number,turn=1) {
  if(turn<=0)return
  loop??=new Path2D('M0 -6Q38 -63 64 -43Q96 -11 61 5Q39 15 0 8Z')
  const knot=grow(turn*4),tails=grow((turn-.48)/.52)
  c.save();c.translate(x,y);c.scale(scale,scale)
  for(const side of [-1,1]) {
    const pull=grow((turn-(side<0?.12:.30))/.64)
    if(tails>0){
      c.save();c.scale(side*tails,tails)
      poly(c,[0,1,19,6,51,51,31,47,27,63,5,23],red,cherry,4)
      c.restore()
    }
    if(pull>0){
      c.save();c.scale(side*pull,Math.sqrt(pull))
      c.fillStyle=red;c.fill(loop);c.strokeStyle=cherry;c.lineWidth=5;c.stroke(loop)
      line(c,[14,-4,34,-17,53,-21],cherry,7)
      line(c,[32,-30,46,-37,56,-36],'#ff9972',6)
      c.restore()
    }
  }
  c.scale(knot,knot)
  box(c,-15,-16,30,34,9,red,cherry,4)
  line(c,[-7,-10,6,-10],'#ff9b7e',5)
  c.restore()
}
