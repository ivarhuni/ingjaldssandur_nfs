/** The browser's own store, or none: where storage is refused even the getter throws, before any try of whoever takes it as a default. */
export const ownStorage=():Storage|undefined=>{try {return globalThis.localStorage} catch {return undefined}}
