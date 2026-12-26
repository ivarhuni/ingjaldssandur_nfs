import { neon, type NeonPlace } from './neon-save'

// The photograph from every lever: the valley as it stood when that light had
// come on, seen from high over the farm. It goes to the family's pictures as
// one from the photo mode does, and the newest one hangs on the home page.

const shelf = 'sandur.photos', size = [1280, 720] as const
/** view is what the home page shows of the picture: the farm with its light, a little right of the middle, for the words stand to the left. */
export interface Hung { url: string, view: string }
interface Print { place: NeonPlace, at: number, picture: Blob, view: string }
const cut = [.52, .355] as const
/** The cut round a spot of the picture (0 to 1 from the left and from the top), as CSS says it. */
export function viewOf(x: number, y: number) {
  const [w, h] = cut, left = Math.min(1 - w, Math.max(0, x - .66 * w)), top = Math.min(1 - h, Math.max(0, y - .45 * h))
  return `inset(${[top, 1 - left - w, 1 - top - h, left].map(k => (100 * k).toFixed(1) + '%').join(' ')})`
}

const answer = <V>(request: IDBRequest<V>) => new Promise<V>((resolve, reject) => {
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})
async function prints(mode: IDBTransactionMode) {
  const request = indexedDB.open(shelf, 1)
  request.onupgradeneeded = () => request.result.createObjectStore('lever', { keyPath: 'place' })
  const db = await answer(request)
  const store = db.transaction('lever', mode).objectStore('lever')
  store.transaction.oncomplete = store.transaction.onabort = () => db.close()
  return store
}

/** The address of the newest photograph, decoded and ready to hang. */
let newest: Hung & { place: NeonPlace, at: number } | undefined
let waiting: ((picture: Hung) => void) | undefined
async function hang({ place, at, picture, view }: Print) {
  if (newest && newest.at >= at) return
  const url = URL.createObjectURL(picture), image = new Image()
  image.src = url
  await image.decode()
  if (newest) URL.revokeObjectURL(newest.url)
  newest = { place, at, url, view }
  if (neon.isLit(place)) waiting?.(newest)
}

/** Keeps what is on the canvas now. Call it in the same breath as the frame was drawn: a moment later the canvas is empty.
    x and y say where on the canvas the light stands, 0 to 1 from the left and from the top. */
export async function keepLight(canvas: HTMLCanvasElement, place: NeonPlace, x: number, y: number) {
  const print = document.createElement('canvas'), [w, h] = size
  print.width = w
  print.height = h
  // The middle of a screen of another shape.
  const k = Math.max(w / canvas.width, h / canvas.height), sw = w / k, sh = h / k
  print.getContext('2d')!.drawImage(canvas, (canvas.width - sw) / 2, (canvas.height - sh) / 2, sw, sh, 0, 0, w, h)
  try {
    const picture = await new Promise<Blob | null>(done => print.toBlob(done, 'image/jpeg', .92))
    if (!picture) return
    const at = Date.now(), view = viewOf(.5 + (x - .5) * canvas.width / sw, .5 + (y - .5) * canvas.height / sh), kept = { place, at, picture, view }
    void window.sandur?.picture?.(`sandur-ljos-${place}-${at}.jpg`, new Uint8Array(await picture.arrayBuffer())).catch(() => false)
    await hang(kept)
    await answer((await prints('readwrite')).put(kept))
  } catch { /* A full disk costs a photograph and nothing else. */ }
}

let looked = false
/** The newest photograph of a light that still burns, or nothing yet: later is told when it has come. */
export function newestLight(later: (picture: Hung) => void): Hung | undefined {
  waiting = later
  if (!looked && typeof indexedDB !== 'undefined') {
    looked = true
    void prints('readonly').then(store => answer<Print[]>(store.getAll())).then(all => {
      const last = all.sort((a, b) => b.at - a.at)[0]
      return last && hang(last)
    }).catch(() => {})
  }
  return newest && neon.isLit(newest.place) ? newest : undefined
}
