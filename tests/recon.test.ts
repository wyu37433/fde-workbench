import { it, expect } from 'vitest'
import { calculate, cents, query } from '@/lib/recon/calculator'
import { sample } from '@/db/sample'
it('80 orders, four exceptions, exact cents and refund accounting', () => {
  const b = calculate(sample())
  expect(b.records).toHaveLength(80)
  expect(b.records[0].profit).toBe(-1745)
  expect(b.ranking.find((x) => x.platform === '法国')?.rate).toBe(35)
  expect(new Set(b.anomalies.flatMap((x) => x.flags)).size).toBe(4)
  expect(query({ ...b, id: 'x', batchName: 'x' }, 'missingCostOrders').orderIds).toHaveLength(3)
  expect(cents('1,234.56')).toBe(123456)
})
it('sums fee rows and keeps incomplete profits unknown', () => {
  const b = calculate(
    {
      orders_mabang: [
        { 单号: '01', 实付金额: '0.30', 采购成本: '0.1', 运费: '0.1' },
        { 单号: '02', 运费: '0' },
      ],
    },
    { order_id: '单号' },
  )
  expect(b.records.map((r) => r.profit)).toEqual([10, null])
})
