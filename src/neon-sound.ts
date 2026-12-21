import type { MenuStudio } from './audio'
import { neonJingle } from './neon-lever'
import type { NeonPlace } from './neon-save'

// The lever's own sounds, synthesised on the effects fader: a wooden creak,
// sparks, the thunk, the gas catching, and the thunk again from the mountain.
// The radio's four notes belong to the place. No voices.
export type NeonCue='creak'|'spark'|'thunk'|'gas'|'answer'|'jingle'|'off'
const hz=(midi:number)=>440*2**((midi-69)/12)

export function playNeonCue(s:MenuStudio,out:AudioNode,t:number,cue:NeonCue,place:NeonPlace='brekka') {
  switch(cue) {
    case 'creak':
      for(const [i,at] of [0,.13,.29,.46].entries())s.burst(out,t+at,330+90*i,9,.11,.16,0,.02)
      s.hold(out,t,'sawtooth',58,.6,.03,.12,.2,83)
      break
    case 'spark':
      for(let i=0;i<5;i++)s.burst(out,t+i*.028,2900+i*640,4,.045,.17-.02*i,(i%3-1)*.2,.001)
      break
    case 'thunk':
      // Wood on wood with the post behind it, then nothing.
      s.note(out,t,'sine',132,.26,.62,0,.002,52)
      s.note(out,t,'triangle',318,.09,.26,0,.001,140)
      s.burst(out,t,520,1.1,.085,.5,0,.001)
      s.burst(out,t+.004,2100,1.4,.03,.2,0,.001)
      break
    case 'gas':
      // Three tries and a steady hum, on the beat of the sign's stutter.
      for(const [at,length] of [[0,.09],[.30,.15],[.66,.18]] as const) {
        s.burst(out,t+at,3600,2,.05,.13,0,.001)
        s.hold(out,t+at,'sawtooth',100,length,.035,.004,.02)
        s.hold(out,t+at,'square',1200,length,.011,.004,.02)
      }
      s.hold(out,t+.97,'sawtooth',100,1.9,.026,.12,1.1)
      s.hold(out,t+.97,'sine',200,1.9,.05,.12,1.1)
      break
    case 'answer':
      // The same thunk, small, dark and late, from the far slope.
      s.note(out,t,'sine',104,.5,.16,-.35,.03,50)
      s.note(out,t+.21,'sine',96,.5,.07,.4,.05,48)
      s.burst(out,t,300,.9,.3,.06,-.3,.03)
      break
    case 'jingle':
      for(const [i,midi] of neonJingle[place].entries()) {
        const at=t+i*.17,length=i===3?.95:.34
        s.note(out,at,'triangle',hz(midi),length,.17,0,.006)
        s.note(out,at,'sine',hz(midi)*2.005,length*.6,.05,.1,.004)
        s.note(out,at,'sine',hz(midi)/2,length*.8,.07,-.1,.01)
      }
      break
    case 'off':
      s.note(out,t,'sawtooth',118,.22,.06,0,.002,38)
      s.burst(out,t,1500,3,.05,.12,0,.001)
      break
  }
}
