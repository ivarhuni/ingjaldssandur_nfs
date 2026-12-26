import type * as T from 'three'
import type { CastId } from '../cutscene-cast'
import type { Stand } from '../mission-cut'
import type { Wipe } from '../mission-lens'
import type { MedalLook } from '../mission-medal'
import type { MissionGroup } from '../missions/mission'
import type { SuitId } from '../story-suits'
import type { CarryId } from './carry'
import type { Pattern } from './cloth'
import type { GuestId } from './guests'
import type { OwnHeap } from './heap'
import type { HeapKind } from './strands'
import type { MissId } from './words'

// What the celebration of one kind of mission has of its own.

/** What the celebrations of one kind of mission have in common. */
export interface Flavour {
  readonly wipes:readonly Wipe[]
  /** Who comes and holds the blanket: five of them, two before and three behind. */
  readonly crew:readonly CastId[]
  /** The yarns of the blanket: ground, second, third, dark and hem. */
  readonly yarns:Pattern['yarns']
  /** What is knitted along its hem. */
  readonly emblem:Pattern['emblem']
  /** What they fall into, what they come down under, and who else gets into the blanket: turn and turn about. */
  readonly heap:HeapKind
  readonly carry:CarryId
  readonly guests:readonly [GuestId,...GuestId[]]
  /** What the neighbours say when they have missed (src/party/words.ts). */
  readonly miss:MissId
  readonly suit:SuitId
  readonly enamel:number
  readonly ribbon:readonly [number,number]
  /** The celebration begins with a dissolve, not with a flight from wherever the ending stood.
   *  They stood on the ground in the picture before, so they stand on it in the first one here. */
  readonly dissolve?:boolean
  /** A quiet evening: they stand there with a cup of cocoa in one hand and wave with the other. */
  readonly cocoa?:boolean
  /** The machine stands still among them: on a meadow its wheels would leave the ground. */
  readonly parked?:boolean
  /** The ways of the lens at the top of the third throw that suit it (src/party/lens.ts). */
  readonly ways?:readonly number[]
  /** How far the lens goes to the right of them on the third throw, radians: what they have made lies beside them below, and not behind them. */
  readonly aside?:number
}
export const flavours:Readonly<Record<MissionGroup,Flavour>>={
  sea:{wipes:['wave','bubbles'],crew:['betty','siggi','halli','gudni','mundi'],yarns:[0xe9e3d4,0x1d4f7c,0x5fa9cc,0x0f3352,0x1d4f7c],emblem:'fish',heap:'sea',carry:'umbrellas',guests:['catfish','tyres'],miss:'party-miss-betty',suit:'rubbish',enamel:0x0a5f8c,ribbon:[0x0b3c66,0x5fd7ee]},
  road:{wipes:['dust','bale'],crew:['gummi','brodir','betty','sigurvins','halla'],yarns:[0xe8dfcb,0xb5442a,0xe59a24,0x3a2a26,0x3a2a26],emblem:'tractor',heap:'hay',carry:'nothing',guests:['massey','bale'],miss:'party-miss-gummi',suit:'mow',enamel:0xd77a08,ribbon:[0x20242c,0xffc21f]},
  farm:{wipes:['bale','door'],crew:['arelia','una','gudni','gummi','siggi'],yarns:[0xeae2d0,0x9c2f27,0xd8952c,0x3b2a22,0x9c2f27],emblem:'sheep',heap:'hay',carry:'hat',guests:['ewe','barrow'],miss:'party-miss-una',suit:'bale',enamel:0x1c7a3c,ribbon:[0x145c2c,0xf4d35e]},
  build:{wipes:['door','paint'],crew:['gummi','mundi','una','halli','betty'],yarns:[0xd9d6cc,0x33506f,0xc8452e,0x20303f,0x33506f],emblem:'house',heap:'sawdust',carry:'umbrellas',guests:['barrow','tyres'],miss:'party-miss-halli',suit:'kubb',enamel:0xb3261a,ribbon:[0x7e1a14,0xf3e6c8]},
  sky:{wipes:['cloud','page'],crew:['gummi','logi','eyrun','kristjanG','halla'],yarns:[0xeee9de,0x3f79b5,0xe79a82,0x24466e,0x3f79b5],emblem:'balloon',heap:'wool',carry:'umbrellas',guests:['ewe','massey'],miss:'party-miss-gummi',suit:'rake',enamel:0x2b74d9,ribbon:[0x1b3f8f,0xffffff]},
  race:{wipes:['flag','dust'],crew:['logi','gauja','halli','oskar','sigurvins'],yarns:[0xd6d2c8,0x24252b,0xc8342a,0x24252b,0xc8342a],emblem:'flag',heap:'mud',carry:'nothing',guests:['tyres','massey'],miss:'party-miss-halli',suit:'rally',enamel:0x23262e,ribbon:[0x111319,0xf5f5f5]},
  winter:{wipes:['snow','aurora'],crew:['halli','gauja','arelia','brodir','kristjan'],yarns:[0xf0eee8,0x27407f,0x6fb0dc,0x18204a,0x27407f],emblem:'flake',heap:'snow',carry:'hat',guests:['snowman','ewe'],miss:'party-miss-halli',suit:'snowmobile',enamel:0x243a8c,ribbon:[0x1a2658,0x9fe8ff]},
  surprise:{wipes:['page','door'],crew:['una','sigurvins','betty','logi','eyrun'],yarns:[0xece3d6,0x7a3570,0xe0972f,0x43204a,0x7a3570],emblem:'heart',heap:'wool',carry:'umbrellas',guests:['ewe','barrow'],miss:'party-miss-una',suit:'bonfire',enamel:0x8a2a9c,ribbon:[0x5a1a6c,0xffc8f0]},
}

