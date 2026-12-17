'use client'
import { useState, useEffect } from 'react'
import { api, useSpace, Download, useTask, Modal } from '../layout/Shell'
import type { Report } from '@/lib/geo/api'
import { scan, suggestions } from '@/lib/geo/compliance'
import { Copy, ArrowRight } from 'lucide-react'
const platforms = ['知乎', '小红书', '官网 FAQ']
export default function Studio() {
  const { m, admin, white } = useSpace(),
    t = useTask()
  const [brandName, name] = useState(m.name),
    [industry, sector] = useState(m.industry),
    [sellingPoints, sell] = useState(white ? m.description : '提供线上咨询、分步交付与远程培训'),
    [others, compare] = useState(white ? '' : '星澜服务，青屿科技'),
    [prompts, set] = useState<string[]>([]),
    [report, save] = useState<Report>(),
    [tab, pick] = useState(0),
    [modal, view] = useState(''),
    [list, items] = useState<{ id: string; brandName: string; createdAt: string }[]>([]),
    [draft, edit] = useState<string[]>([]),
    [editing, mode] = useState(false)
  const input = {
    brandName,
    industry,
    sellingPoints,
    competitors: others
      .split(/[,，、]/)
      .map((s) => s.trim())
      .filter(Boolean),
  }
  const root = 'geo/reports/',
    url = root + report?.id
  async function load() {
    items(await api('geo/reports', m.slug))
  }
  useEffect(() => {
    t.run(load)
  }, [])
  function show(r: Report) {
    save(r)
    set(r.prompts)
    edit(r.contents)
    name(r.brandName)
    sector(r.industry)
    sell(r.sellingPoints)
    compare(r.competitors.join('，'))
    mode(false)
    pick(0)
  }
  const live = report?.evaluation.filter((x) => x.real) || []
  const scores = (live.length ? live : report?.evaluation || []).filter((x) => !x.error)
  const risks = scan(draft[tab] || '')
  return (
    <div className="stack">
      <section className="panel stack">
        <div className="row">
          <h2>01　品牌与买家提问</h2>
          <select
            className="fit"
            aria-label="历史报告"
            value={report?.id || ''}
            onChange={(e) => {
              const id = e.target.value
              t.run(async () => show(await api<Report>(root + id, m.slug)))
            }}
          >
            <option value="" disabled>
              历史报告
            </option>
            {list.map((x) => (
              <option key={x.id} value={x.id}>
                {x.brandName} · {new Date(x.createdAt).toLocaleString()}
              </option>
            ))}
          </select>
        </div>
        <form
          className="stack"
          onChange={() => {
            save(undefined)
            set([])
            edit([])
          }}
          onSubmit={(e) => {
            e.preventDefault()
            t.run(async () => {
              set((await api<{ prompts: string[] }>('geo/prompts', m.slug, input)).prompts)
              save(undefined)
              edit([])
            })
          }}
        >
          <div className="grid3">
            <label>
              品牌名称
              <input required value={brandName} onChange={(e) => name(e.target.value)} />
            </label>
            <label>
              行业
              <input required value={industry} onChange={(e) => sector(e.target.value)} />
            </label>
            <label>
              竞品 · 逗号分隔
              <input value={others} onChange={(e) => compare(e.target.value)} />
            </label>
          </div>
          <label>
            核心卖点 · 仅填写可核实的事实
            <textarea required value={sellingPoints} onChange={(e) => sell(e.target.value)} />
          </label>
          <button className="primary self-start" disabled={t.busy}>
            生成买家提问 <ArrowRight />
          </button>
        </form>
        {prompts.length > 0 && (
          <>
            <div className="grid2">
              {prompts.map((q, i) => (
                <label key={i}>
                  Q{i + 1}
                  <input
                    value={q}
                    onChange={(e) => {
                      set(prompts.map((x, j) => (i === j ? e.target.value : x)))
                      save(undefined)
                      edit([])
                    }}
                  />
                </label>
              ))}
            </div>
            <button
              disabled={t.busy}
              className="primary self-start"
              onClick={() =>
                t.run(async () => {
                  show(await api<Report>('geo/evaluate', m.slug, { ...input, prompts }))
                  await load()
                })
              }
            >
              运行多模型评测
            </button>
          </>
        )}
      </section>
      {report && (
        <>
          <section className="panel stack">
            <h2>02　品牌可见度矩阵</h2>
            <p>
              点击结果查看回答。首位率按目标品牌在候选名单中的首次出现顺序统计，情感由相邻词估算。模拟数据仅用于演示。
            </p>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>模型</th>
                    <th>提及率</th>
                    <th>首位率</th>
                    {prompts.map((q, i) => (
                      <th title={q} key={i}>
                        Q{i + 1}
                      </th>
                    ))}
                    <th>竞品提及率</th>
                  </tr>
                </thead>
                <tbody>
                  {report.evaluation.map((x) => (
                    <tr key={x.name}>
                      <td>
                        {x.name}{' '}
                        <span className="badge">
                          {x.real ? (x.error ? '实测失败' : '实测') : '基准模拟'}
                        </span>
                      </td>
                      {x.error ? (
                        <td colSpan={12} className="danger">
                          {x.error}
                        </td>
                      ) : (
                        <>
                          <td>{x.mentionRate}%</td>
                          <td>{x.firstRate}%</td>
                          {x.rows.map((r, i) => (
                            <td key={i}>
                              <button
                                className={'mini ' + (r.mention ? 'selected' : '')}
                                onClick={() =>
                                  view(
                                    x.name +
                                      ' · ' +
                                      (x.real ? '实测' : '基准模拟') +
                                      '\n\n' +
                                      prompts[i] +
                                      '\n\n' +
                                      r.text,
                                  )
                                }
                              >
                                {r.sentiment}
                              </button>
                            </td>
                          ))}
                          <td>{x.competitors.map((y) => y.name + ' ' + y.rate + '%').join(' / ')}</td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <h3>优先补充的内容 · {live.length ? '仅实测' : '基准模拟'}</h3>
            {!scores.length && <p>本次实测未成功，请检查密钥和配额后重试。</p>}
            {prompts
              .map((q, i) => ({ q, n: scores.filter((x) => x.gaps.includes(i)).length }))
              .filter((x) => x.n > 0)
              .sort((a, b) => b.n - a.n)
              .slice(0, 3)
              .map((x, i) => (
                <p key={i}>
                  {x.n} 个模型未提及　{x.q}
                </p>
              ))}
            <button
              className="primary self-start"
              disabled={t.busy}
              onClick={() =>
                t.run(async () =>
                  show(await api<Report>('geo/generate-content', m.slug, { reportId: report.id })),
                )
              }
            >
              生成三平台稿件
            </button>
          </section>
          {draft.length > 0 && (
            <section className="panel stack">
              <div className="row">
                <h2>03　内容与风险检查</h2>
                <button
                  onClick={() =>
                    t.run(async () => {
                      await navigator.clipboard.writeText(draft[tab])
                      t.tell('已复制')
                    })
                  }
                >
                  <Copy />
                  复制稿件
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {platforms.map((x, i) => (
                  <button className={i === tab ? 'selected' : ''} onClick={() => pick(i)} key={x}>
                    {x}
                  </button>
                ))}
              </div>
              {editing ? (
                <textarea
                  className="h-80"
                  value={draft[tab]}
                  onChange={(e) => edit(draft.map((v, i) => (tab === i ? e.target.value : v)))}
                />
              ) : (
                <article className="rule whitespace-pre-wrap leading-7">
                  {draft[tab]
                    .split(new RegExp('(【事实锚点】|' + Object.keys(suggestions).join('|') + ')', 'g'))
                    .map((x, i) =>
                      x === '【事实锚点】' ? (
                        <strong key={i} className="badge">
                          {x}
                        </strong>
                      ) : Object.hasOwn(suggestions, x) ? (
                        <mark key={i}>{x}</mark>
                      ) : (
                        x
                      ),
                    )}
                </article>
              )}
              <p>
                {risks.length
                  ? '关注以下用词，点击替换后保存'
                  : '未命中内置风险词。发布前请人工核对事实、资质和表述。'}
              </p>
              <div className="flex flex-wrap gap-2">
                {risks.map((x) => (
                  <button
                    className="danger"
                    key={x.word}
                    onClick={() =>
                      edit(draft.map((v, i) => (i === tab ? v.replaceAll(x.word, x.replacement) : v)))
                    }
                  >
                    {x.word} → {x.replacement}
                  </button>
                ))}
              </div>
              <div className="row">
                <button onClick={() => mode(!editing)}>{editing ? '预览' : '编辑稿件'}</button>
                <button
                  disabled={t.busy}
                  onClick={() =>
                    t.run(async () => {
                      const r = await api<Report>('geo/generate-content', m.slug, {
                        reportId: report.id,
                        contents: draft,
                      })
                      save(r)
                      edit(r.contents)
                      mode(false)
                      t.tell('已保存')
                    })
                  }
                >
                  保存全部修改
                </button>
              </div>
            </section>
          )}
          <div className="flex flex-wrap gap-2">
            {JSON.stringify(draft) !== JSON.stringify(report.contents) ? (
              <p>有未保存的修改，保存后即可导出。</p>
            ) : (
              <>
                <Download url={url + '/export?format=md'}>导出 Markdown</Download>
                <Download url={url + '/export?format=csv'}>导出排期 CSV</Download>
                {admin && (
                  <button
                    onClick={() =>
                      t.run(async () => {
                        const r = await api<{ success: boolean; errorMessage: string }>(
                          url + '/push',
                          m.slug,
                          {},
                        )
                        t.tell(r.success ? '已推送至飞书多维表格' : r.errorMessage)
                      })
                    }
                  >
                    推送到飞书多维表格
                  </button>
                )}
              </>
            )}
          </div>
        </>
      )}
      {modal && (
        <Modal title="评测回答" close={() => view('')}>
          <p className="whitespace-pre-wrap">{modal}</p>
        </Modal>
      )}
      {t.busy && <div className="notice">正在处理，请稍候…</div>}
      {t.notice}
    </div>
  )
}
