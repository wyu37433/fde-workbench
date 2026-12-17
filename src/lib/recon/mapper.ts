import * as XLSX from 'xlsx'
import { assert } from '../http'
import { aliases, Key, kinds } from './constants'
export { kinds } from './constants'
export type Row = Record<string, string>
export type Tables = Partial<Record<(typeof kinds)[number], Row[]>>
export function mapRow(row: Row, mapping: Row) {
  const norm = (s: string) => s.toLowerCase().replace(/[\s_()（）-]/g, '')
  const result: Partial<Record<Key, string>> = {}
  for (const key of Object.keys(aliases) as Key[]) {
    const col = [mapping[key], key, ...aliases[key]]
      .filter(Boolean)
      .map((name) => Object.keys(row).find((c) => norm(c) === norm(name)))
      .find(Boolean)
    if (col && String(row[col]).trim() !== '') result[key] = String(row[col]).trim()
  }
  return result
}
export async function parseFiles(form: FormData, mapping: Row) {
  const tables: Tables = {}
  for (const [name, file] of form) {
    if (!(file instanceof File) || !file.size) continue
    assert(/\.(xlsx|csv)$/i.test(file.name) && file.size < 4000000, '请上传 4 MB 内的 CSV 或 XLSX')
    if (process.env.NEXT_PUBLIC_SHOWCASE === '1') assert(file.size <= 512000, '在线体验每张表限 500 KB')
    const bytes = Buffer.from(await file.arrayBuffer())
    if (/xlsx$/i.test(file.name)) {
      let size = 0
      for (let i = 0; i < bytes.length - 46; i++)
        if (bytes.readUInt32LE(i) === 0x02014b50) size += bytes.readUInt32LE(i + 24)
      assert(
        size > 0 && size < (process.env.NEXT_PUBLIC_SHOWCASE === '1' ? 5000000 : 32000000),
        '工作簿解压后过大或文件格式错误',
      )
    }
    const book = XLSX.read(bytes, {
      type: 'buffer',
      raw: true,
      codepage: 65001,
      sheetRows: 5002,
      sheets: 0,
      cellFormula: false,
    })
    const sheet = book.Sheets[book.SheetNames[0]]
    assert(sheet?.['!ref'] && XLSX.utils.decode_range(sheet['!ref']).e.c < 100, '表格为空或超过 100 列')
    const rows = XLSX.utils
      .sheet_to_json<Row>(sheet, { raw: true, defval: '', blankrows: false })
      .map((row) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, String(v)])))
    assert(rows.length && rows.length <= 5000, '每张表应为 1–5000 行')
    if (process.env.NEXT_PUBLIC_SHOWCASE === '1') assert(rows.length <= 500, '在线体验每张表限 500 行')
    const sample = mapRow(rows[0], mapping)
    const kind =
      kinds.find((k) => k === name) ||
      kinds.find((k) => file.name.includes(k)) ||
      (sample.sku
        ? 'orders_mabang'
        : sample.cost_eur || sample.cost_cny
          ? 'purchase_1688'
          : sample.shipping_eur || sample.shipping_cny
            ? 'logistics_bill'
            : 'settlement_eu')
    assert(!tables[kind], '表格类型重复，请使用对应上传位')
    tables[kind] = rows
  }
  assert(Object.keys(tables).length, '请至少上传一张表')
  return tables
}
