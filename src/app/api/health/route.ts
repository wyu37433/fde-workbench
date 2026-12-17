import { merchant } from '@/db'
import { settings, site, health } from '@/lib/settings'
import { z } from 'zod'
export async function GET(req: Request) {
  const s = site(),
    slug = s.white ? s.slug : new URL(req.url).searchParams.get('merchant') || s.slug
  const m = await merchant(slug)
  if (!m) return Response.json({ error: '商家不存在' }, { status: 404 })
  return Response.json(
    z
      .object({
        mode: z.enum(['demo', 'production']),
        llmConfigured: z.boolean(),
        feishuConfigured: z.boolean(),
        wecomConfigured: z.boolean(),
        bitableConfigured: z.boolean(),
        genericConfigured: z.boolean(),
      })
      .parse(health(settings(m))),
  )
}
