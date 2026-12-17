import { it, expect, vi, beforeAll, afterEach } from 'vitest'
import { route } from '@/lib/http'
import * as sop from '@/lib/sop'
import * as recon from '@/lib/recon/api'
import * as geo from '@/lib/geo/api'
import * as XLSX from 'xlsx'
import { keys } from '@/lib/settings'
beforeAll(() => {
  process.env.DATABASE_URL = 'file::memory:'
  process.env.ADMIN_ACCESS_TOKEN = 'qa'
  process.env.NEXT_PUBLIC_SITE_MODE = 'portfolio'
  process.env.NEXT_PUBLIC_DEFAULT_MERCHANT = 'demo-b2b'
  keys.forEach((k) => delete process.env[k])
})
afterEach(() => {
  vi.unstubAllGlobals()
  keys.forEach((k) => delete process.env[k])
})
function run(
  fn: Parameters<typeof route>[0],
  path: string,
  data?: object,
  admin = false,
  visitor = 'a',
) {
  const req = new Request('http://localhost/api/' + path, {
    method: data ? 'POST' : 'GET',
    headers: {
      cookie: 'fde_sid=' + visitor.repeat(36),
      ...(admin ? { authorization: 'Bearer qa' } : {}),
    },
    body: data instanceof FormData ? data : JSON.stringify(data),
  })
  return route(fn)(req)
}
it('protects config, excludes secrets, isolates workspaces', async () => {
  expect((await run(sop.create, 'merchants', { name: 'X', slug: 'x' })).status).toBe(401)
  const created = await run(
    sop.create,
    'merchants',
    { name: 'X', slug: 'x', integrationsJson: { LLM_API_KEY: 'never-return' } },
    true,
  )
  expect(created.status).toBe(200)
  expect(await (await run(sop.list, 'merchants', undefined, true)).text()).not.toContain('never-return')
  const ticket = await (
    await run(sop.saveTicket, 'tickets', { summary: '仅本会话', fields: { 姓名: '测试' } })
  ).json()
  expect(ticket.pushStatus).toBe('pending')
  for (const [q, v] of [
    ['?merchant=x', 'a'],
    ['', 'b'],
  ]) {
    expect(
      (await (await run(sop.readTickets, 'tickets' + q, undefined, false, v)).json()).tickets,
    ).toHaveLength(0)
  }
  expect(
    (await run(sop.editTicket, 'tickets/' + ticket.id + '?merchant=x', { status: 'closed' }, true))
      .status,
  ).toBe(404)
  expect((await run(sop.editTicket, 'tickets/' + ticket.id, { status: 'closed' }, true)).status).toBe(
    200,
  )
})
it('uploads Markdown, cites the new rule over SSE and cascades deletes', async () => {
  const f = new FormData()
  f.set('file', new File(['# 停车\n\n停车场位于北门。'], 'parking.md'))
  const doc = await (await run(sop.addKB, 'kb', f, true)).json()
  expect(doc.chunkCount).toBe(2)
  const s = await (
    await run(sop.chat, 'agent/chat', { sessionId: 's', message: '停车场在哪里？' })
  ).text()
  expect(s).toContain('北门')
  expect(s).toContain('event: needsHuman\ndata: false')
  expect(s).toContain('event: extractedTicket')
  const h = await (await run(sop.chat, 'agent/chat', { sessionId: 's', message: '可以打折吗？' })).text()
  expect(h).toContain('event: needsHuman\ndata: true')
  await run(sop.deleteKB, 'kb/' + doc.id, {}, true)
  expect(await (await run(sop.readKB, 'kb')).text()).not.toContain('北门')
})
it('reads mixed CSV + XLSX with saved headers, traces and exports', async () => {
  await run(sop.update, 'merchants/demo-b2b', { reconMappingJson: { order_id: '外部编号' } }, true)
  const f = new FormData()
  f.set('orders_mabang', new File(['外部编号,sku,销售额\n0002,BOX,12.34'], 'orders.csv'))
  f.set('logistics_bill', new File(['外部编号,运费\n0002,1.23'], 'shipping.csv'))
  f.set('settlement_eu', new File(['外部编号,实付金额\n0002,10.34'], 'paid.csv'))
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      ['外部编号', '采购成本'],
      ['0002', 6.11],
    ]),
    '采购',
  )
  f.set('purchase_1688', new File([XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' })], 'cost.xlsx'))
  const batch = await (await run(recon.analyze, 'recon/analyze', f)).json()
  expect(batch.summary?.profit, JSON.stringify(batch)).toBe(300)
  const url = 'recon/batches/' + batch.id
  const trace = await (await run(recon.trace, url + '/trace/0002')).json()
  expect(trace.purchase_1688[0].采购成本).toBe('6.11')
  expect((await run(recon.detail, url + '?merchant=demo-edu')).status).toBe(404)
  expect((await run(recon.detail, url, undefined, false, 'b')).status).toBe(404)
  const file = await run(recon.download, url + '/export')
  expect(XLSX.read(await file.arrayBuffer()).SheetNames).toEqual([
    '经营汇总',
    '异常告警订单',
    '全量归并毛利明细',
  ])
})
it('audit logs business errors, retries and sends a Bitable record', async () => {
  process.env.FEISHU_WEBHOOK_URL = 'https://example.invalid/hook'
  let fail = true
  const http = vi.fn(async (url: string) =>
    Response.json(
      url.includes('tenant_access_token')
        ? { code: 0, tenant_access_token: 'tmp' }
        : fail
          ? { code: 123, msg: 'denied' }
          : { code: 0 },
    ),
  )
  vi.stubGlobal('fetch', http)
  const ticket = await (await run(sop.saveTicket, 'tickets', { summary: '联调' })).json()
  expect(ticket.pushStatus).toBe('failed')
  fail = false
  const retry = await (await run(sop.editTicket, 'tickets/' + ticket.id, { retry: true }, true)).json()
  expect(retry.pushStatus).toBe('success')
  Object.assign(process.env, {
    FEISHU_APP_ID: 'a',
    FEISHU_APP_SECRET: 'b',
    FEISHU_BITABLE_APP_TOKEN: 'c',
    FEISHU_BITABLE_TABLE_ID: 'd',
  })
  const test = await (
    await run(sop.testChannel, 'integrations/test', { channel: 'feishu_bitable' }, true)
  ).json()
  expect(test.success).toBe(true)
  expect(http.mock.calls.at(-1)?.[0]).toContain('apps/c/tables/d/records')
  expect((await (await run(sop.readTickets, 'tickets', undefined, true)).json()).logs).toHaveLength(3)
})
it('uses OpenAI tool selection without sending raw order tables', async () => {
  const batch = await (await run(recon.analyze, 'recon/seed-sample', {})).json()
  process.env.LLM_API_KEY = 'fixture'
  let payload = ''
  vi.stubGlobal('fetch', async (_: unknown, opts: RequestInit) => {
    payload = String(opts.body)
    return Response.json({
      choices: [
        {
          message: {
            tool_calls: [{ type: 'function', function: { name: 'missingCostOrders', arguments: '{}' } }],
          },
        },
      ],
    })
  })
  const r = await (
    await run(recon.search, 'recon/query', { question: '成本完整性', batchId: batch.id })
  ).json()
  expect(payload).toContain('missingCostOrders')
  expect(payload).not.toContain('EU-10001')
  expect(r.orderIds).toHaveLength(3)
})
it('persists evaluation, compliance and exports', async () => {
  const data = { brandName: '样例', industry: '内训', sellingPoints: '国家级' }
  const { prompts } = await (await run(geo.prompts, 'geo/prompts', data)).json()
  const report = await (await run(geo.evaluateReport, 'geo/evaluate', { ...data, prompts })).json()
  expect(report.evaluation).toHaveLength(4)
  const r = await (await run(geo.content, 'geo/generate-content', { reportId: report.id })).json()
  expect(r.contents).toHaveLength(3)
  expect(r.risks[1][0].word).toBe('国家级')
  expect(await (await run(geo.download, 'geo/reports/' + r.id + '/export?format=md')).text()).toContain(
    '封面金句',
  )
})
it('backfills vectors and validates cited IDs when using a configured SDK', async () => {
  Object.assign(process.env, {
    LLM_API_KEY: 'fixture',
    EMBEDDING_API_KEY: 'fixture',
    EMBEDDING_MODEL: 'test',
  })
  let calls = 0
  vi.stubGlobal('fetch', async (url: string, opts: RequestInit) => {
    const body = JSON.parse(String(opts.body))
    if (String(url).endsWith('/embeddings')) {
      calls++
      return Response.json({
        data: body.input.map((text: string, index: number) => ({
          index,
          embedding: text.includes('报价') ? [1, 0] : [0, 1],
        })),
      })
    }
    const source = JSON.parse(body.messages[1].content).sources[0]
    const answer = {
      reply: '报价 3600 元',
      needsHuman: false,
      citedChunkIds: [source.id],
      extractedTicket: { 姓名: '王明', 非业务字段: '忽略' },
    }
    return Response.json({ choices: [{ message: { content: JSON.stringify(answer) } }] })
  })
  const r = await run(sop.chat, 'agent/chat', { sessionId: 'test', message: '我叫王明，标准版报价' })
  const s = await r.text()
  expect(s).toContain('event: needsHuman\ndata: false')
  expect(s).toContain('王明')
  expect(s).not.toContain('非业务字段')
  expect(calls).toBe(2)
})
it('restricts white label endpoints even with the administrator token', async () => {
  process.env.NEXT_PUBLIC_SITE_MODE = 'merchant'
  try {
    const x = await (await run(sop.list, 'merchants')).json()
    expect(x.merchants).toHaveLength(1)
    expect((await run(sop.readKB, 'kb?merchant=demo-edu', undefined, true)).status).toBe(403)
    expect((await run(sop.addKB, 'kb', { title: 'x', content: 'y' })).status).toBe(401)
  } finally {
    process.env.NEXT_PUBLIC_SITE_MODE = 'portfolio'
  }
})
