import { models } from './geo/evaluator'
import { z } from 'zod'
import { eq, and, desc, or } from 'drizzle-orm'
import { Ctx, str, dict, assert, slugSchema, csv } from './http'
import { keys, health, settings } from './settings'
import { meta, merchant } from '@/db'
import { chunks, docs, tickets, merchants, logs, Merchant } from '@/db/schema'
import { bot } from './ai/dify-coze-adapter'
import { embed, ask } from './ai/provider'
import { split } from './rag/chunker'
import { knowledge } from './agent'
import { channels, push, Channel } from './integrations'
import { charge, Problem } from './ai/rate-limit'
export { chat } from './agent'
const brand = z.object({
  name: str.max(50),
  logoText: str.max(20),
  industry: str.max(60),
  primaryColor: str.regex(/^#[a-fA-F0-9]{6}$/),
  systemPrompt: str.max(5000),
  description: z.string().max(500),
  ticketSchemaJson: z
    .array(str.max(30).regex(/^(?!__proto__$|constructor$|prototype$).+/))
    .min(1)
    .max(30),
  reconMappingJson: dict,
  integrationsJson: dict,
})
function visible(m: Merchant, admin: boolean) {
  const { integrationsJson, systemPrompt, ticketSchemaJson, reconMappingJson, ...rest } = m
  const c = settings(m)
  return {
    ...rest,
    ticketSchemaJson: JSON.parse(ticketSchemaJson),
    reconMappingJson: JSON.parse(reconMappingJson),
    ...health(c),
    ...(admin ? { systemPrompt, configured: keys.filter((k) => c[k]) } : {}),
  }
}
export async function list({ db, s, m, admin, q, guard }: Ctx) {
  if (q.has('admin')) guard()
  return {
    admin,
    ...s,
    merchants: (s.white ? [m] : await db.select().from(merchants)).map((row) => visible(row, admin)),
  }
}
function patch(m: Merchant | null, b: unknown) {
  const { ticketSchemaJson, reconMappingJson, integrationsJson, ...values } = brand.partial().parse(b)
  const conf = JSON.parse(m?.integrationsJson || '{}')
  for (const [k, v] of Object.entries(integrationsJson || {})) {
    assert(keys.includes(k), '未知配置')
    if (k.endsWith('URL') && v)
      assert(/^https:\/\//.test(v) && z.string().url().safeParse(v).success, '请输入 HTTPS 地址')
    if (v) conf[k] = v
    else delete conf[k]
  }
  return {
    ...values,
    updatedAt: new Date().toISOString(),
    ticketSchemaJson: ticketSchemaJson
      ? JSON.stringify([...new Set(ticketSchemaJson)])
      : m?.ticketSchemaJson || '["姓名","联系方式","意向"]',
    reconMappingJson: reconMappingJson ? JSON.stringify(reconMappingJson) : m?.reconMappingJson || '{}',
    integrationsJson: JSON.stringify(conf),
  }
}
export async function create({ db, s, b, guard }: Ctx) {
  guard()
  assert(!s.white, '独立部署无法新增租户')
  const slug = slugSchema.parse(b.slug),
    name = str.max(50).parse(b.name)
  assert(!(await merchant(slug)), '标识已占用')
  await db
    .insert(merchants)
    .values({
      ...meta(),
      slug,
      name,
      logoText: name.slice(0, 4),
      industry: '企业服务',
      description: '',
      primaryColor: '#087d72',
      systemPrompt: '仅依据知识库回答',
      ...patch(null, b),
    })
  return { slug }
}
export async function update({ guard, db, m, b }: Ctx) {
  guard()
  const values = patch(m, b)
  await db.update(merchants).set(values).where(eq(merchants.id, m.id))
  if (settings(m).EMBEDDING_MODEL !== settings({ ...m, ...values }).EMBEDDING_MODEL)
    await db.update(chunks).set({ embeddingJson: null }).where(eq(chunks.merchantId, m.id))
  return { ok: true }
}
export async function remove({ guard, m, s, db }: Ctx) {
  guard()
  assert(m.slug !== s.slug, '不能删除默认商家')
  await db.delete(merchants).where(eq(merchants.id, m.id))
  return { ok: true }
}
export async function readKB(ctx: Ctx) {
  const { db, mid, owner } = ctx
  const documents = await db
    .select()
    .from(docs)
    .where(and(eq(docs.merchantId, mid), or(eq(docs.owner, ''), eq(docs.owner, owner))))
    .orderBy(desc(docs.createdAt))
  return {
    documents: documents.map(({ owner, rawContent, ...rest }) => rest),
    chunks: (await knowledge(ctx)).map(({ embeddingJson, ...rest }) => rest),
  }
}
export async function addKB({ admin, guard, s, db, b, mid, owner, c }: Ctx) {
  if (!admin) {
    if (s.white) guard()
    charge('docs', 10)
  }
  const file = b.file
  if (file instanceof File) {
    assert(/\.(md|txt|csv)$/i.test(file.name) && file.size <= 250000, '请上传 250 KB 以内的文本文件')
    b.content = await file.text()
    b.title = b.title || file.name
  }
  const { title, category, content } = z
    .object({
      title: str.max(160),
      category: str.max(30).default('SOP'),
      content: str.max(admin ? 200000 : 4000),
    })
    .parse(b)
  const parts = split(content)
  assert(parts.length <= 500, '文档段落过多，请拆分')
  const doc = {
    ...meta(),
    owner: admin ? '' : owner,
    merchantId: mid,
    title,
    category,
    sourceType: file ? 'upload' : 'manual',
    rawContent: content,
    chunkCount: parts.length,
  }
  const vectors: number[][] = []
  for (let i = 0; i < parts.length; i += 10)
    vectors.push(
      ...(await embed(
        c,
        parts.slice(i, i + 10).map((p) => title + ' ' + p.content),
      )),
    )
  await db.insert(docs).values(doc)
  try {
    for (let i = 0; i < parts.length; i += 50)
      await db
        .insert(chunks)
        .values(
          parts
            .slice(i, i + 50)
            .map((p, j) => ({
              ...meta(),
              merchantId: mid,
              documentId: doc.id,
              chunkIndex: i + j,
              content: p.content,
              keywords: title + ' ' + p.heading + ' 第' + p.index + '段',
              embeddingJson: JSON.stringify(vectors[i + j] || []),
            })),
        )
  } catch (e) {
    await db.delete(docs).where(eq(docs.id, doc.id))
    throw e
  }
  return { id: doc.id, chunkCount: parts.length }
}
export async function deleteKB({ db, mid, guard, p }: Ctx) {
  guard()
  await db.delete(docs).where(and(eq(docs.id, p[1]), eq(docs.merchantId, mid)))
  return { ok: true }
}
const access = ({ mid, admin, owner }: Ctx) =>
  and(eq(tickets.merchantId, mid), admin ? undefined : eq(tickets.owner, owner))
export async function readTickets(ctx: Ctx) {
  const { db, mid, admin } = ctx
  const rows = await db.select().from(tickets).where(access(ctx)).orderBy(desc(tickets.createdAt))
  return {
    tickets: rows.map(({ owner, ...row }) => row),
    logs: admin
      ? await db
          .select()
          .from(logs)
          .where(eq(logs.merchantId, mid))
          .orderBy(desc(logs.createdAt))
          .limit(100)
      : [],
  }
}
async function deliver(ctx: Ctx, t: typeof tickets.$inferSelect, only?: Channel[]) {
  const fields = JSON.parse(t.extractedFieldsJson)
  let results: Awaited<ReturnType<typeof push>>
  try {
    results = await push(
      ctx.m,
      t.id,
      ctx.m.name + ' · 新工单',
      [
        t.summary,
        '优先级 ' + t.urgency,
        t.needsHuman ? '需人工跟进' : '',
        ...Object.entries(fields).map(([k, v]) => k + ' · ' + v),
      ]
        .filter(Boolean)
        .join('\n'),
      only,
      fields,
    )
  } catch (e) {
    if (!(e instanceof Problem)) throw e
    await ctx.db
      .update(tickets)
      .set({ pushStatus: 'failed' })
      .where(and(access(ctx), eq(tickets.id, t.id)))
    return { id: t.id, pushStatus: 'failed', reason: e.message }
  }
  const pushStatus = !results.length ? 'pending' : results.every((x) => x.success) ? 'success' : 'failed'
  await ctx.db
    .update(tickets)
    .set({ pushStatus, pushResponseJson: JSON.stringify(results) })
    .where(and(access(ctx), eq(tickets.id, t.id)))
  return { id: t.id, pushStatus, results }
}
export async function saveTicket(ctx: Ctx) {
  const { db, b, mid, owner } = ctx
  const { fields, ...rest } = z
    .object({
      fields: dict.default({}),
      summary: str.max(2000),
      urgency: z.enum(['low', 'medium', 'high']).default('medium'),
      needsHuman: z.boolean().default(false),
      conversationSnippet: z.string().max(10000).default(''),
    })
    .parse(b)
  const t = {
    ...meta(),
    owner,
    merchantId: mid,
    customerName: fields['姓名'] || '',
    contact: fields['联系方式'] || '',
    ...rest,
    extractedFieldsJson: JSON.stringify(fields),
    status: 'new',
    pushStatus: 'pending',
    pushResponseJson: '[]',
  }
  await db.insert(tickets).values(t)
  return deliver(ctx, t)
}
export async function editTicket(ctx: Ctx) {
  const { db, b, p, guard } = ctx
  guard()
  const filter = and(access(ctx), eq(tickets.id, p[1])),
    [t] = await db.select().from(tickets).where(filter)
  assert(t, '没有该工单', 404)
  if (b.retry === true) {
    assert(t.pushStatus !== 'success', '工单已经同步')
    const failed = z
      .array(z.object({ channel: z.enum(channels), success: z.boolean() }))
      .parse(JSON.parse(t.pushResponseJson))
      .filter((x) => !x.success)
      .map((x) => x.channel)
    return deliver(ctx, t, failed.length ? failed : undefined)
  }
  await db
    .update(tickets)
    .set({ status: z.enum(['new', 'contacted', 'closed']).parse(b.status) })
    .where(filter)
  return { ok: true }
}
export async function exportTickets(ctx: Ctx) {
  const { tickets } = await readTickets(ctx)
  return csv(
    [
      ['时间', '姓名', '联系方式', '摘要', '状态', '推送', '字段'],
      ...tickets.map((t) => [
        t.createdAt,
        t.customerName,
        t.contact,
        t.summary,
        t.status,
        t.pushStatus,
        t.extractedFieldsJson,
      ]),
    ],
    'tickets',
  )
}
export async function testChannel({ guard, c, b, m }: Ctx) {
  guard()
  const k = str.parse(b.channel)
  if (k === 'dify' || k === 'coze') await bot(c, k, '请回复 OK', 'test')
  else if (k === 'llm') {
    assert(c.LLM_API_KEY, '请先保存密钥')
    await ask(c, '回复 OK', 'test')
  } else if (k === 'embedding') assert((await embed(c, ['test'])).length, '请配置模型和密钥')
  else if (Object.hasOwn(models(c), k)) {
    const config = models(c)[k as keyof ReturnType<typeof models>].config
    assert(config.LLM_API_KEY && config.LLM_BASE_URL && config.LLM_MODEL, '请先完整配置模型')
    await ask(config, '回复 OK', 'test')
  } else
    return (
      await push(m, 'test', '通道测试', '收到此消息说明通道连接成功', [z.enum(channels).parse(k)])
    )[0]
  return { success: true, statusCode: 200 }
}
