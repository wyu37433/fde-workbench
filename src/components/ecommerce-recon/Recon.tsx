'use client'
import { useState, useEffect } from 'react'
import { BarChart, Bar, Tooltip, XAxis, YAxis, ResponsiveContainer } from 'recharts'
import { api, Download, Modal, useSpace, useTask } from '../layout/Shell'
import type { Batch } from '@/lib/recon/calculator'
import type { Tables } from '@/lib/recon/mapper'
import { Database, SlidersHorizontal, Search } from 'lucide-react'
import { aliases, kinds, money } from '@/lib/recon/constants'
type Result = { answer: string; orderIds: string[] }
export default function Recon() {
  const { m, admin, refresh } = useSpace(),
    t = useTask(),
    [batch, set] = useState<Batch>(),
    [list, options] = useState<{ id: string; batchName: string; createdAt: string }[]>([]),
    [open, toggle] = useState(false),
    [map, edit] = useState(m.reconMappingJson),
    [result, answer] = useState<Result>(),
    [q, ask] = useState(''),
    [only, filter] = useState(true),
    [trace, view] = useState<{ id: string; raw: Tables }>()
  const root = 'recon/batches/',
    url = root + batch?.id
  async function load() {
    options(await api('recon/batches', m.slug))
  }
  useEffect(() => {
    t.run(load)
  }, [])
  function analyze(data?: FormData) {
    t.run(async () => {
      data?.set('columnMappingJson', JSON.stringify(map))
      set(await api<Batch>('recon/' + (data ? 'analyze' : 'seed-sample'), m.slug, data || {}))
      answer(undefined)
      await load()
    })
  }
  function lookup(question: string) {
    t.run(async () => {
      ask(question)
      answer(await api<Result>('recon/query', m.slug, { question, batchId: batch?.id }))
    })
  }
  function order(id: string) {
    return (
      <button
        className="mini"
        key={id}
        onClick={() =>
          t.run(async () =>
            view({ id, raw: await api<Tables>(url + '/trace/' + encodeURIComponent(id), m.slug) }),
          )
        }
      >
        {id}
      </button>
    )
  }
  const s = batch?.summary
  return (
    <div className="stack">
      <section className="panel stack">
        <div className="row">
          <h2>对账数据源</h2>
          <div className="flex gap-2 flex-wrap">
            <button onClick={() => toggle(true)}>
              <SlidersHorizontal />
              列映射配置
            </button>
            <button disabled={t.busy} onClick={() => analyze()} className="primary">
              <Database />
              加载 80 单样本
            </button>
          </div>
        </div>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            analyze(new FormData(e.currentTarget))
          }}
        >
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
            {kinds.map((k, i) => (
              <label key={k} className="rule bg-slate-50">
                <strong>
                  0{i + 1}　{['平台订单', '采购明细', '物流账单', '平台结算'][i]}
                </strong>
                {k}
                <input type="file" className="text-xs bg-white" name={k} accept=".csv,.xlsx" />
              </label>
            ))}
          </div>
          <p>
            上传 1–4 张 CSV 或 XLSX，按订单号归并。净利 = 退款后净回款 − 采购 −
            运费。金额默认欧元，人民币列按下方汇率换算，缺项订单不计利润。
          </p>
          <div className="flex items-end flex-wrap gap-3">
            <label>
              批次名称
              <input name="batchName" placeholder="如 12 月欧洲站" />
            </label>
            <label className="w-32">
              人民币 / 欧元
              <input name="fx" type="number" min=".1" step=".0001" defaultValue="7.8" />
            </label>
            <button className="primary" disabled={t.busy}>
              开始核算
            </button>
            <select
              aria-label="历史批次"
              className="fit md:ml-auto"
              value={batch?.id || ''}
              onChange={(e) => {
                const id = e.target.value
                t.run(async () => {
                  set(await api<Batch>(root + id, m.slug))
                  answer(undefined)
                })
              }}
            >
              <option value="" disabled>
                历史批次
              </option>
              {list.map((x) => (
                <option value={x.id} key={x.id}>
                  {x.batchName} · {new Date(x.createdAt).toLocaleString()}
                </option>
              ))}
            </select>
          </div>
        </form>
      </section>
      {batch && s && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              ['销售额', money(s.sales)],
              ['已核算净利', money(s.profit)],
              ['毛利率', s.margin + '%'],
              ['异常订单', s.anomalies + ' / ' + s.count],
            ].map(([k, v]) => (
              <div className="panel" key={k}>
                <p>{k}</p>
                <h1 className="mt-1">{v}</h1>
              </div>
            ))}
          </div>
          <div className="grid2">
            <section className="panel stack">
              <h2>SKU 红黑榜 · 净利 EUR</h2>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={batch.ranking
                      .filter((x) => x.profit !== null)
                      .slice(0, 16)
                      .map((x) => ({
                        name: x.sku + ' · ' + x.platform,
                        净利: x.profit! / 100,
                        fill: x.profit! < 0 ? '#e48768' : '#168f81',
                      }))}
                  >
                    <XAxis dataKey="name" fontSize={11} />
                    <YAxis width={50} fontSize={11} />
                    <Tooltip />
                    <Bar dataKey="净利" radius={4} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p>按 SKU 和站点汇总，{s.unknown} 单待补齐。至少 5 单且退货率达 30% 时标记整组。</p>
            </section>
            <section className="panel stack">
              <h2>数字反查</h2>
              <div className="flex gap-2 flex-wrap">
                {['亏损 SKU', '缺采购成本', '站点对比', '高退货率', '经营日报'].map((x) => (
                  <button className="mini" key={x} onClick={() => lookup(x)}>
                    {x}
                  </button>
                ))}
              </div>
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  lookup(q)
                }}
              >
                <input
                  required
                  placeholder="询问异常或输入订单号…"
                  value={q}
                  onChange={(e) => ask(e.target.value)}
                />
                <button aria-label="查询">
                  <Search />
                </button>
              </form>
              {result && (
                <>
                  <p className="whitespace-pre-wrap">{result.answer}</p>
                  <div className="scroll flex flex-wrap gap-2 max-h-36">
                    {result.orderIds.map(order)}
                  </div>
                </>
              )}
            </section>
          </div>
          <section className="panel stack">
            <div className="row">
              <h2>{only ? '异常告警' : '全量明细'} · 点击订单号溯源</h2>
              <div className="flex gap-2 flex-wrap">
                <button onClick={() => filter(!only)}>{only ? '全部订单' : '只看异常'}</button>
                <Download url={url + '/export'}>导出 Excel</Download>
                {admin && (
                  <button
                    onClick={() =>
                      t.run(async () => {
                        const rows = await api<
                          { channel: string; success: boolean; errorMessage: string }[]
                        >(url + '/push-briefing', m.slug, {})
                        t.tell(
                          rows
                            .map((r) => r.channel + ' ' + (r.success ? '已推送' : r.errorMessage))
                            .join(' / '),
                        )
                      })
                    }
                  >
                    推送日报
                  </button>
                )}
              </div>
            </div>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {['订单号', '站点', 'SKU', '净回款', '退款', '采购', '运费', '净利', '异常'].map(
                      (k) => (
                        <th key={k}>{k}</th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {(only ? batch.anomalies : batch.records).map((r) => (
                    <tr key={r.id}>
                      <td>{order(r.id)}</td>
                      <td>{r.platform}</td>
                      <td>{r.sku}</td>
                      {[r.payout, r.refund, r.cost, r.shipping, r.profit].map((v, i) => (
                        <td key={i}>{money(v)}</td>
                      ))}
                      <td className="danger">{r.flags.join(' · ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
      {trace && (
        <Modal title={'四表溯源 · ' + trace.id} close={() => view(undefined)}>
          {kinds.map((k) => (
            <div key={k} className="rule">
              <h3>{k}</h3>
              {trace.raw[k]?.length ? (
                trace.raw[k]?.map((row, i) => (
                  <pre className="whitespace-pre-wrap" key={i}>
                    {JSON.stringify(row, null, 2)}
                  </pre>
                ))
              ) : (
                <p>未找到关联行</p>
              )}
            </div>
          ))}
        </Modal>
      )}
      {open && (
        <Modal title="列映射配置" close={() => toggle(false)}>
          <p>填写自定义列标题，留空使用自动识别。payout_eur 应为扣除退款后的净回款。</p>
          {Object.entries(aliases).map(([key, names]) => (
            <label key={key}>
              {key}
              <input
                value={map[key] || ''}
                placeholder={names.join(' / ')}
                onChange={(e) => edit({ ...map, [key]: e.target.value })}
              />
            </label>
          ))}
          <button onClick={() => toggle(false)}>本次使用</button>
          {admin && (
            <button
              className="primary"
              onClick={() =>
                t.run(async () => {
                  await api('merchants/' + m.slug, m.slug, { reconMappingJson: map }, 'PATCH')
                  await refresh()
                  toggle(false)
                  t.tell('列映射已保存')
                })
              }
            >
              保存到商家
            </button>
          )}
        </Modal>
      )}
      {t.notice}
    </div>
  )
}
