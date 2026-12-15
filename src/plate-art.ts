// Artwork is painted into the same 512 × 128 tile used by every vehicle.
// Keep the left emblem clear of the lettering, even with two lines of text.
export const plateStyles=['classic','rally','sunset','aurora','glacier','turbo','champion'] as const
export type PlateStyle=typeof plateStyles[number]
export function validPlateStyle(style:unknown):style is PlateStyle {
  return plateStyles.some(id=>id===style)
}
type Enamel={rim:string,top:string,bottom:string,ink:string}
export const enamel:Record<PlateStyle,Enamel>={
  classic:{rim:'#a4b8c8',top:'#fcfcf5',bottom:'#fcfcf5',ink:'#071d38'},
  rally:{rim:'#ff5822',top:'#272530',bottom:'#100d1b',ink:'#fff6dd'},
  sunset:{rim:'#ff9761',top:'#502058',bottom:'#28183e',ink:'#ffe49c'},
  aurora:{rim:'#72ffcf',top:'#073743',bottom:'#160f3d',ink:'#a2ffdc'},
  glacier:{rim:'#78eaff',top:'#fbffff',bottom:'#98edff',ink:'#083673'},
  turbo:{rim:'#ff3768',top:'#500e2f',bottom:'#1f0927',ink:'#fff868'},
  champion:{rim:'#ffe07a',top:'#ffdf78',bottom:'#ed9a35',ink:'#25152c'}
}

export function plateArtwork(c:CanvasRenderingContext2D,style:PlateStyle) {
  const {rim,top,bottom}=enamel[style]
  const fill=(paint:string|CanvasGradient,d:string)=>{c.fillStyle=paint;c.fill(new Path2D(d))}
  const dot=(color:string,x:number,y:number,r:number)=>{
    c.fillStyle=color
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()
  }
  const blend=(a:string,b:string)=>{
    const g=c.createLinearGradient(0,5,0,121)
    g.addColorStop(0,a);g.addColorStop(1,b)
    return g
  }
  c.fillStyle='#0a1729'
  c.fillRect(0,0,512,128)
  c.fillStyle=rim
  c.beginPath();c.roundRect(3,3,506,122,12);c.fill()
  c.save()
  c.beginPath();c.roundRect(6,5,500,116,9);c.clip()
  c.fillStyle=top===bottom?top:blend(top,bottom)
  c.fillRect(6,5,500,116)
  switch(style) {
    case 'classic':
      c.fillStyle='#073780'
      c.beginPath();c.roundRect(7,6,65,115,[8,0,0,8]);c.fill()
      fill('#fff','M13 31H28V17H38V31H66V41H38V55H28V41H13Z')
      fill('#f3333c','M13 34H31V17H35V34H66V38H35V55H31V38H13Z')
      c.fillStyle='#fff';c.font='bold 42px Arial, sans-serif'
      c.textAlign='center';c.textBaseline='alphabetic';c.fillText('IS',39,105)
      break
    case 'rally':
      fill('#ff5026','M0 0H100L61 128H0ZM460 128L506 90V128Z')
      fill('#100d1b','M0 0H89L50 128H0Z')
      c.transform(1,0,-.302,1,19,0)
      c.fillStyle='#fff6dd'
      for(let y=0;y<6;y++)for(let x=y%2;x<4;x+=2)c.fillRect(x*17,5+y*20,17,20)
      break
    case 'sunset':
      fill(blend('#fc5571','#ffbe41'),'M0 0H85L74 128H0Z')
      dot('#fff6a2',43,54,29)
      fill('#331b50','M0 72L15 60L32 73L61 48L87 66L86 128H0Z')
      fill('#ff834f','M0 79H75L59 83H0ZM16 92H67L48 96H8ZM0 102H41L23 106H0Z')
      fill('#ff6684','M79 8H496L380 13H81ZM177 120L472 114L506 119Z')
      break
    case 'aurora':
      fill('#108d84','M0 0H93Q62 29 59 56L66 26Q42 46 36 70L40 42L18 89H0Z')
      fill('#59f4b7','M0 66Q8 30 59 0H79Q37 21 28 52L30 35L18 55L19 44ZM73 5Q163 19 276 5Z')
      fill('#9f83ff','M0 82Q24 49 57 40Q20 61 0 100ZM500 104L491 118L319 121Z')
      fill('#121432','M0 113L21 83L34 86L50 69L78 98V125H0Z')
      fill('#bdfbff','M9 100L21 83L34 86L29 91L22 87ZM36 85L50 69L65 85L53 80L50 85L46 80ZM60 30L64 41L74 44L64 47L60 59L57 47L46 44L57 41Z')
      dot('#fff',21,74,2);dot('#fff',36,56,2);dot('#fff',76,66,2)
      break
    case 'glacier':
      fill('#1067aa','M0 0H76L82 59L56 39L44 55L35 40L0 82ZM0 92L33 49L58 89L78 75L58 124H0Z')
      fill('#36b6dc','M0 50L43 0H80L46 17L26 44L32 26ZM17 103L30 73L54 90L19 123H2ZM81 111L147 121H76Z')
      fill('#fff','M0 90L34 39L52 68L38 60L33 69L28 56ZM38 64L56 39L82 59L60 54L54 70L52 53ZM24 123L55 93L84 79L58 101Z')
      break
    case 'turbo':
      fill('#ee2454','M0 0H94L46 51H82L12 128H0ZM407 128L504 98L516 98V128Z')
      fill('#7d1146','M0 11H37L0 74ZM68 120L93 85L84 120ZM475 128L512 102V128Z')
      fill('#fff868','M45 14H85L50 53H79L11 114L32 70H9Z')
      fill('#fff','M46 16H63L20 64ZM72 77L90 59L70 90L50 101Z')
      break
    case 'champion':
      fill('#291826','M0 0H79V98L41 121L0 98Z')
      fill('#ffbc4b','M12 44L29 56L42 31L56 56L72 44L64 77H20ZM21 82H63V88H21Z')
      fill('#fff3a7','M17 52L31 62L42 37L42 71H22ZM21 83H63V85H21ZM87 6H501L307 13Z')
      for(const [x,y] of [[12,39],[42,26],[72,39]])dot('#fff3a7',x,y,4)
      fill('#bf2936','M42 53L49 63L42 73L35 63Z')
      break
  }
  c.restore()
}
