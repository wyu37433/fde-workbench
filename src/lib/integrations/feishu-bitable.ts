import { Config } from '../settings'
import { post } from './generic-webhook'
export async function bitable(c: Config, fields: Record<string, string>) {
  const base = 'https://open.feishu.cn/open-apis/'
  const auth = await post(base + 'auth/v3/tenant_access_token/internal', {
    app_id: c.FEISHU_APP_ID,
    app_secret: c.FEISHU_APP_SECRET,
  })
  if (!auth.ok || !auth.data.tenant_access_token) return { ...auth, ok: false }
  return post(
    base +
      'bitable/v1/apps/' +
      encodeURIComponent(c.FEISHU_BITABLE_APP_TOKEN) +
      '/tables/' +
      encodeURIComponent(c.FEISHU_BITABLE_TABLE_ID) +
      '/records',
    { fields },
    auth.data.tenant_access_token,
  )
}
