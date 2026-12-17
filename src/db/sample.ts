import { Tables } from '@/lib/recon/mapper'
export function sample() {
  const tables: Required<Tables> = {
    orders_mabang: [],
    purchase_1688: [],
    logistics_bill: [],
    settlement_eu: [],
  }
  for (let i = 1; i <= 80; i++) {
    const order_id = 'EU-' + String(10000 + i),
      sku =
        i <= 20 ? 'FR-LINEN' : i <= 25 ? 'REMOTE-XL' : ['BAG-02', 'CUP-04', 'LIGHT-11', 'PEN-07'][i % 4],
      sales = 30 + (i % 7),
      refund = i <= 7 || i === 55 ? sales : 0
    tables.orders_mabang.push({
      order_id,
      sku,
      platform: i <= 20 ? '法国' : i % 2 ? '德国' : '西班牙',
      sales_eur: String(sales),
    })
    if (![33, 41, 62].includes(i)) tables.purchase_1688.push({ order_id, cost_eur: '12.35' })
    tables.logistics_bill.push({
      order_id,
      shipping_eur: sku === 'REMOTE-XL' ? '42.30' : '5.10',
      区域: sku === 'REMOTE-XL' ? '偏远' : '常规',
    })
    tables.settlement_eu.push({
      order_id,
      payout_eur: String(sales - refund),
      refund_eur: String(refund),
    })
  }
  return tables
}
