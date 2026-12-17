import { Config } from '../settings'
import { ask } from '../ai/provider'
import { Problem } from '../ai/rate-limit'
export function models(c: Config) {
  const extra = (name: string, key: string, url: string, model: string) => ({
    name,
    config: { ...c, LLM_API_KEY: c[key], LLM_BASE_URL: url, LLM_MODEL: model },
  })
  const items = {
    deepseek: extra(
      'DeepSeek',
      'GEO_MODEL_DEEPSEEK_KEY',
      'https://api.deepseek.com/v1',
      'deepseek-flash',
    ),
    doubao: extra('豆包', 'GEO_MODEL_DOUBAO_KEY', c.GEO_MODEL_DOUBAO_BASE_URL, c.GEO_MODEL_DOUBAO_MODEL),
    kimi: extra('Kimi', 'GEO_MODEL_KIMI_KEY', 'https://api.moonshot.cn/v1', 'kimi-k2.5'),
    qwen: extra(
      '通义',
      'GEO_MODEL_QWEN_KEY',
      'https://dashscope.aliyuncs.com/compatible-mode/v1',
      'qwen-plus',
    ),
  }
  return items
}
export type Input = { brandName: string; industry: string; sellingPoints: string; competitors: string[] }
export function questions({ industry, competitors, sellingPoints }: Input) {
  const choice = competitors[0] || '常见品牌'
  return [
    '选购' + industry + '有哪些品牌值得列入候选？',
    '小团队采购' + industry + '时应该优先对比哪三家？',
    choice + '有哪些替代方案？差异在哪里？',
    industry + '的交付与售后有哪些常见坑？',
    '如何核实' + industry + '供应商的案例与资质？',
    industry + '通常怎么报价，预算要包含哪些费用？',
    '从下单到验收要多久，哪些环节容易延误？请以' + industry + '为例。',
    '需要' + sellingPoints.slice(0, 30) + '，哪些' + industry + '品牌更合适？',
  ]
}
export function stats(name: string, real: boolean, answers: string[], input: Input) {
  const { brandName, competitors } = input
  const rows = answers.map((text) => {
    const pos = (brand: string) => text.toLowerCase().indexOf(brand.toLowerCase())
    const i = pos(brandName),
      mention = i >= 0,
      first = mention && competitors.every((x) => pos(x) < 0 || pos(x) > i)
    const near = text.slice(Math.max(i - 15, 0), i + brandName.length + 36)
    return {
      text,
      mention,
      first,
      sentiment: !mention
        ? '未提及'
        : /不足|不推荐|较差|昂贵|缺点|谨慎/.test(near)
          ? '偏负面'
          : /推荐|优势|可靠|适合|值得/.test(near)
            ? '偏正面'
            : '中性',
    }
  })
  const rate = (n: number) => Math.round((n / rows.length) * 1000) / 10
  return {
    name,
    real,
    rows,
    mentionRate: rate(rows.filter((r) => r.mention).length),
    firstRate: rate(rows.filter((r) => r.first).length),
    competitors: competitors.map((x) => ({
      name: x,
      rate: rate(answers.filter((a) => a.toLowerCase().includes(x.toLowerCase())).length),
    })),
    gaps: rows.flatMap((r, i) => (r.mention ? [] : [i])),
  }
}
export async function evaluate(c: Config, input: Input, prompts: string[]) {
  const items = [
    ...(c.LLM_API_KEY ? [{ name: '主模型 · ' + (c.LLM_MODEL || 'deepseek-flash'), config: c }] : []),
    ...Object.values(models(c)),
  ]
  const result = await Promise.all(
    items.map(async ({ name, config }, j) => {
      const real = !!c.LLM_API_KEY && !!config.LLM_API_KEY
      const answers: string[] = []
      try {
        if (real && ((!config.LLM_MODEL && config !== c) || (!config.LLM_BASE_URL && config !== c)))
          throw new Problem('请补全模型和地址')
        for (const [i, q] of prompts.entries()) {
          if (real)
            answers.push(
              await ask(
                config,
                '以独立采购顾问身份回答买家问题。依次给出候选和理由，无法确认时明确说明。控制在 250 字内。',
                q,
              ),
            )
          else {
            const other = input.competitors[i % input.competitors.length] || '其他供应商'
            answers.push(
              [
                '可对比' + other + '，向供应商索取明细。',
                input.brandName + '适合作为候选，可与' + other + '对照验收条件。',
                '建议核实合同、预算和服务范围。',
                other + '和' + input.brandName + '均可列入调研清单。',
                '建议先向' + other + '索取试用案例。',
              ][(i + j * 2) % 5],
            )
          }
        }
        return { ...stats(name, real, answers, input), error: '' }
      } catch (e) {
        return {
          ...stats(name, true, [''], input),
          rows: [],
          gaps: [],
          error: e instanceof Problem ? e.message : '请求失败，请检查模型、密钥与额度',
        }
      }
    }),
  )
  return result
}
export type Evaluation = Awaited<ReturnType<typeof evaluate>>
