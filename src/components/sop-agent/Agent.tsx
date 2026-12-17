'use client'
import { useEffect, useState, useRef } from 'react'
import { api, request, useSpace, useTask } from '../layout/Shell'
import { Knowledge, Tickets, KB } from './Shared'
import { BookOpen, MessagesSquare, ClipboardList, Send } from 'lucide-react'
type Citation = { id: string; title: string; score: number }
type Message = { role: 'user' | 'assistant'; content: string; refs?: Citation[] }
export default function Agent() {
  const { m } = useSpace(),
    t = useTask()
  const [kb, set] = useState<KB>({ documents: [], chunks: [] }),
    [version, bump] = useState(0),
    [manual, flag] = useState(false),
    [provider, pick] = useState('default'),
    [fields, fill] = useState<Record<string, string>>({}),
    [input, type] = useState(''),
    [history, update] = useState<Message[]>([]),
    [summary, write] = useState(''),
    [urgency, level] = useState('medium')
  const box = useRef<HTMLDivElement>(null),
    session = useRef('')
  const refs = history.at(-1)?.refs || []
  function load() {
    t.run(async () => set(await api<KB>('kb', m.slug)))
  }
  useEffect(load, [])
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight
  }, [history])
  function send(message: string) {
    if (!message.trim() || t.busy) return
    session.current ||= crypto.randomUUID()
    const next: Message[] = [...history, { role: 'user', content: message }]
    type('')
    update(next)
    t.run(async () => {
      const r = await request('agent/chat', m.slug, {
        message,
        history: history.slice(-20),
        sessionId: session.current,
        providerOverride: provider,
      })
      const reader = r.body!.pipeThrough(new TextDecoderStream()).getReader()
      let buf = '',
        content = '',
        refs: Citation[] = []
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buf += value
        const events = buf.split('\n\n')
        buf = events.pop()!
        for (const line of events) {
          const [name, data] = line.split('\ndata: '),
            v = JSON.parse(data)
          if (name === 'event: citations') refs = v
          if (name === 'event: delta') content += v
          if (name === 'event: extractedTicket') fill((old) => ({ ...old, ...v }))
          if (name === 'event: needsHuman') {
            flag(v)
            level(v ? 'high' : 'medium')
          }
        }
        update([...next, { role: 'assistant', content, refs }])
      }
      write(
        next
          .filter((x) => x.role === 'user')
          .map((x) => x.content)
          .join(' / ')
          .slice(-1500),
      )
    })
  }
  const quick = [
    m.slug === 'demo-edu'
      ? '企业内训怎么收费？'
      : m.slug === 'demo-ecommerce'
        ? '批发采购价格？'
        : m.slug === 'demo-b2b'
          ? '20人团队标准版多少钱？'
          : '请问怎么收费？',
    '我叫陈晨，想预约试用，电话13800000001',
    '可以打五折吗？',
  ]
  return (
    <div className="stack">
      <div className="desk">
        <section className="panel stack">
          <h2 className="inline">
            <BookOpen />
            知识库 <span className="badge">{kb.chunks.length} 个片段</span>
          </h2>
          <Knowledge reload={load} />
          <div className="scroll stack">
            {kb.chunks.map((x) => {
              const hit = refs.find((h) => h.id === x.id)
              return (
                <div key={x.id} id={x.id} className={'rule ' + (hit ? 'selected' : '')}>
                  <div className="row">
                    <h3>{x.title}</h3>
                    {hit && <span className="badge">匹配 {hit.score}%</span>}
                  </div>
                  {x.keywords !== x.title && <small>{x.keywords}</small>}
                  <p>{x.content}</p>
                </div>
              )
            })}
          </div>
        </section>
        <section className="panel stack">
          <div className="row">
            <h2 className="inline">
              <MessagesSquare />
              客户会话
            </h2>
            <select className="fit" value={provider} onChange={(e) => pick(e.target.value)}>
              <option value="default">内置助手</option>
              <option value="dify">Dify</option>
              <option value="coze">Coze</option>
            </select>
          </div>
          <div className="chat scroll stack" ref={box}>
            <div className="bubble">
              您好，我是{m.name}的服务助手。想了解报价、交付周期，还是需要人工跟进？
            </div>
            {history.map((x, i) => (
              <div className={'bubble ' + (x.role === 'user' ? 'mine' : '')} key={i}>
                {x.content}
                {x.refs?.map((h) => (
                  <div key={h.id}>
                    <button
                      className="mini mt-2"
                      onClick={() =>
                        document
                          .getElementById(h.id)
                          ?.scrollIntoView({ block: 'center', behavior: 'smooth' })
                      }
                    >
                      <BookOpen />
                      {h.title}
                    </button>
                  </div>
                ))}
              </div>
            ))}
            {t.busy && <small>处理中…</small>}
          </div>
          <div className="flex gap-2 flex-wrap">
            {['咨询报价', '留电建单', '议价转人工'].map((x, i) => (
              <button className="mini" key={x} disabled={t.busy} onClick={() => send(quick[i])}>
                {x}
              </button>
            ))}
          </div>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              send(input)
            }}
          >
            <input
              placeholder="输入客户问题…"
              maxLength={2000}
              value={input}
              onChange={(e) => type(e.target.value)}
            />
            <button aria-label="发送" className="primary shrink-0" disabled={t.busy}>
              <Send />
            </button>
          </form>
          <button
            className="mini self-start"
            disabled={t.busy}
            onClick={() => {
              update([])
              fill({})
              write('')
              flag(false)
              level('medium')
              session.current = ''
            }}
          >
            新会话
          </button>
        </section>
        <section className="panel stack">
          <div className="row">
            <h2 className="inline">
              <ClipboardList />
              工单信息
            </h2>
            {manual && <span className="badge danger">需人工跟进</span>}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {m.ticketSchemaJson.map((k) => (
              <label key={k}>
                {k}
                <input
                  value={fields[k] || ''}
                  onChange={(e) => fill({ ...fields, [k]: e.target.value })}
                  placeholder="待填入"
                />
              </label>
            ))}
          </div>
          <label>
            需求摘要
            <textarea value={summary} onChange={(e) => write(e.target.value)} />
          </label>
          <label>
            优先级
            <select value={urgency} onChange={(e) => level(e.target.value)}>
              <option value="low">低</option>
              <option value="medium">常规</option>
              <option value="high">高</option>
            </select>
          </label>
          <button
            className="primary"
            disabled={!summary.trim() || t.busy}
            onClick={() =>
              t.run(async () => {
                const r = await api<{ pushStatus: string }>('tickets', m.slug, {
                  summary,
                  fields,
                  urgency,
                  needsHuman: manual,
                  conversationSnippet: history
                    .map((x) => x.content)
                    .join('\n')
                    .slice(-10000),
                })
                bump((v) => v + 1)
                write('')
                t.tell(
                  r.pushStatus === 'pending'
                    ? '已本地入库，尚未配置推送通道'
                    : r.pushStatus === 'failed'
                      ? '已入库，部分通道推送失败'
                      : '已入库并同步',
                )
              })
            }
          >
            入库并推送飞书 / 企微
          </button>
          <hr />
          <Tickets version={version} />
        </section>
      </div>
      <details className="panel">
        <summary>工作流与系统对接 · 30 分钟配置指引</summary>
        <p>
          客户提问 → 知识库检索 → 内置模型 / Dify / Coze → 核对引用与工单 → SQLite → 飞书多维表格 / 企微
          / ERP
        </p>
        <p>
          前 10 分钟上传业务规则，再用 10 分钟在后台填写通道及表格凭据，最后 10
          分钟发送测试消息并核查日志。
        </p>
      </details>
      {t.notice}
    </div>
  )
}
