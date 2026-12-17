import { eq, desc, and } from 'drizzle-orm'
import * as XLSX from 'xlsx'
import { z } from 'zod'
import { Ctx, assert, file, dict, str } from '../http'
import { batches } from '@/db/schema'
import { meta } from '@/db'
import { sample } from '@/db/sample'
import { Tables, kinds, mapRow, parseFiles } from './mapper'
import { calculate, Batch, query, tools } from './calculator'
import { push } from '../integrations'
import { model } from '../ai/provider'
const access = ({ admin, mid, owner }: Ctx) =>
  and(eq(batches.merchantId, mid), admin ? undefined : eq(batches.owner, owner))
export async function analyze({ db, mid, m, owner, form, b, p }: Ctx) {
  const seed = p[1] === 'seed-sample'
  const mapping = dict.parse(
    b.columnMappingJson ? JSON.parse(str.parse(b.columnMappingJson)) : JSON.parse(m.reconMappingJson),
  )
  assert(seed || form, '请提交表单')
  const tables = seed ? sample() : await parseFiles(form!, mapping),
    fx = z.coerce
      .number()
      .min(0.1)
      .max(1000)
      .parse(b.fx || 7.8)
  const result = calculate(tables, mapping, fx),
    batchName = seed ? '跨境四表样本' : str.max(100).parse(b.batchName || '上传批次')
  const row = {
    ...meta(),
    owner,
    merchantId: mid,
    batchName,
    summaryJson: JSON.stringify(result.summary),
    recordsJson: JSON.stringify(result.records),
    anomaliesJson: JSON.stringify(result.anomalies),
    rawTablesSummaryJson: JSON.stringify({ tables, mapping, ranking: result.ranking }),
  }
  await db.insert(batches).values(row)
  return { id: row.id, batchName, ...result }
}
export async function list(ctx: Ctx) {
  return ctx.db
    .select({ id: batches.id, batchName: batches.batchName, createdAt: batches.createdAt })
    .from(batches)
    .where(access(ctx))
    .orderBy(desc(batches.createdAt))
}
async function read(ctx: Ctx) {
  const id = str.parse(ctx.p[2] || ctx.b.batchId)
  const [r] = await ctx.db
    .select()
    .from(batches)
    .where(and(access(ctx), eq(batches.id, id)))
  assert(r, '未找到批次', 404)
  const { tables, mapping, ranking } = JSON.parse(r.rawTablesSummaryJson)
  const batch: Batch = {
    id,
    batchName: r.batchName,
    summary: JSON.parse(r.summaryJson),
    records: JSON.parse(r.recordsJson),
    anomalies: JSON.parse(r.anomaliesJson),
    ranking,
  }
  return { tables: tables as Tables, mapping, batch }
}
export async function detail(ctx: Ctx) {
  return (await read(ctx)).batch
}
export async function trace(ctx: Ctx) {
  const { tables, mapping, batch } = await read(ctx),
    id = ctx.p[4]
  assert(
    batch.records.some((x) => x.id === id),
    '订单不存在',
    404,
  )
  return Object.fromEntries(
    kinds.map((k) => [k, (tables[k] || []).filter((row) => mapRow(row, mapping).order_id === id)]),
  )
}
export async function brief(ctx: Ctx) {
  ctx.guard()
  const b = await detail(ctx)
  return push(ctx.m, b.id, '经营异常日报 · ' + b.batchName, query(b, 'dailyBriefing').answer, [
    'feishu_webhook',
    'wecom',
  ])
}
export async function search(ctx: Ctx) {
  const { c } = ctx,
    b = await detail(ctx),
    q = str.max(500).parse(ctx.b.question)
  let id =
    b.records.find((r) => q === r.id)?.id ||
    b.records.filter((r) => q.includes(r.id)).sort((a, b) => b.id.length - a.id.length)[0]?.id ||
    ''
  let tool: (typeof tools)[number] = id
    ? 'orderDetail'
    : /采购|缺/.test(q)
      ? 'missingCostOrders'
      : /退款|退货/.test(q)
        ? 'highRefundSkus'
        : /亏|损/.test(q)
          ? 'topLossSkus'
          : /站点|平台|对比/.test(q)
            ? 'platformComparison'
            : 'dailyBriefing'
  if (c.LLM_API_KEY) {
    const response = await model(c).chat.completions.create({
      model: c.LLM_MODEL || 'deepseek-flash',
      messages: [
        { role: 'system', content: '仅选择查询工具，不得自行计算。' },
        { role: 'user', content: q },
      ],
      tools: tools.map((name) => ({
        type: 'function',
        function: {
          name,
          parameters: {
            type: 'object',
            properties: name === 'orderDetail' ? { orderId: { type: 'string' } } : {},
            required: name === 'orderDetail' ? ['orderId'] : [],
          },
        },
      })),
      tool_choice: 'required',
    })
    const call = response.choices[0].message.tool_calls?.[0]
    assert(call?.type === 'function', '模型未选择查询工具', 502)
    tool = z.enum(tools).parse(call.function.name)
    id =
      z.object({ orderId: z.string().optional() }).parse(JSON.parse(call.function.arguments)).orderId ||
      id
  }
  return query(b, tool, id)
}
export async function download(ctx: Ctx) {
  const { summary: s, records, anomalies } = await detail(ctx),
    book = XLSX.utils.book_new()
  function sheet(name: string, rows: unknown[][]) {
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), name)
  }
  sheet('经营汇总', [
    ['订单量', '销售额 EUR', '已核算净利 EUR', '毛利率 %', '异常单', '未核算', '人民币/欧元'],
    [s.count, s.sales / 100, s.profit / 100, s.margin, s.anomalies, s.unknown, s.fx],
  ])
  for (const [i, rows] of [anomalies, records].entries())
    sheet(i ? '全量归并毛利明细' : '异常告警订单', [
      ['订单号', 'SKU', '站点', '销售额', '净回款', '退款', '采购', '运费', '净利', '异常'],
      ...rows.map((r) => [
        r.id,
        r.sku,
        r.platform,
        ...[r.sales, r.payout, r.refund, r.cost, r.shipping, r.profit].map((x) =>
          x === null ? null : x / 100,
        ),
        r.flags.join('、'),
      ]),
    ])
  return file(
    XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }),
    'recon.xlsx',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  )
}
