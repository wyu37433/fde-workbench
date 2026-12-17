export const suggestions: Record<string, string> = {
  第一: '表现突出',
  最好: '值得关注',
  绝对: '通常',
  '100%有效': '效果因使用条件而异',
  国家级: '具体资质以证书为准',
  全网最低: '具体价格以报价为准',
  唯一: '一种',
  顶级: '高规格',
  最强: '具备优势',
  零风险: '需评估风险',
  百分百: '在适用条件下',
}
export function scan(text: string) {
  return Object.entries(suggestions)
    .filter(([word]) => text.includes(word))
    .map(([word, replacement]) => ({ word, replacement, count: text.split(word).length - 1 }))
}
