// Page chimes share a scale. The four guitar frets have colours of their own.
export const notes=[392,440,493.88,523.25,587.33,659.26,783.99]
export const pitches=[0,2,4,5]
export const noteColors=['#5af4c7','#ffca50','#ff817f','#a9a5ff']
// One stroke over the strings, as the scene shelf wants it.
export const stroke=(hz:number)=>({notes:[Math.round(69+12*Math.log2(hz/440))],seconds:.3})
