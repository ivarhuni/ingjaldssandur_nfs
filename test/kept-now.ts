import type { Object3D } from 'three'
import { isKept } from '../src/rival-store'
import { assetsUnder } from '../src/scene-assets'

/** How much under this node the stage will not free, because the book of stock cars still owns it. */
export const keptNow=(root:Object3D)=>[...assetsUnder(root)].filter(isKept).length