/** What one mission has of its own. By its card, its visit or its page. */
export const special:Readonly<Record<string,Partial<Flavour>>>={
  bakery:{heap:'lummur',carry:'umbrellas',emblem:'lummur',guests:['lummur','ewe']},
  // They have just driven through the haystack: there is hay enough.
  kassabill:{heap:'hay'},
  // Where it was washed there is soap.
  'thvottur-fjos':{heap:'foam'},
  'thvottur-brekka':{heap:'foam'},
  // The one good heap that was left over, and the two colours that were his and his all the way.
  moka:{heap:'dung',guests:['ewe'],yarns:[0xeae2d0,0x2f66c4,0xc8321f,0x24324a,0x2f66c4],
    // The home field is in flower because of them, and up there it is seen whole.
    ways:[1],aside:.42},
  vindkarlinn:{heap:'windman',guests:['windman','barrow']},
  // The northern lights stand behind them there, and the lens never looks down into the dark.
  jolakafbatur:{ways:[0,1]},
  // What the mission was about: fleeces, and the shore.
  lopapeysan:{heap:'wool'},
  dilkar:{heap:'wool'},
  shepherd:{heap:'wool'},
  sheep:{heap:'wool'},
  birds:{heap:'sea'},
}

export interface Win {
  /** One short sentence for whoever reads aloud, and the number the save keeps. */
  readonly summary:string
  readonly score?:number
  /** The mission has a heap of its own kind lying there: it is raked together again for them. gone: nobody sees the old one any more, and only now it gives away what stood on it, in the heap's own metres. Until then all of it is the mission's, also when somebody leaves in the middle of a throw. */
  readonly pile?:{readonly gone:()=>T.Object3D|undefined}
  /** A heap that the mission has made itself and that lies in the valley already: they land in that one, where it lies (src/party/heap.ts). It stays the mission's: the celebration puts it back as it was and disposes of nothing. */
  readonly heap?:OwnHeap
  /** Where the two of them stand when it is done, if they are out of their machine already: they leap from there. */
  readonly from?:Readonly<Record<'aron'|'joi',{readonly x:number,readonly y:number,readonly z:number}>>
  /** They stay where `from` has them: whoever stands between them is the one the picture is about. */
  readonly stay?:boolean
  /** Flat, dry ground where the blanket is held, and the way they look. Before the machine unless said. */
  readonly at?:Stand
  /** The machine of the mission: they leap out of it. */
  readonly machine?:T.Object3D
  /** It begins with a dissolve here too, whatever the mission's group does: the ending stands far from the blanket, or something is between them. */
  readonly dissolve?:boolean
  /** The mission has a crowd of its own there that begins to clap now and goes on: the celebration brings no applause. */
  readonly crowd?:true
  /** Neighbours of this mission's own. */
  readonly who?:readonly CastId[]
  /** The enamel, the ribbon and the picture of its medal. */
  readonly medal?:Partial<MedalLook>
}