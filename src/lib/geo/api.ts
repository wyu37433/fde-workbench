import { and, eq, desc } from 'drizzle-orm'
import { z } from 'zod'
import { Ctx, str, file, csv, assert } from '../http'
import { reports } from '@/db/schema'
import { meta } from '@/db'
import { evaluate, Evaluation, questions, Input } from './evaluator'
import { structured } from '../ai/provider'
import { generate, platforms } from './content'
import { scan } from './compliance'
import { push } from '../integrations'
const schema = z.object({
  brandName: str.max(80),
  industry: str.max(100),
  sellingPoints: str.max(1200),
  competitors: z.array(str.max(80)).max(8).default([]),
})
const questionsSchema = z.array(str.max(500)).min(6).max(8)
export async function prompts({ c, b }: Ctx) {
  const input = schema.parse(b)
  return c.LLM_API_KEY
    ? structured(
        c,
        '生成 6–8 个买家高意图提问，覆盖行业推荐、竞品对比、避坑、价格和周期。不直接出现目标品牌。格式 {"prompts":["..."]}',
        input,
        z.object({ prompts: questionsSchema }),
      )
    : { prompts: questions(input) }
}
export type Report = Input & {
  id: string
  prompts: string[]
  evaluation: Evaluation
  contents: string[]
  risks: ReturnType<typeof scan>[]
}
const access = ({ admin, mid, owner }: Ctx) =>
  and(eq(reports.merchantId, mid), admin ? undefined : eq(reports.owner, owner))
export async function evaluateReport({ c, b, db, mid, owner }: Ctx) {
  const input = schema.parse(b),
    prompts = questionsSchema.parse(b.prompts)
  const evaluation = await evaluate(c, input, prompts)
  const row = {
    ...meta(),
    owner,
    merchantId: mid,
    brandName: input.brandName,
    industry: input.industry,
    sellingPoints: input.sellingPoints,
    competitorsJson: JSON.stringify(input.competitors),
    promptsJson: JSON.stringify(prompts),
    evaluationJson: JSON.stringify(evaluation),
    generatedContentsJson: '[]',
    complianceReportJson: '[]',
  }
  await db.insert(reports).values(row)
  return { id: row.id, ...input, prompts, evaluation, contents: [], risks: [] }
}
export async function list(ctx: Ctx) {
  return ctx.db
    .select({ id: reports.id, brandName: reports.brandName, createdAt: reports.createdAt })
    .from(reports)
    .where(access(ctx))
    .orderBy(desc(reports.createdAt))
}
export async function detail(ctx: Ctx): Promise<Report> {
  const id = str.parse(ctx.p[2] || ctx.b.reportId)
  const [r] = await ctx.db
    .select()
    .from(reports)
    .where(and(access(ctx), eq(reports.id, id)))
  assert(r, '报告不存在', 404)
  return {
    id,
    brandName: r.brandName,
    industry: r.industry,
    sellingPoints: r.sellingPoints,
    competitors: JSON.parse(r.competitorsJson),
    prompts: JSON.parse(r.promptsJson),
    evaluation: JSON.parse(r.evaluationJson),
    contents: JSON.parse(r.generatedContentsJson),
    risks: JSON.parse(r.complianceReportJson),
  }
}
export async function content(ctx: Ctx) {
  const report = await detail(ctx)
  const live = report.evaluation.filter((e) => e.real)
  const gaps = report.prompts.filter((_, i) =>
    (live.length ? live : report.evaluation).some((e) => e.gaps.includes(i)),
  )
  const contents = ctx.b.contents
    ? z.array(str.max(20000)).length(3).parse(ctx.b.contents)
    : await generate(ctx.c, schema.parse(report), report.prompts, gaps)
  const risks = contents.map(scan)
  await ctx.db
    .update(reports)
    .set({
      generatedContentsJson: JSON.stringify(contents),
      complianceReportJson: JSON.stringify(risks),
    })
    .where(and(access(ctx), eq(reports.id, report.id)))
  return { ...report, contents, risks }
}
function markdown(r: Report) {
  return [
    '# ' + r.brandName + ' · GEO 诊断',
    r.industry,
    r.sellingPoints,
    ...r.evaluation.map(
      (x) =>
        '## ' +
        x.name +
        (x.real ? ' · 实测' : ' · 基准模拟') +
        '\n' +
        (x.error ||
          '提及率 ' +
            x.mentionRate +
            '% · 候选首位率 ' +
            x.firstRate +
            '%\n' +
            x.competitors.map((c) => c.name + ' ' + c.rate + '%').join(' / ') +
            '\n' +
            x.rows
              .map((v, i) => '### ' + r.prompts[i] + '\n' + v.sentiment + ' · ' + v.text)
              .join('\n\n')),
    ),
    ...r.contents.map(
      (v, i) =>
        '## ' +
        platforms[i] +
        '\n\n' +
        v +
        '\n\n风险提示 · ' +
        (r.risks[i].map((x) => x.word + ' → ' + x.replacement).join('，') || '未命中'),
    ),
  ].join('\n\n')
}
export async function download(ctx: Ctx) {
  const r = await detail(ctx)
  if (z.enum(['md', 'csv']).parse(ctx.q.get('format') || 'md') === 'md')
    return file(markdown(r), 'report.md', 'text/markdown; charset=utf-8')
  return csv(
    [
      ['发布顺序', '品牌', '平台', '稿件', '风险提示'],
      ...platforms.map((p, i) => [
        ['第 1 天', '第 3 天', '第 5 天'][i],
        r.brandName,
        p,
        r.contents[i] || '待生成',
        r.risks[i]?.map((x) => x.word + ' → ' + x.replacement).join('、'),
      ]),
    ],
    'schedule',
  )
}
export async function publish(ctx: Ctx) {
  ctx.guard()
  const r = await detail(ctx)
  return (await push(ctx.m, r.id, r.brandName + ' · GEO 报告', markdown(r), ['feishu_bitable']))[0]
}
