'use client'
import { useEffect, useState } from 'react'
import { api, useTask, useSpace, Download } from '../layout/Shell'
import { Plus, Download as Export } from 'lucide-react'
export type KB = {
  documents: { id: string; title: string; chunkCount: number; category: string }[]
  chunks: {
    documentId: string
    id: string
    title: string
    content: string
    chunkIndex: number
    keywords: string
  }[]
}
export function Knowledge({ reload }: { reload: () => void }) {
  const { m, admin, white } = useSpace(),
    t = useTask()
  if (white && !admin) return null
  return (
    <details>
      <summary>
        <Plus className="inline" /> 新增知识规则
      </summary>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          const f = e.currentTarget,
            data = new FormData(f)
          if (!(data.get('file') as File)?.size) data.delete('file')
          t.run(async () => {
            await api('kb', m.slug, data)
            reload()
            f.reset()
            t.tell('规则已生效')
          })
        }}
      >
        <input name="title" placeholder="标题，如周末值班" />
        <select name="category">
          {['SOP', '报价', '售后', 'FAQ'].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <textarea name="content" placeholder="粘贴文本或上传文件" />
        <input type="file" name="file" accept=".txt,.md,.csv" />
        <button className="primary" disabled={t.busy}>
          {admin ? '保存到知识库' : '仅在本次体验中新增'}
        </button>
      </form>
      {t.notice}
    </details>
  )
}
type Rows = {
  tickets: {
    id: string
    customerName: string
    contact: string
    summary: string
    pushStatus: string
    status: string
    extractedFieldsJson: string
    createdAt: string
    pushResponseJson: string
  }[]
  logs: {
    id: string
    channel: string
    targetId: string
    errorMessage: string
    statusCode: number
    success: boolean
    createdAt: string
  }[]
}
export function Tickets({ version = 0, full = false }: { version?: number; full?: boolean }) {
  const { m, admin } = useSpace(),
    t = useTask(),
    [rows, set] = useState<Rows>({ tickets: [], logs: [] })
  async function load() {
    set(await api<Rows>('tickets', m.slug))
  }
  useEffect(() => {
    t.run(load)
  }, [version])
  function edit(id: string, b: object) {
    t.run(async () => {
      await api('tickets/' + id, m.slug, b, 'PATCH')
      await load()
    })
  }
  return (
    <div className="stack">
      <div className="row">
        <h3>已入库工单 · {rows.tickets.length}</h3>
        <Download url="tickets/export">
          <Export />
          CSV
        </Download>
      </div>
      <div className="stack scroll">
        {!rows.tickets.length && <p>提交后可在这里查看推送状态</p>}
        {rows.tickets.map((x) => (
          <details key={x.id} className="rule">
            <summary>
              {x.customerName || '访客'} · {x.summary.slice(0, 16)}{' '}
              <span className="badge">
                {{ success: '通道已同步', pending: '本地入库', failed: '推送失败' }[x.pushStatus]}
              </span>
            </summary>
            <p>
              {x.createdAt} · {x.summary}
            </p>
            {Object.entries(JSON.parse(x.extractedFieldsJson)).map(([k, v]) => (
              <p key={k}>
                {k}　{String(v)}
              </p>
            ))}
            {JSON.parse(x.pushResponseJson).map(
              (r: { channel: string; success: boolean; errorMessage: string }) => (
                <small key={r.channel}>
                  {r.channel} · {r.success ? '成功' : r.errorMessage}{' '}
                </small>
              ),
            )}
            {admin && (
              <div className="row mt-3">
                <select
                  className="fit"
                  value={x.status}
                  onChange={(e) => edit(x.id, { status: e.target.value })}
                >
                  <option value="new">待跟进</option>
                  <option value="contacted">已联系</option>
                  <option value="closed">已关闭</option>
                </select>
                {x.pushStatus !== 'success' && (
                  <button disabled={t.busy} onClick={() => edit(x.id, { retry: true })}>
                    重新推送
                  </button>
                )}
              </div>
            )}
          </details>
        ))}
      </div>
      {full && (
        <>
          <h2>推送审计记录</h2>
          <div className="scroll">
            <table>
              <tbody>
                {rows.logs.map((r) => (
                  <tr key={r.id}>
                    <td>{r.createdAt}</td>
                    <td>{r.targetId}</td>
                    <td>{r.channel}</td>
                    <td>{r.statusCode}</td>
                    <td>{r.success ? '成功' : r.errorMessage}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!rows.logs.length && <p>暂无外部请求</p>}
          </div>
        </>
      )}
      {t.notice}
    </div>
  )
}
