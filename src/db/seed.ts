import { readFileSync, readdirSync } from 'node:fs'
import { SqliteRemoteDatabase } from 'drizzle-orm/sqlite-proxy'
import { docs, chunks, merchants } from './schema'
import { meta } from './index'
export async function seed(db: SqliteRemoteDatabase) {
  for (const file of readdirSync('config/merchants')
    .filter((x) => x.endsWith('.json'))
    .sort()) {
    const {
      docs: items = [],
      ticketSchemaJson,
      reconMappingJson = {},
      integrationsJson = {},
      ...brand
    } = JSON.parse(readFileSync('config/merchants/' + file, 'utf8'))
    const m = {
      ...meta(),
      ...brand,
      ticketSchemaJson: JSON.stringify(ticketSchemaJson),
      reconMappingJson: JSON.stringify(reconMappingJson),
      integrationsJson: JSON.stringify(integrationsJson),
      updatedAt: new Date().toISOString(),
    }
    await db.insert(merchants).values(m)
    for (const item of items) {
      const [title, ...body] = item.split('|'),
        content = body.join('|'),
        doc = {
          ...meta(),
          owner: '',
          merchantId: m.id,
          title,
          category: title.includes('报价') ? '报价' : 'SOP',
          sourceType: 'manual',
          rawContent: content,
          chunkCount: 1,
        }
      await db.insert(docs).values(doc)
      await db
        .insert(chunks)
        .values({
          ...meta(),
          merchantId: m.id,
          documentId: doc.id,
          chunkIndex: 0,
          content,
          keywords: title,
        })
    }
  }
}
