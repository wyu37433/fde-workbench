export const aliases = {
  order_id: ['线上订单号', '订单编号', '订单号', 'orderid', '订单ID'],
  sku: ['商家编码', '商品编号', '商品SKU'],
  platform: ['站点', '平台', '国家'],
  sales_eur: ['销售额', '订单金额', '销售额EUR'],
  payout_eur: ['实付金额', '结算金额', '回款', '到账金额'],
  cost_eur: ['采购成本', '采购金额', '成本'],
  shipping_eur: ['物流费', '运费', '运费EUR'],
  refund_eur: ['退款金额', '退款'],
  cost_cny: ['采购成本人民币', '采购成本CNY'],
  shipping_cny: ['运费人民币', '运费CNY'],
}
export type Key = keyof typeof aliases
export const kinds = ['orders_mabang', 'purchase_1688', 'logistics_bill', 'settlement_eu'] as const
export const money = (v: number | null) => (v === null ? '待补齐' : '€' + (v / 100).toFixed(2))
