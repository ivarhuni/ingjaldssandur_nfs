/** What is printed on his head. It moves all the same. */
export interface Face {/** Where he looks, -1 to 1. */ x:number,y:number,/** 0 open, 1 shut. */ blink:number,/** -1 cross, 1 glad. */ brow:number,/** 0 shut, 1 wide open. */ open:number,/** -1 sad, 1 glad. */ smile:number,tongue:number,cheek:number,/** Wide eyes. */ wide:number}
export const face=():Face=>({x:0,y:0,blink:0,brow:.3,open:.3,smile:.8,tongue:0,cheek:.4,wide:0})
