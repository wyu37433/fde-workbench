import { it, expect } from 'vitest'
import { split } from '@/lib/rag/chunker'
import { retrieve } from '@/lib/rag/retriever'
import { scan } from '@/lib/geo/compliance'
import { stats } from '@/lib/geo/evaluator'
import { card, sign } from '@/lib/integrations/feishu-webhook'
import { redact } from '@/lib/integrations/generic-webhook'
import { wecom } from '@/lib/integrations/wecom-webhook'
import { csv } from '@/lib/http'
it('preserves headings, paragraph numbers and 80 character overlap', () => {
  const rows = split('# 退款\n\n' + '0123456789'.repeat(60))
  expect(rows).toHaveLength(3)
  expect(rows[1].heading).toBe('退款')
  expect(rows[2].index).toBe(2)
  expect(rows[1].content.slice(-80)).toBe(rows[2].content.slice(0, 80))
})
it('ranks Chinese terms, rejects missing terms, combines cosine', () => {
  const chunks = ['保修与发货', '标准版报价', '预约周期', '试用申请', '培训'].map((content, i) => ({
    id: String(i),
    keywords: '',
    content,
    embeddingJson: i === 2 ? '[1,0]' : null,
  }))
  expect(retrieve(chunks, '标准版多少钱')[0].id).toBe('1')
  expect(retrieve(chunks, '年假')[0].score).toBe(0)
  expect(retrieve(chunks, '开会', [1, 0])[0].id).toBe('2')
  expect(retrieve(chunks, '开会')).toHaveLength(4)
})
it('detects all required risky terms and counts repeat occurrences', () => {
  const r = scan('第一，最好，绝对，100%有效，国家级，第一')
  expect(r).toHaveLength(5)
  expect(r[0].count).toBe(2)
})
it('keeps mentions separate from candidate order', () => {
  const s = stats('mock', false, ['乙与甲', '甲有优势', '不知道'], {
    brandName: '甲',
    industry: '软件',
    sellingPoints: '服务',
    competitors: ['乙'],
  })
  expect([s.mentionRate, s.firstRate, s.gaps]).toEqual([66.7, 33.3, [2]])
})
it('signs Feishu and builds native cards', () => {
  expect(sign('1700000000', 'fixture')).toEqual('qT3W992ndd1owN4JTL06fR3subaTXfs9Wdun1fU46tw=')
  expect(card('工单', '测试', 'abc')).toMatchObject({
    msg_type: 'interactive',
    sign: expect.any(String),
    card: { header: { title: { content: '工单' } } },
  })
  expect(wecom('测试', '<@all>')).toMatchObject({
    msgtype: 'markdown',
    markdown: { content: '## 测试\nall' },
  })
})
it('redacts contact and prevents formula injection', async () => {
  expect(redact('13800000001 a@b.cc https://host?key=xxx')).toBe('138****0001 *** ***')
  const buf = Buffer.from(await csv([['=1+2']], 'test').arrayBuffer())
  expect(buf.toString('hex').startsWith('efbbbf')).toBe(true)
  expect(buf.toString()).toContain("'=1+2")
})
import { charge, scope } from '@/lib/ai/rate-limit'
it('limits real calls per client without blocking a second visitor', () => {
  scope.run('client1', () => {
    charge('fixture', 1)
    expect(() => charge('fixture', 1)).toThrow('上限')
  })
  scope.run('client2', () => expect(() => charge('fixture', 1)).not.toThrow())
})
