'use client'
import { Plan } from './Plan'
import { createContext, useContext, useEffect, useState, ReactNode, FormEvent } from 'react'
import { usePathname } from 'next/navigation'
import { Layers, Settings, FileText, X } from 'lucide-react'
import type { Config } from '@/lib/settings'
export const prefix = process.env.NEXT_PUBLIC_BASE_PATH || ''
export const showcase = process.env.NEXT_PUBLIC_SHOWCASE === '1'
export const apps = ['sop-agent', 'ecommerce-recon', 'geo-studio']
export const titles = ['SOP 知识库与智能建单', '电商多表自动对账', '品牌 GEO 诊断']
type Brand = {
  slug: string
  name: string
  description: string
  logoText: string
  industry: string
  primaryColor: string
  systemPrompt: string
  configured: string[]
  ticketSchemaJson: string[]
  reconMappingJson: Config
  llmConfigured: boolean
}
type Data = { admin: boolean; white: boolean; slug: string; merchants: Brand[] }
type Workspace = Data & {
  m: Brand
  refresh: (slug?: string) => Promise<void>
  plan: (i: number) => void
}
const Context = createContext<Workspace>(null!)
export const useSpace = () => useContext(Context)
export function path(url: string, slug: string) {
  return (
    prefix +
    '/api/' +
    url +
    (url.includes('?') ? '&' : '?') +
    (slug ? 'merchant=' + encodeURIComponent(slug) : '')
  )
}
export async function request(url: string, slug: string, body?: object, method = body ? 'POST' : 'GET') {
  const token = !showcase && sessionStorage.getItem('fde.access')
  const form = body instanceof FormData
  const r = await fetch(path(url, slug), {
    method,
    headers: {
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(body && !form ? { 'Content-Type': 'application/json' } : {}),
    },
    body: form ? body : JSON.stringify(body),
  })
  if (!r.ok) throw Error((await r.json().catch(() => null))?.error || '网络请求失败')
  return r
}
export async function api<T = unknown>(...args: Parameters<typeof request>): Promise<T> {
  return (await request(...args)).json()
}
export function useTask() {
  const [busy, set] = useState(false),
    [msg, tell] = useState('')
  async function run(fn: () => Promise<unknown>) {
    set(true)
    tell('')
    try {
      await fn()
    } catch (e) {
      tell(e instanceof Error ? e.message : '操作失败')
    } finally {
      set(false)
    }
  }
  return {
    busy,
    run,
    tell,
    msg,
    notice: msg ? (
      <div role="status" className="notice" onClick={() => tell('')}>
        {msg} <X size={14} />
      </div>
    ) : null,
  }
}
export function Download({ url, children }: { url: string; children: ReactNode }) {
  const { m } = useSpace(),
    t = useTask()
  return (
    <>
      <button
        disabled={t.busy}
        onClick={() =>
          t.run(async () => {
            const r = await request(url, m.slug),
              a = document.createElement('a')
            a.href = URL.createObjectURL(await r.blob())
            a.download = r.headers.get('Content-Disposition')?.split('"')[1] || 'export'
            a.click()
            setTimeout(() => URL.revokeObjectURL(a.href), 1000)
          })
        }
      >
        {children}
      </button>
      {t.notice}
    </>
  )
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [close])
  return (
    <div
      className="veil"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <section role="dialog" aria-label={title} className="drawer stack">
        <div className="row">
          <h2>{title}</h2>
          <button aria-label="关闭" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </section>
    </div>
  )
}
export function Shell({ children }: { children: ReactNode }) {
  const route = usePathname(),
    i = apps.indexOf(route.split('/').at(-1)!),
    back = route === '/admin'
  const [data, set] = useState<Data>(),
    [slug, switchTo] = useState(''),
    [plan, show] = useState(-1),
    [error, fail] = useState('')
  async function refresh(next?: string) {
    const d = await api<Data>('merchants' + (back ? '?admin=1' : ''), '')
    const key = next || localStorage.getItem('fde.merchant') || d.slug
    const selected = d.merchants.find((m) => m.slug === key)?.slug || d.slug
    localStorage.setItem('fde.merchant', selected)
    switchTo(selected)
    set(d)
    fail('')
  }
  useEffect(() => {
    refresh().catch((e) => fail(e.message))
  }, [route])
  const m = data?.merchants.find((x) => x.slug === slug)
  if (error && !back)
    return (
      <main className="narrow panel stack">
        <h2>工作台加载失败</h2>
        <p>{error}</p>
        <button onClick={() => location.reload()}>重新加载</button>
      </main>
    )
  if (!m || !data || (back && !data.admin))
    return (
      <main className="narrow">
        {error ? (
          <form
            className="panel stack"
            onSubmit={(e: FormEvent<HTMLFormElement>) => {
              e.preventDefault()
              sessionStorage.setItem('fde.access', String(new FormData(e.currentTarget).get('key')))
              refresh().catch((e) => fail(e.message))
            }}
          >
            <h2>商家后台</h2>
            <p>{error}</p>
            <input name="key" required type="password" placeholder="管理员口令" />
            <button className="primary">登录</button>
            <a href={prefix || '/'}>返回首页</a>
          </form>
        ) : (
          '正在载入工作台…'
        )}
      </main>
    )
  const { white, merchants } = data
  return (
    <Context.Provider value={{ ...data, m, refresh, plan: show }}>
      <div style={{ '--accent': white ? m.primaryColor : '#00776d' } as React.CSSProperties}>
        <header>
          <div className="wrap bar">
            <a className="brand" href={prefix || '/'}>
              {white ? m.logoText !== m.name && <b className="badge">{m.logoText}</b> : <Layers />}
              {white ? m.name : 'FDE 工作台'}
            </a>
            <nav>
              {!white && (
                <a className={route === '/' ? 'active' : ''} href={prefix || '/'}>
                  总览
                </a>
              )}
              {['SOP 助手', '多表对账', 'GEO 工作室'].map((x, j) => (
                <a key={x} className={i === j ? 'active' : ''} href={prefix + '/apps/' + apps[j]}>
                  {x}
                </a>
              ))}
            </nav>
            <span
              className="status"
              title={m.llmConfigured ? '已配置模型 API' : '接入 API Key 即切换实时大模型'}
            >
              <i style={{ background: m.llmConfigured ? '#13aa7c' : '#f6ac17' }} />
              {m.llmConfigured ? '实时 API' : '演示模式'}
            </span>
            {showcase ? (
              <a
                className="inline"
                href="https://github.com/wyu37433/fde-workbench"
                target="_blank"
                rel="noreferrer"
              >
                GitHub ↗
              </a>
            ) : (
              <a href={prefix + '/admin'} className="inline">
                <Settings />
                商家后台
              </a>
            )}
          </div>
        </header>
        <main className="wrap" key={slug}>
          {route !== '/' && (
            <div className="row toolbar">
              <div>
                <h1>{back ? '商家配置后台' : titles[i]}</h1>
                <small>
                  {white ? m.description : m.industry} ·{' '}
                  {m.llmConfigured ? '已配置实时大模型' : '演示模式 · 接入 API Key 即切换实时大模型'}
                </small>
              </div>
              <div className="flex gap-2 flex-wrap">
                {!white && (
                  <select
                    aria-label="切换商家"
                    className="fit"
                    value={slug}
                    onChange={(e) => {
                      localStorage.setItem('fde.merchant', e.target.value)
                      switchTo(e.target.value)
                    }}
                  >
                    {merchants.map((x) => (
                      <option key={x.slug} value={x.slug}>
                        {x.name} · {x.industry}
                      </option>
                    ))}
                  </select>
                )}
                {!back && !white && (
                  <button onClick={() => show(i)}>
                    <FileText />
                    落地方案书
                  </button>
                )}
                {back && (
                  <button
                    onClick={() => {
                      sessionStorage.removeItem('fde.access')
                      location.href = prefix || '/'
                    }}
                  >
                    退出
                  </button>
                )}
              </div>
            </div>
          )}
          {showcase && route !== '/' && (
            <p className="mb-4 text-sm">
              公开体验 · 请使用虚构资料。数据按访客隔离，最多保留 24 小时，不会向企业群发送消息。
            </p>
          )}
          {children}
          {showcase && (
            <footer className="row mt-6">
              <a className="underline" href="/#fde-workflows">
                ← 返回个人作品集
              </a>
              <small>公开体验 · 仅使用虚构资料</small>
            </footer>
          )}
        </main>
        {plan >= 0 && (
          <Modal title={titles[plan]} close={() => show(-1)}>
            <Plan i={plan} title={titles[plan]} />
          </Modal>
        )}
      </div>
    </Context.Provider>
  )
}
