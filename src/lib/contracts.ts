import { z } from 'zod'
const text = z.string(),
  num = z.number().finite(),
  flag = z.boolean(),
  strings = text.array(),
  cents = num.int().nullable()
const id = text.min(1),
  base = { id, createdAt: text },
  owned = { ...base, merchantId: id }
const ok = z.object({ ok: z.literal(true) })
const channel = z.object({ channel: text, statusCode: num.int(), success: flag, errorMessage: text })
const merchant = z.object({
  ...base,
  updatedAt: text,
  slug: id,
  name: text,
  industry: text,
  logoText: text,
  primaryColor: text,
  description: text,
  systemPrompt: text.optional(),
  configured: strings.optional(),
  ticketSchemaJson: strings,
  reconMappingJson: z.record(text),
  mode: z.enum(['demo', 'production']),
  llmConfigured: flag,
  feishuConfigured: flag,
  wecomConfigured: flag,
  bitableConfigured: flag,
  genericConfigured: flag,
})
const ticket = z.object({
  ...owned,
  customerName: text,
  contact: text,
  summary: text,
  urgency: z.enum(['low', 'medium', 'high']),
  needsHuman: flag,
  extractedFieldsJson: text,
  conversationSnippet: text,
  status: z.enum(['new', 'contacted', 'closed']),
  pushStatus: z.enum(['pending', 'success', 'failed']),
  pushResponseJson: text,
})
const saved = ticket
  .pick({ id: true, pushStatus: true })
  .extend({ reason: text.optional(), results: channel.array().optional() })
const row = z.object({
  id,
  sku: text,
  platform: text,
  payout: cents,
  sales: cents,
  refund: num.int(),
  cost: cents,
  shipping: cents,
  profit: cents,
  flags: strings,
})
const batch = z.object({
  id,
  batchName: text,
  summary: z.object({
    count: num,
    sales: num.int(),
    profit: num.int(),
    margin: num,
    unknown: num,
    anomalies: num,
    fx: num,
  }),
  records: row.array(),
  anomalies: row.array(),
  ranking: z.array(
    z.object({ sku: text, platform: text, rate: num, count: num, profit: cents, ids: strings }),
  ),
})
const prompts = z.object({ prompts: strings.min(6).max(8) })
const report = prompts.extend({
  id,
  brandName: text,
  industry: text,
  sellingPoints: text,
  competitors: strings,
  evaluation: z.array(
    z.object({
      name: text,
      real: flag,
      rows: z.array(z.object({ text, mention: flag, first: flag, sentiment: text })),
      mentionRate: num,
      firstRate: num,
      competitors: z.array(z.object({ name: text, rate: num })),
      gaps: num.array(),
      error: text,
    }),
  ),
  contents: strings,
  risks: z.object({ word: text, replacement: text, count: num }).array().array(),
})
// Strip undeclared properties at the network boundary, including any future private DB columns.
export function contract([section, action, record, sub]: string[], method: string) {
  if (section === 'merchants')
    return action
      ? ok
      : method === 'GET'
        ? z.object({ admin: flag, white: flag, slug: id, merchants: merchant.array() })
        : z.object({ slug: id })
  if (section === 'kb')
    return action
      ? ok
      : method === 'GET'
        ? z.object({
            documents: z
              .object({ ...owned, title: text, category: text, sourceType: text, chunkCount: num })
              .array(),
            chunks: z
              .object({
                id,
                content: text,
                keywords: text,
                documentId: id,
                title: text,
                category: text,
                chunkIndex: num,
              })
              .array(),
          })
        : z.object({ id, chunkCount: num })
  if (section === 'tickets')
    return action
      ? ok.or(saved)
      : method === 'GET'
        ? z.object({
            tickets: ticket.array(),
            logs: channel.extend({ ...owned, targetId: text, payloadJson: text }).array(),
          })
        : saved
  if (section === 'integrations') return channel.or(z.object({ success: flag, statusCode: num }))
  if (section === 'recon') {
    if (action === 'query') return z.object({ tool: text, answer: text, orderIds: strings })
    if (sub === 'trace') return z.record(z.record(text).array())
    if (sub === 'push-briefing') return channel.array()
    if (action === 'batches' && !record) return z.object({ ...base, batchName: text }).array()
    return batch
  }
  if (section === 'geo') {
    if (action === 'prompts') return prompts
    if (sub === 'push') return channel
    if (action === 'reports' && !record) return z.object({ ...base, brandName: text }).array()
    return report
  }
  throw Error('Missing response contract')
}
