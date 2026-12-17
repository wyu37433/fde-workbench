import { it, expect } from 'vitest'
import { GET } from '@/app/api/health/route'
import { database } from '@/db'
import { merchants, chunks } from '@/db/schema'
it('seeds isolated merchants and returns only flags', async () => {
  process.env.DATABASE_URL = 'file::memory:'
  process.env.LLM_API_KEY = 'test-only'
  const r = await GET(new Request('http://localhost/api/health'))
  expect(await r.json()).toEqual({
    mode: 'production',
    llmConfigured: true,
    feishuConfigured: false,
    wecomConfigured: false,
    bitableConfigured: false,
    genericConfigured: false,
  })
  const db = await database()
  expect(await db.select().from(merchants)).toHaveLength(3)
  expect(await db.select().from(chunks)).toHaveLength(9)
})
