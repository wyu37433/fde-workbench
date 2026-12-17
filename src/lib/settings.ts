import type { Merchant } from '@/db/schema'
export const groups = {
  llm: ['LLM_API_KEY', 'LLM_BASE_URL', 'LLM_MODEL'],
  embedding: ['EMBEDDING_API_KEY', 'EMBEDDING_MODEL', 'EMBEDDING_BASE_URL'],
  feishu_webhook: ['FEISHU_WEBHOOK_URL', 'FEISHU_WEBHOOK_SECRET'],
  feishu_bitable: [
    'FEISHU_APP_ID',
    'FEISHU_APP_SECRET',
    'FEISHU_BITABLE_APP_TOKEN',
    'FEISHU_BITABLE_TABLE_ID',
  ],
  wecom: ['WECOM_WEBHOOK_URL'],
  generic: ['GENERIC_WEBHOOK_URL'],
  dify: ['DIFY_API_BASE_URL', 'DIFY_API_KEY'],
  coze: ['COZE_API_TOKEN', 'COZE_BOT_ID', 'COZE_API_BASE_URL'],
  deepseek: ['GEO_MODEL_DEEPSEEK_KEY'],
  doubao: ['GEO_MODEL_DOUBAO_BASE_URL', 'GEO_MODEL_DOUBAO_KEY', 'GEO_MODEL_DOUBAO_MODEL'],
  kimi: ['GEO_MODEL_KIMI_KEY'],
  qwen: ['GEO_MODEL_QWEN_KEY'],
}
export type Config = Record<string, string>
export const keys = Object.values(groups).flat()
export function settings(m: Merchant) {
  if (process.env.NEXT_PUBLIC_SHOWCASE === '1')
    return Object.fromEntries(keys.map((k) => [k, ''])) as Config
  const local = JSON.parse(m.integrationsJson)
  return Object.fromEntries(keys.map((k) => [k, local[k] ?? process.env[k] ?? ''])) as Config
}
export function health(c: Config) {
  const llmConfigured = !!c.LLM_API_KEY
  return {
    llmConfigured,
    mode: llmConfigured ? ('production' as const) : ('demo' as const),
    feishuConfigured: !!c.FEISHU_WEBHOOK_URL,
    wecomConfigured: !!c.WECOM_WEBHOOK_URL,
    bitableConfigured: groups.feishu_bitable.every((k) => !!c[k]),
    genericConfigured: !!c.GENERIC_WEBHOOK_URL,
  }
}
// Use a dynamic key: the same built image must support different tenants at runtime.
function publicSetting(name: string): string | undefined {
  return Reflect.get(process.env, ['NEXT', 'PUBLIC', name].join('_'))
}
export function site() {
  return {
    white: publicSetting('SITE_MODE') === 'merchant',
    slug: publicSetting('DEFAULT_MERCHANT') || 'demo-b2b',
  }
}
