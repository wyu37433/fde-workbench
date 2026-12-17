import { contract } from './contracts'
import { database, merchant, meta } from '@/db'
import { z } from 'zod'
import { settings, site } from './settings'
import { Problem, charge, scope } from './ai/rate-limit'
import { timingSafeEqual, createHash } from 'crypto'
import { NextResponse } from 'next/server'
export const str = z.string().trim().min(1)
export const slugSchema = str.max(64).regex(/^[a-z0-9][a-z0-9-]*$/)
export const dict = z.record(z.string().max(2000))
export function assert(ok: unknown, message: string, status = 400): asserts ok {
  if (!ok) throw new Problem(message, status)
}
function authorized(r: Request) {
  if (process.env.NEXT_PUBLIC_SHOWCASE === '1') return false
  const secret = process.env.ADMIN_ACCESS_TOKEN
  if (secret) {
    const hash = (s: string) => createHash('sha256').update(s).digest()
    return timingSafeEqual(hash(r.headers.get('authorization') || ''), hash('Bearer ' + secret))
  }
  return (
    process.env.NODE_ENV === 'development' &&
    /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(r.headers.get('host') || '') &&
    /^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)?$/.test(r.headers.get('x-forwarded-for') || '')
  )
}
async function context(req: Request) {
  const url = new URL(req.url),
    q = url.searchParams,
    p = url.pathname
      .replace(/^.*?\/api\//, '')
      .split('/')
      .map(decodeURIComponent)
  const admin = authorized(req),
    guard = () => {
      if (!admin) charge('auth', 30)
      assert(admin, '请使用后台口令登录。部署环境必须先设置 ADMIN_ACCESS_TOKEN', 401)
    }
  const owner =
    req.headers.get('cookie')?.match(/(?:^|;\s*)fde_sid=([a-f0-9-]{36})(?:;|$)/)?.[1] || meta().id
  if (req.method !== 'GET') {
    const origin = req.headers.get('origin')
    assert(!origin || new URL(origin).host === req.headers.get('host'), '请求来源不符', 403)
    charge('write', 300)
    if (process.env.NEXT_PUBLIC_SHOWCASE === '1') {
      charge('demo', 90)
      if (p[0] === 'recon' && ['analyze', 'seed-sample'].includes(p[1])) charge('demo-batches', 15)
    }
  }
  if (req.method !== 'GET' && req.body)
    assert(
      req.headers.get('content-type')?.match(/^(application\/json|multipart\/form-data|text\/plain)/),
      '内容类型错误',
    )
  assert(Number(req.headers.get('content-length') || 0) < 12000000, '请求不能超过 12 MB', 413)
  const form = req.headers.get('content-type')?.includes('multipart/form-data')
    ? await req.formData()
    : null
  const b = z
    .record(z.unknown())
    .parse(form ? Object.fromEntries(form) : req.body ? await req.json() : {})
  const s = site(),
    slug = slugSchema.parse(
      (p[0] === 'merchants' ? p[1] : undefined) ?? b.merchantSlug ?? q.get('merchant') ?? s.slug,
    )
  assert(!s.white || slug === s.slug, '该商家不可用', 403)
  const db = await database(),
    m = await merchant(slug)
  assert(m, '商家不存在', 404)
  return { req, q, p, admin, guard, owner, b, form, s, db, m, c: settings(m), mid: m.id }
}
export type Ctx = Awaited<ReturnType<typeof context>>
export function route(handler: (ctx: Ctx) => Promise<unknown>) {
  return async (req: Request) =>
    scope.run(
      process.env.TRUST_PROXY !== '0'
        ? req.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() || 'unknown'
        : 'local',
      async () => {
        try {
          const ctx = await context(req)
          const out = await handler(ctx)
          const res =
            out instanceof Response ? out : NextResponse.json(contract(ctx.p, req.method).parse(out))
          res.headers.set('Cache-Control', 'private, no-store')
          res.headers.append(
            'Set-Cookie',
            'fde_sid=' +
              ctx.owner +
              '; HttpOnly; SameSite=Lax; Path=' +
              (process.env.NEXT_PUBLIC_BASE_PATH || '/') +
              '; Max-Age=2592000' +
              (req.url.startsWith('https:') ? '; Secure' : ''),
          )
          return res
        } catch (e) {
          const [error, status] =
            e instanceof Problem
              ? [e.message, e.status]
              : e instanceof z.ZodError
                ? ['参数或响应格式错误 · ' + e.issues[0].path.join('.') + ' ' + e.issues[0].message, 400]
                : e instanceof SyntaxError
                  ? ['JSON 格式错误', 400]
                  : ['服务调用失败，请检查数据和连接配置', 502]
          return Response.json({ error }, { status })
        }
      },
    )
}
export function file(data: string | Uint8Array, name: string, type: string) {
  return new Response(typeof data === 'string' ? data : new Uint8Array(data), {
    headers: { 'Content-Type': type, 'Content-Disposition': 'attachment; filename="' + name + '"' },
  })
}
export function csv(rows: unknown[][], name: string) {
  return file(
    '\uFEFF' +
      rows
        .map((r) =>
          r
            .map((v) => {
              const s = String(v ?? '')
              return '"' + (/^[\s]*[=+@-]/.test(s) ? "'" : '') + s.replaceAll('"', '""') + '"'
            })
            .join(','),
        )
        .join('\r\n'),
    name + '.csv',
    'text/csv; charset=utf-8',
  )
}
