'use client'
import { useState } from 'react'
import { Copy, Printer } from 'lucide-react'
export function Plan({ i, title }: { i: number; title: string }) {
  const [done, set] = useState(false)
  const parts = [
    [
      '业务痛点',
      [
        '咨询量集中，报价与售后规则分散。销售重复抄录客户资料，转人工时无法还原上下文。',
        '订单、采购、物流与结算各有表头。退款与偏远附加费容易漏记，利润难追溯。',
        '买家问题分散，品牌很难知道哪些主题缺少材料，编辑还需逐个平台改稿。',
      ][i],
    ],
    [
      '实施方案',
      [
        '清理报价和服务条款，按段切片。BM25 与可选向量检索提供依据，模型提取工单，人工确认后推送至飞书或企微。',
        'SheetJS 读取四表，配置字段映射。按订单号合并，整数分核算。模型仅选择查询工具，结果可逐行反查。',
        '先拟定非引导性买家问题，再并发查询模型。统计提及和候选顺序，定位内容缺口，按品牌事实生成三类稿件并检查风险词。',
      ][i],
    ],
    [
      '技术选型',
      'Next.js 15 · TypeScript · Drizzle · SQLite · ' +
        [
          'OpenAI 兼容接口 / Dify / Coze',
          'SheetJS / Recharts / Tool Calling',
          '多模型 API / Markdown / 本地词库',
        ][i],
    ],
    [
      'API 月度成本估算',
      [
        '假设每月 3,000 次咨询，每次输入 2,000、输出 400 token，示例费用约 21.6 元。向量另计。',
        '核算在本地执行。每月 500 次反查，每次输入 500、输出 100 token，示例费用约 0.9 元。',
        '每月 20 份报告，每份 8 问 × 4 模型，含内容生成，按每份输入 20,000、输出 16,000 token 估算约 3.36 元。',
      ][i] + ' 以上假设输入和输出每百万 token 分别为 2 元和 8 元，实际以供应商账单为准，不含服务器。',
    ],
    [
      '交付排期 · 6 天',
      '第 1 天确认业务口径和脱敏样本。第 2–3 天配置' +
        ['知识库、工单字段和通道', '列名、汇率与异常规则', '品牌资料、候选名单和提问'][i] +
        '。第 4 天联调，第 5 天小范围试用，第 6 天验收、培训和移交。',
    ],
    [
      '数据与验收',
      [
        '密钥保留在服务端。仅导入可公开答复的政策。验证询价有出处、超纲转人工、推送状态可查。',
        '源表按租户隔离，反查模型只接收问题与工具定义。抽样复算利润，核对缺成本和退款订单。',
        '仅提交已许可的公开品牌资料。实测与模拟分开，使用相同问题复测，稿件发布前人工复核。',
      ][i],
    ],
  ]
  return (
    <>
      <small>FDE 落地方案书　/　0{i + 1}</small>
      {parts.map(([h, p]) => (
        <div key={h}>
          <h3 className="mb-1">{h}</h3>
          <p>{p}</p>
        </div>
      ))}
      <div className="flex gap-2">
        <button
          className="primary"
          onClick={async () => {
            await navigator.clipboard.writeText([title, ...parts.flat()].join('\n\n'))
            set(true)
          }}
        >
          <Copy />
          {done ? '已复制' : '复制方案'}
        </button>
        <button onClick={() => window.print()}>
          <Printer />
          打印 / PDF
        </button>
      </div>
    </>
  )
}
