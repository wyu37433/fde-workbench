import { Config } from '../settings'
import { charge, Problem } from './rate-limit'
import { z } from 'zod'
export async function bot(c: Config, type: 'dify' | 'coze', query: string, user: string) {
  const dify = type === 'dify',
    token = dify ? c.DIFY_API_KEY : c.COZE_API_TOKEN,
    base = (dify ? c.DIFY_API_BASE_URL : c.COZE_API_BASE_URL || 'https://api.coze.cn').replace(/\/$/, '')
  if (!token || !base || (!dify && !c.COZE_BOT_ID)) throw new Problem('请先在后台配置编排平台')
  charge()
  async function call(path: string, data?: object) {
    const r = await fetch(base + path, {
      method: data ? 'POST' : 'GET',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(30000),
      body: JSON.stringify(data),
      redirect: 'error',
    })
    if (!r.ok) throw new Problem('编排平台 HTTP ' + r.status, 502)
    return r.json()
  }
  if (dify)
    return z
      .string()
      .min(1)
      .parse(
        (await call('/chat-messages', { inputs: {}, query, response_mode: 'blocking', user })).answer,
      )
  const { data } = await call('/v3/chat', {
    bot_id: c.COZE_BOT_ID,
    user_id: user,
    stream: false,
    auto_save_history: true,
    additional_messages: [{ role: 'user', content: query, content_type: 'text' }],
  })
  if (!data?.id) throw new Problem('Coze 创建会话失败', 502)
  const q =
    '?conversation_id=' +
    encodeURIComponent(data.conversation_id) +
    '&chat_id=' +
    encodeURIComponent(data.id)
  for (let i = 0; i < 25; i++) {
    await new Promise((r) => setTimeout(r, 900))
    const status = (await call('/v3/chat/retrieve' + q)).data?.status
    if (status === 'completed')
      return z
        .string()
        .min(1)
        .parse(
          (await call('/v3/chat/message/list' + q)).data?.find(
            (x: { type: string }) => x.type === 'answer',
          )?.content,
        )
    if (status === 'failed') break
  }
  throw new Problem('Coze 响应失败或超时', 502)
}
