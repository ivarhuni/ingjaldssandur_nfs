// What the items are made of. One can of good enamel per class of item:
// vermilion attacks, cyan guards, amber is speed. All else is metal, black
// rubber, wood and old paint.

/** How a surface feels under a thumb; coat.ts draws each kind. */
export const Grain = {Smooth:0, Turned:1, Knurl:2, Braid:3, Cast:4, Zinc:5, Wood:6, Straw:7, Ribs:8, Mesh:9, Rope:10} as const

export interface Paint {
  readonly name:string
  /** Colour in daylight, as the display shows it. */
  readonly hex:number
  readonly rough:number
  readonly metal:number
  /** Own light: 1 is a lit lamp. */
  readonly glow?:number
  readonly grain?:number
  /** A coat that wears off its edges down to steel. */
  readonly chips?:boolean
}
const paint=(name:string, hex:number, rough:number, metal:number, more:Partial<Paint>={}):Paint=>({name,hex,rough,metal,...more})

export const stock = {
  // The three cans.
  attack:paint('vermilion enamel',0xd6351a,.21,0,{chips:true}),
  guard:paint('cyan enamel',0x27b6c4,.20,0,{chips:true}),
  speed:paint('amber enamel',0xf2a00c,.21,0,{chips:true}),
  cream:paint('cream enamel',0xe9dfc6,.30,0,{chips:true}),
  ink:paint('black enamel',0x15181d,.30,0,{chips:true}),
  // Metals.
  steel:paint('machined steel',0xb4bac0,.30,1,{grain:Grain.Turned}),
  bright:paint('polished steel',0xd8dce0,.12,1),
  dairy:paint('stainless milk pipe',0xc9cdd0,.20,1,{grain:Grain.Turned}),
  zinc:paint('galvanised steel',0x9aa3a8,.46,1,{grain:Grain.Zinc}),
  iron:paint('cast iron',0x25272b,.62,.55,{grain:Grain.Cast}),
  alloy:paint('sand-cast aluminium',0xa7abae,.50,1,{grain:Grain.Cast}),
  brass:paint('harbour brass',0xd6a045,.24,1,{grain:Grain.Turned}),
  copper:paint('copper',0xc8754c,.28,1,{grain:Grain.Turned}),
  straw:paint('steel, blued straw',0xb79a63,.30,1,{grain:Grain.Turned}),
  violet:paint('steel, blued violet',0x6d5a86,.30,1,{grain:Grain.Turned}),
  blued:paint('steel, blued deep',0x3f5480,.32,1,{grain:Grain.Turned}),
  soot:paint('scorched steel',0x17181a,.70,.5),
  weld:paint('weld',0x8c8f94,.42,1,{grain:Grain.Cast}),
  // What a hand holds.
  grip:paint('knurled steel',0x8f959c,.34,1,{grain:Grain.Knurl}),
  rubber:paint('black rubber',0x16171a,.78,0),
  ribbed:paint('ribbed milking hose',0x1a1b1e,.66,0,{grain:Grain.Ribs}),
  braid:paint('braided hose',0x9fa5ab,.38,.9,{grain:Grain.Braid}),
  mesh:paint('steel mesh',0x9ba1a8,.36,1,{grain:Grain.Mesh}),
  leather:paint('leather',0x5b3a24,.66,0),
  ash:paint('ash wood',0xb98a55,.52,0,{grain:Grain.Wood}),
  rope:paint('rope',0xcdbb93,.86,0,{grain:Grain.Rope}),
  dark:paint('inside',0x07080a,.9,0),
  // What it throws.
  pink:paint('paint, pink',0xff4a9e,.24,0),
  milk:paint('paint, white',0xf4f1ea,.26,0),
  snow:paint('snow',0xe8f2f6,.72,0),
  hay:paint('hay',0xd3ae4d,.86,0,{grain:Grain.Straw}),
  stubble:paint('hay, cut ends',0xb98f36,.90,0,{grain:Grain.Straw}),
  crimson:paint('paper, red',0xd42a1e,.46,0),
  paper:paint('paper, white',0xf3ecdc,.56,0),
  navy:paint('paper, blue',0x1d4d9e,.46,0),
  // Lamps. Dead glass until it is lit.
  glass:paint('dark glass',0x0b1014,.06,0),
  ruby:paint('ruby lamp',0xff2a14,.3,0,{glow:1}),
  mint:paint('ready lamp',0x5cff9a,.3,0,{glow:1}),
  ice:paint('cyan lamp',0x5de8ee,.3,0,{glow:1}),
  ember:paint('filament',0xffc061,.4,0,{glow:1}),
  fire:paint('flame, rim',0xff5a10,.5,0,{glow:.8}),
  core:paint('flame, core',0xfff2cf,.45,0,{glow:1.2}),
} as const
export type Stock = typeof stock

// The arena keeps every yellow for its tape (rule A5): brass, amber and hay
// come in copper and coral there.
const coral=paint('coral enamel',0xff6a34,.21,0,{chips:true})
const arena=new Map<Paint,Paint>([
  [stock.speed,coral],[stock.brass,stock.copper],[stock.straw,stock.copper],[stock.hay,stock.copper],[stock.stubble,stock.copper],
  [stock.ash,paint('red wood',0x8a4f38,.52,0,{grain:Grain.Wood})],[stock.ember,paint('pale filament',0xffe9d8,.4,0,{glow:1})],
  [stock.cream,paint('white enamel',0xeceae6,.3,0,{chips:true})],[stock.rope,paint('white rope',0xdcdad4,.86,0,{grain:Grain.Rope})],
])
export const inArena = (p:Paint) => arena.get(p) ?? p
