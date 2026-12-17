import { kinds, mapRow, Row, Tables } from './mapper'
import { assert } from '../http'
export function cents(raw: string) {
  const s = raw.replace(/[€¥￥\s]/g, '')
  assert(
    /^-?(?:\d+|\d{1,3}(?:,\d{3})+)(\.\d{1,2})?$/.test(s),
    '金额应为最多两位小数的数字 · ' + raw.slice(0, 30),
  )
  const [whole, part = ''] = s.replace(/[-,]/g, '').split('.')
  const value = Number(whole) * 100 + Number(part.padEnd(2, '0'))
  assert(value <= 1e11, '单笔金额超出范围')
  return s.startsWith('-') ? -value : value
}
const pct = (n: number, d: number) => (d ? Math.round((n * 10000) / d) / 100 : 0)
const sum = (ns: number[]) =>
  ns.reduce((a, b) => {
    assert(Number.isSafeInteger(a + b), '金额汇总超出精度范围')
    return a + b
  }, 0)
export function calculate(tables: Tables, mapping: Row = {}, fx = 7.8) {
  const groups = new Map<string, Tables>()
  for (const k of kinds)
    for (const row of tables[k] || []) {
      const id = mapRow(row, mapping).order_id
      assert(id && id.length < 150, '缺少有效订单号，请核对列映射')
      const g = groups.get(id) || {}
      ;(g[k] ??= []).push(row)
      groups.set(id, g)
    }
  const records = Array.from(groups, ([id, raw]) => {
    const rows = kinds.flatMap((k) => (raw[k] || []).map((r) => ({ ...mapRow(r, mapping), kind: k })))
    function amount(
      key: 'cost' | 'shipping' | 'payout' | 'sales' | 'refund',
      kind: (typeof kinds)[number],
    ) {
      const values = rows
        .map((r) => {
          const eur = r[`${key}_eur` as const],
            cny = key === 'cost' ? r.cost_cny : key === 'shipping' ? r.shipping_cny : undefined
          return {
            kind: r.kind,
            value:
              eur !== undefined ? cents(eur) : cny !== undefined ? Math.round(cents(cny) / fx) : null,
          }
        })
        .filter((r) => r.value !== null)
      const preferred = values.filter((r) => r.kind === kind)
      return values.length ? sum((preferred.length ? preferred : values).map((r) => r.value!)) : null
    }
    const sku = rows.find((r) => r.sku)?.sku || '未标注',
      platform = rows.find((r) => r.platform)?.platform || '未知'
    assert(
      new Set(rows.map((r) => r.sku).filter(Boolean)).size <= 1,
      '同一订单包含多个 SKU，请先按子订单号拆分 · ' + id,
    )
    const payout = amount('payout', 'settlement_eu'),
      refund = amount('refund', 'settlement_eu') ?? 0,
      cost = amount('cost', 'purchase_1688'),
      shipping = amount('shipping', 'logistics_bill')
    const sales = amount('sales', 'orders_mabang') ?? (payout === null ? null : payout + refund)
    assert(refund >= 0, '退款请使用正数 · ' + id)
    const net = payout ?? (sales === null ? null : sales - refund)
    const profit = net === null || cost === null || shipping === null ? null : net - cost - shipping
    const flags: string[] = []
    if (cost === null) flags.push('缺采购成本')
    if (shipping === null) flags.push('缺运费')
    if (net === null) flags.push('缺收入')
    if (profit !== null && profit < 0 && refund > 0) flags.push('退款净亏损')
    if (profit !== null && profit < 0 && !refund && shipping! > (sales || 0) * 0.4)
      flags.push('运费异常负毛利')
    return { id, sku, platform, payout: net, sales, refund, cost, shipping, profit, flags }
  })
  const index = new Map<string, typeof records>()
  for (const r of records) {
    const key = JSON.stringify([r.platform, r.sku])
    if (!index.has(key)) index.set(key, [])
    index.get(key)!.push(r)
  }
  const ranking = Array.from(index.values(), (rs) => {
    const rate = pct(rs.filter((r) => r.refund > 0).length, rs.length)
    if (rate >= 30 && rs.length >= 5) rs.forEach((r) => r.flags.push('高退货率 SKU'))
    const known = rs.filter((r) => r.profit !== null)
    return {
      sku: rs[0].sku,
      platform: rs[0].platform,
      rate,
      count: rs.length,
      profit: known.length ? sum(known.map((r) => r.profit!)) : null,
      ids: rs.map((r) => r.id),
    }
  }).sort((a, b) => (a.profit ?? Infinity) - (b.profit ?? Infinity))
  const known = records.filter((r) => r.profit !== null),
    profit = sum(known.map((r) => r.profit!)),
    sales = sum(records.map((r) => r.sales || 0)),
    anomalies = records.filter((r) => r.flags.length)
  return {
    summary: {
      count: records.length,
      sales,
      profit,
      margin: pct(profit, sum(known.map((r) => r.sales!))),
      unknown: records.length - known.length,
      anomalies: anomalies.length,
      fx,
    },
    records,
    anomalies,
    ranking,
  }
}
export type Batch = ReturnType<typeof calculate> & { id: string; batchName: string }
import { money } from './constants'
export const tools = [
  'topLossSkus',
  'missingCostOrders',
  'platformComparison',
  'highRefundSkus',
  'dailyBriefing',
  'orderDetail',
] as const
export function query(b: Batch, tool: (typeof tools)[number], orderId = '') {
  const { summary: s, records: r, ranking } = b
  let ids: string[] = [],
    answer = ''
  if (tool === 'dailyBriefing') {
    ids = b.anomalies.map((x) => x.id)
    answer =
      '共 ' +
      s.count +
      ' 单，销售额 ' +
      money(s.sales) +
      '，已核算净利 ' +
      money(s.profit) +
      '，毛利率 ' +
      s.margin +
      '%。异常 ' +
      s.anomalies +
      ' 单，其中 ' +
      s.unknown +
      ' 单数据不完整，未计入利润。' +
      [...new Set(b.anomalies.flatMap((x) => x.flags))]
        .map((f) => f + ' ' + r.filter((x) => x.flags.includes(f)).length + ' 单')
        .join('，')
  } else if (tool === 'orderDetail') {
    const x = r.find((x) => x.id === orderId)
    if (x) {
      ids = [x.id]
      answer =
        x.sku +
        ' · 净回款 ' +
        money(x.payout) +
        ' − 采购 ' +
        money(x.cost) +
        ' − 运费 ' +
        money(x.shipping) +
        ' = 净利 ' +
        money(x.profit)
    }
  } else if (tool === 'missingCostOrders') {
    ids = r.filter((x) => x.cost === null).map((x) => x.id)
    answer = '缺采购成本 ' + ids.length + ' 单，补齐采购明细后重新核算。'
  } else if (tool === 'platformComparison') {
    ids = r.map((x) => x.id)
    answer = [...new Set(r.map((x) => x.platform))]
      .map((p) => {
        const rows = r.filter((x) => x.platform === p)
        return p + ' · ' + rows.length + ' 单，已核算净利 ' + money(sum(rows.map((x) => x.profit ?? 0)))
      })
      .join('\n')
  } else {
    const loss = tool === 'topLossSkus'
    const list = ranking
      .filter((x) => (loss ? x.profit !== null && x.profit < 0 : x.rate >= 30 && x.count >= 5))
      .slice(0, 10)
    ids = list.flatMap((x) => x.ids)
    answer = list
      .map(
        (x) =>
          x.platform +
          ' · ' +
          x.sku +
          ' ｜ ' +
          (loss ? '净利 ' + money(x.profit) : '退货率 ' + x.rate + '%'),
      )
      .join('\n')
  }
  return { tool, answer: answer || '本批次没有符合条件的记录。', orderIds: ids }
}
