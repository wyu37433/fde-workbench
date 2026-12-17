'use client'
import { useState, useEffect } from 'react'
import { useSpace, api, useTask } from '@/components/layout/Shell'
import { Knowledge, KB, Tickets } from '@/components/sop-agent/Shared'
import { groups, Config } from '@/lib/settings'
export default function Admin() {
  const { m, white, refresh, slug } = useSpace(),
    t = useTask()
  const [tab, pick] = useState(0),
    [kb, set] = useState<KB>(),
    [draft, edit] = useState<Config>({})
  async function load() {
    set(await api<KB>('kb', m.slug))
  }
  useEffect(() => {
    document.title = '商家后台'
    t.run(load)
  }, [m.slug])
  async function save(data: object) {
    await api('merchants/' + m.slug, m.slug, data, 'PATCH')
    await refresh()
    t.tell('设置已保存')
  }
  return (
    <div className="stack">
      <div className="flex flex-wrap gap-2">
        {['品牌与白标设置', '知识库管理', '外部通道与 API', '工单与推送日志'].map((x, i) => (
          <button className={tab === i ? 'selected' : ''} key={x} onClick={() => pick(i)}>
            {x}
          </button>
        ))}
      </div>
      {tab === 0 && (
        <div className={white ? 'max-w-3xl w-full mx-auto' : 'grid2'}>
          <form
            className="panel stack"
            onSubmit={(e) => {
              e.preventDefault()
              const data = Object.fromEntries(new FormData(e.currentTarget))
              t.run(() =>
                save({
                  ...data,
                  ticketSchemaJson: String(data.ticketSchemaJson)
                    .split(/[，,]/)
                    .map((x) => x.trim()),
                  reconMappingJson: JSON.parse(String(data.reconMappingJson)),
                }),
              )
            }}
          >
            <h2>商家信息 · {m.slug}</h2>
            <div className="grid2">
              <label>
                商家名称
                <input name="name" defaultValue={m.name} />
              </label>
              <label>
                Logo 文字
                <input name="logoText" defaultValue={m.logoText} />
              </label>
              <label>
                行业
                <input name="industry" defaultValue={m.industry} />
              </label>
              <label>
                品牌主色
                <input name="primaryColor" type="color" className="h-10" defaultValue={m.primaryColor} />
              </label>
            </div>
            <label>
              业务简介
              <input name="description" defaultValue={m.description} />
            </label>
            <label>
              助手人设与禁止承诺条款
              <textarea name="systemPrompt" defaultValue={m.systemPrompt} />
            </label>
            <label>
              工单字段 · 逗号分隔
              <input name="ticketSchemaJson" defaultValue={m.ticketSchemaJson.join('，')} />
            </label>
            <label>
              对账列映射 · 标准字段对应原表头
              <textarea
                name="reconMappingJson"
                defaultValue={JSON.stringify(m.reconMappingJson, null, 2)}
              />
            </label>
            <button disabled={t.busy} className="primary">
              保存设置
            </button>
          </form>
          {!white && (
            <form
              className="panel stack self-start"
              onSubmit={(e) => {
                e.preventDefault()
                const b = Object.fromEntries(new FormData(e.currentTarget))
                t.run(async () => {
                  await api('merchants', m.slug, b)
                  await refresh(String(b.slug))
                })
              }}
            >
              <h2>新增商家</h2>
              <input name="name" required placeholder="商家名称" />
              <input
                required
                name="slug"
                pattern="[a-z0-9][a-z0-9\-]*"
                placeholder="唯一标识，例如 changsha"
              />
              <button disabled={t.busy}>创建并切换</button>
              {m.slug !== slug && (
                <button
                  type="button"
                  className="danger"
                  onClick={() => {
                    if (prompt('将永久删除该租户的所有数据，请输入 ' + m.slug) === m.slug)
                      t.run(async () => {
                        await api('merchants/' + m.slug, m.slug, undefined, 'DELETE')
                        await refresh(slug)
                      })
                  }}
                >
                  删除当前商家及全部数据
                </button>
              )}
            </form>
          )}
        </div>
      )}
      {tab === 1 && (
        <section className="panel stack">
          <Knowledge reload={load} />
          {kb?.documents.map((d) => (
            <details className="rule" key={d.id}>
              <summary>
                {d.title} · {d.category} · {d.chunkCount} 个片段
              </summary>
              {kb.chunks
                .filter((x) => x.documentId === d.id)
                .map((x) => (
                  <p key={x.id}>{x.content}</p>
                ))}
              <button
                className="danger mt-3"
                onClick={() =>
                  confirm('确认删除文档？') &&
                  t.run(async () => {
                    await api('kb/' + d.id, m.slug, undefined, 'DELETE')
                    await load()
                  })
                }
              >
                删除文档
              </button>
            </details>
          ))}
        </section>
      )}
      {tab === 2 && (
        <>
          <p>
            密钥仅保存在服务端。留空保留已有配置，输入 -
            恢复环境变量。测试按钮使用已保存的配置，会向对应平台发送消息。
          </p>
          <div className="grid2">
            {Object.entries(groups).map(([k, keys], i) => (
              <section className="panel stack" key={k}>
                <h2>
                  {
                    [
                      '主模型',
                      '向量检索',
                      '飞书群机器人',
                      '飞书多维表格',
                      '企业微信群',
                      '通用 Webhook',
                      'Dify',
                      'Coze',
                      'GEO · DeepSeek',
                      'GEO · 豆包',
                      'GEO · Kimi',
                      'GEO · 通义',
                    ][i]
                  }
                </h2>
                {keys.map((key) => (
                  <label key={key}>
                    {key}
                    <input
                      type="password"
                      autoComplete="new-password"
                      value={draft[key] || ''}
                      onChange={(e) => edit({ ...draft, [key]: e.target.value })}
                      placeholder={m.configured?.includes(key) ? '已配置 · 输入新值覆盖' : '未填写'}
                    />
                  </label>
                ))}
                <div className="row mt-auto">
                  <button
                    className="primary"
                    disabled={t.busy}
                    onClick={() =>
                      t.run(async () => {
                        await save({
                          integrationsJson: Object.fromEntries(
                            keys
                              .filter((x) => draft[x])
                              .map((x) => [x, draft[x] === '-' ? '' : draft[x]]),
                          ),
                        })
                        edit(
                          Object.fromEntries(Object.entries(draft).filter(([x]) => !keys.includes(x))),
                        )
                      })
                    }
                  >
                    保存配置
                  </button>
                  <button
                    disabled={t.busy}
                    onClick={() =>
                      t.run(async () => {
                        const r = await api<{
                          success: boolean
                          statusCode: number
                          errorMessage: string
                        }>('integrations/test', m.slug, { channel: k })
                        t.tell(
                          'HTTP ' + r.statusCode + ' · ' + (r.success ? '测试成功' : r.errorMessage),
                        )
                      })
                    }
                  >
                    发送测试消息
                  </button>
                </div>
              </section>
            ))}
          </div>
        </>
      )}
      {tab === 3 && (
        <section className="panel">
          <Tickets full />
        </section>
      )}
      {t.notice}
    </div>
  )
}
