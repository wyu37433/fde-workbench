import { card } from './feishu-webhook'
import { bitable } from './feishu-bitable'
import { wecom } from './wecom-webhook'
import { post, redact } from './generic-webhook'
import { groups, settings } from '../settings'
import { database, meta } from '@/db'
import { logs, Merchant } from '@/db/schema'
import { charge, Problem } from '../ai/rate-limit'
export const channels = ['feishu_webhook', 'wecom', 'feishu_bitable', 'generic'] as const
export type Channel = (typeof channels)[number]
export async function push(
  m: Merchant,
  targetId: string,
  title: string,
  body: string,
  only?: Channel[],
  fields: Record<string, string> = {},
) {
  const c = settings(m),
    enabled = channels.filter(
      (k) =>
        (!only || only.includes(k)) &&
        (k === 'feishu_bitable' ? groups[k].every((key) => !!c[key]) : !!c[groups[k][0]]),
    )
  if (only && !enabled.length) throw new Problem('请先配置并保存对应通道')
  if (enabled.length) charge('push', 40)
  return Promise.all(
    enabled.map(async (channel) => {
      let success = false,
        statusCode = 0,
        errorMessage = ''
      try {
        const result =
          channel === 'feishu_bitable'
            ? await bitable(c, { 标题: title, 内容: body, 关联ID: targetId })
            : channel === 'wecom'
              ? await post(c.WECOM_WEBHOOK_URL, wecom(title, body))
              : channel === 'feishu_webhook'
                ? await post(c.FEISHU_WEBHOOK_URL, card(title, body, c.FEISHU_WEBHOOK_SECRET))
                : await post(c.GENERIC_WEBHOOK_URL, { targetId, title, body, fields })
        statusCode = result.statusCode
        const d = result.data,
          code = d.code ?? d.errcode ?? d.StatusCode
        success =
          result.ok && (channel === 'generic' ? code == null || code === 0 || code === 200 : code === 0)
        if (!success) {
          errorMessage = redact(
            String(d.msg || d.errmsg || d.StatusMessage || '响应异常') +
              ' (' +
              (code ?? statusCode) +
              ')',
          ).slice(0, 160)
          for (const v of Object.values(c)) if (v) errorMessage = errorMessage.replaceAll(v, '***')
        }
      } catch {
        errorMessage = '连接失败，请检查网络或通道地址'
      }
      const info = { channel, statusCode, success, errorMessage }
      await (
        await database()
      )
        .insert(logs)
        .values({
          ...meta(),
          merchantId: m.id,
          targetId,
          payloadJson: JSON.stringify({ title, length: body.length }),
          ...info,
        })
      return info
    }),
  )
}
