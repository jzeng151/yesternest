import type { DatabaseSync } from 'node:sqlite'

// The shared planner and delivery code use only synchronous SQLite statements.
// Normalize BLOBs at this boundary; no node:sqlite runtime is bundled.
const backends = new WeakMap<DatabaseSync, DurableObjectStorage>()

function row(fields: Record<string, SqlStorageValue>) {
  return Object.fromEntries(
    Object.entries(fields).map(([k, v]) => [k, v instanceof ArrayBuffer ? new Uint8Array(v) : v]),
  )
}

export function database(storage: DurableObjectStorage): DatabaseSync {
  const sql = storage.sql
  const db = {
    exec(query: string) {
      sql.exec(query).toArray()
    },
    prepare(query: string) {
      const execute = (args: unknown[]) =>
        sql.exec(
          query,
          ...args.map((a) => (a instanceof Uint8Array ? Uint8Array.from(a).buffer : a)),
        )
      return {
        all(...args: unknown[]) {
          return execute(args).toArray().map(row)
        },
        get(...args: unknown[]) {
          const result = execute(args).toArray()[0]
          return result && row(result)
        },
        run(...args: unknown[]) {
          execute(args).toArray()
          return { changes: Number(sql.exec('SELECT changes() AS n').one().n) }
        },
      }
    },
  } as unknown as DatabaseSync
  backends.set(db, storage)
  return db
}

export function atomic<T>(db: DatabaseSync, fn: () => T): T {
  const backend = backends.get(db)
  if (!backend) throw Error('Unknown journal storage')
  return backend.transactionSync(fn)
}
