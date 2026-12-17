import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/sqlite-proxy'
import { getTableColumns, getTableName, eq } from 'drizzle-orm'
import { dirname } from 'node:path'
import { mkdirSync } from 'node:fs'
import { tables, merchants } from './schema'
import { seed } from './seed'

async function connect() {
  const url =
    process.env.NEXT_PUBLIC_SHOWCASE === '1'
      ? 'file::memory:'
      : process.env.DATABASE_URL || 'file:./data/fde.db'
  type Run = (sql: string, args: unknown[], read: boolean) => Promise<unknown[][]>
  let run: Run
  if (/^postgres(ql)?:/.test(url)) {
    const client = (await import('postgres')).default(url, { max: 5 })
    run = async (sql, args) => {
      let i = 0
      return (await client
        .unsafe(
          sql.replace(/\?/g, () => '$' + ++i),
          args as string[],
        )
        .values()) as unknown[][]
    }
  } else if (url.startsWith('libsql:')) {
    const client = (await import('@libsql/client')).createClient({
      url,
      authToken: process.env.LIBSQL_AUTH_TOKEN,
    })
    run = async (sql, args) =>
      (await client.execute({ sql, args: args as string[] })).rows.map((r) => Array.from(r))
  } else {
    if (!url.startsWith('file:')) throw Error('DATABASE_URL')
    const path = url.slice(5)
    mkdirSync(dirname(path), { recursive: true })
    const client = new Database(path)
    client.pragma('journal_mode=WAL')
    client.pragma('foreign_keys=ON')
    if (process.env.NEXT_PUBLIC_SHOWCASE === '1') {
      // A separate in-memory database bounds the lifetime of public demo data.
      client.pragma('max_page_count=32768')
      const cleanup = setInterval(() => {
        const before = new Date(Date.now() - 23 * 3600_000).toISOString()
        for (const table of ['kb_documents', 'tickets', 'geo_reports', 'recon_batches']) {
          client.prepare('DELETE FROM ' + table + ' WHERE owner <> ? AND createdAt < ?').run('', before)
        }
      }, 3600_000)
      cleanup.unref()
    }
    run = async (sql, args, read) => {
      const stmt = client.prepare(sql)
      if (read) return stmt.raw().all(...args) as unknown[][]
      stmt.run(...args)
      return []
    }
  }
  const db = drizzle(async (sql, args, method) => {
    const rows = await run(sql, args, method !== 'run')
    return { rows: method === 'get' ? (rows[0] as unknown[]) : rows }
  })
  for (const table of tables) {
    const name = getTableName(table)
    const fields = Object.values(getTableColumns(table)).map(
      (c) =>
        '"' +
        c.name +
        '" ' +
        c.getSQLType() +
        (c.primary ? ' PRIMARY KEY' : '') +
        (c.notNull ? ' NOT NULL' : '') +
        (c.isUnique ? ' UNIQUE' : '') +
        (c.name === 'merchantId'
          ? ' REFERENCES merchants(id) ON DELETE CASCADE'
          : c.name === 'documentId'
            ? ' REFERENCES kb_documents(id) ON DELETE CASCADE'
            : ''),
    )
    await run('CREATE TABLE IF NOT EXISTS ' + name + ' (' + fields.join(',') + ')', [], false)
    if (table !== merchants)
      await run(
        'CREATE INDEX IF NOT EXISTS idx_' + name + ' ON ' + name + ' ("merchantId","createdAt")',
        [],
        false,
      )
  }
  if (!(await db.select().from(merchants).limit(1)).length) await seed(db)
  return db
}
const state = globalThis as typeof globalThis & { fde?: ReturnType<typeof connect> }
export function database() {
  return (state.fde ??= connect().catch((e) => {
    delete state.fde
    throw e
  }))
}
export const meta = () => ({ id: crypto.randomUUID() as string, createdAt: new Date().toISOString() })
export async function merchant(slug: string) {
  return (await (await database()).select().from(merchants).where(eq(merchants.slug, slug)))[0]
}
