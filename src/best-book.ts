import { write } from './party/album'

export type Store = Pick<Storage, 'getItem' | 'setItem'> & Partial<Pick<Storage, 'removeItem'>>

// Rows that only ever get better, in a storage key of their own. A build from
// before a key neither reads it nor drops it, as it would a field it does not
// know in the profile. What is in the storage is read again before every
// write, so a second window that is open loses nothing either.
export class BestBook<Row extends object> {
  private readonly rows = new Map<string, Row>()
  private unwritten = false

  constructor(private readonly key: string,
    private readonly valid: (id: string, row: unknown) => boolean,
    private readonly better: (row: Row, than: Row) => boolean,
    private readonly store: () => Store = () => localStorage) { this.load() }

  get(id: string): Readonly<Row> | undefined { return this.rows.get(id) }

  /** The ids whose row got better. Nothing is written when none did. */
  put(rows: readonly (readonly [id: string, row: Row])[]): string[] {
    this.load()
    const fresh = rows.filter(([id, row]) => this.take(id, row)).map(([id]) => id)
    if (fresh.length || this.unwritten) this.save()
    return fresh
  }

  private take(id: string, row: unknown) {
    if (!this.valid(id, row)) return false
    const old = this.rows.get(id)
    if (old && !this.better(row as Row, old)) return false
    this.rows.set(id, row as Row)
    return true
  }

  private load() {
    try {
      const saved: unknown = JSON.parse(this.store().getItem(this.key) ?? 'null')
      if (saved && typeof saved === 'object' && !Array.isArray(saved)) for (const [id, row] of Object.entries(saved)) this.take(id, row)
    } catch { /* A damaged book or no storage: what this sitting knows stays. */ }
  }

  private save() {
    this.unwritten = true
    try {
      write(this.store(), this.key, JSON.stringify(Object.fromEntries(this.rows)))
      this.unwritten = false
    } catch { /* No room. The next result tries again. */ }
  }
}
