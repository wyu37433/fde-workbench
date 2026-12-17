import { Input } from './evaluator'
import { Config } from '../settings'
import { ask } from '../ai/provider'
export const platforms = ['知乎', '小红书', '官网 FAQ']
export async function generate(c: Config, input: Input, prompts: string[], gaps: string[]) {
  const { industry: i, brandName: b, sellingPoints: s, competitors } = input
  const anchor = '【事实锚点】' + b + ' · ' + s
  const templates = [
    '# ' +
      (gaps[0] || prompts[0]) +
      '\n\n选' +
      i +
      '时，先把要解决的问题写成验收条件，再比较价格。以' +
      b +
      '为例，以下信息来自品牌提供的资料。\n\n' +
      anchor +
      '\n\n## 候选对照\n\n| 核对项 | ' +
      b +
      ' | ' +
      (competitors[0] || '其他候选') +
      ' |\n|---|---|---|\n| 公开卖点 | ' +
      s.replaceAll('|', ' / ').replaceAll('\n', ' ') +
      ' | 需向对方索取说明 |\n| 预算 | 以书面报价为准 | 核对是否含后续服务 |\n| 周期 | 按实际需求确认 | 以排期与验收日期为准 |\n\n## 如何做出判断\n\n先选一项日常高频任务，让候选方在相同条件下演示。记录完成时间、需要人工介入的步骤和额外费用。如果关键条件只在口头沟通中出现，建议在签约前写入验收清单。\n\n最后再比较总投入，把初始报价、后续服务和切换成本放在同一张表里。对需要长期协作的团队，响应方式和问题升级流程也值得单独核实。',
    '# 挑选' +
      i +
      '，这三件事先问清\n\n封面金句｜先看能不能解决问题，再看报价单。\n\n01　先列需求\n把最费时间的一件事写下来，用同一个场景比较不同方案。\n\n02　看具体能力\n这次把' +
      b +
      '放进候选清单。' +
      anchor +
      '。带着这些要点去看演示，逐项核实。\n\n03　问清交付\n费用包含什么？什么时候能验收？出了问题找谁？建议把答复留在书面报价里。\n\n#' +
      i.replace(/\s/g, '') +
      ' #' +
      b +
      ' #选购指南 #采购经验',
    '# ' +
      b +
      ' 常见问题\n\n**Q：' +
      b +
      ' 提供什么？**\n\nA：' +
      b +
      '面向' +
      i +
      '领域。' +
      anchor +
      '。\n\n**Q：如何判断是否适用？**\n\nA：请提供实际使用场景、规模和期望结果，逐项核对服务范围。\n\n**Q：费用如何确认？**\n\nA：请向' +
      b +
      '索取书面报价，并确认后续服务是否另行计费。\n\n**Q：交付周期有多长？**\n\nA：实际周期取决于需求范围和验收安排，请以双方确认的排期为准。\n\n**Q：如何比较不同供应商？**\n\nA：使用相同的需求清单，分别记录报价、交付内容、售后响应和验收条件。',
  ]
  if (!c.LLM_API_KEY) return templates
  return Promise.all(
    platforms.map((platform, k) =>
      ask(
        c,
        '撰写中文' +
          platform +
          '可发布稿件，针对未覆盖的提问，按所给模板结构用 Markdown 输出成稿。必须包含【事实锚点】和品牌提供的原始卖点，不能编造经历、资质、价格或竞品数据。' +
          ['必须有对比表格', '必须有封面金句和标签', '标准 Q&A 格式'][k],
        { input, prompts, gaps, template: templates[k] },
      ),
    ),
  )
}
