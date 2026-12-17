'use client'
import { useState } from 'react'
import {
  ArrowRight,
  MessageSquare,
  ChartNoAxesColumnIncreasing,
  Network,
  Layers,
  FileText,
  BookOpen,
  ClipboardList,
  Settings,
  CheckCircle2,
  Circle,
  Send,
} from 'lucide-react'
import { prefix, useSpace, apps, titles, Modal } from './Shell'
import './portal.css'
function Blueprint() {
  return (
    <svg className="blueprint" viewBox="0 0 680 280" aria-label="业务应用、AI 能力与数据流程分层图">
      <defs>
        <pattern id="grid" width="60" height="30" patternUnits="userSpaceOnUse">
          <path d="M0 15 30 0 60 15 30 30Z" stroke="#91bfc7" strokeWidth=".5" fill="none" />
        </pattern>
        <linearGradient id="glass" x2=".35" y2="1">
          <stop stopColor="#eefffc" />
          <stop offset="1" stopColor="#b0eee0" stopOpacity=".93" />
        </linearGradient>
        <linearGradient id="edge">
          <stop stopColor="#7bdbc6" />
          <stop offset=".52" stopColor="#028775" />
          <stop offset="1" stopColor="#50bfa6" />
        </linearGradient>
        <radialGradient id="fade">
          <stop offset=".5" stopColor="white" />
          <stop offset="1" />
        </radialGradient>
        <mask id="mask">
          <ellipse cx="300" cy="195" rx="315" ry="90" fill="url(#fade)" />
        </mask>
      </defs>
      <g mask="url(#mask)">
        <rect width="650" height="300" fill="url(#grid)" />
        {Array.from({ length: 135 }, (_, i) => (
          <circle
            key={i}
            cx={15 + (i % 27) * 22}
            cy={130 + Math.floor(i / 27) * 16}
            r="1"
            fill="#6ba9bb"
          />
        ))}
      </g>
      {[2, 1, 0].map((i) => (
        <g key={i} transform={'translate(0 ' + (i * 64 + 13) + ')'}>
          <path d="M146 59 307 110 453 49V55L307 116 146 65Z" fill="url(#edge)" stroke="#006955" />
          <path d="M146 59 306 3 453 49 307 110Z" stroke="#089c84" fill="url(#glass)" />
          {[1, 2, 3, 4].map((n) => (
            <path
              key={n}
              d={
                'M' +
                (146 + 32 * n) +
                ' ' +
                (59 - 11.2 * n) +
                'l' +
                (161 - 2.8 * n) +
                ' ' +
                (51 - n) +
                ' M' +
                (146 + 32.2 * n) +
                ' ' +
                (59 + 10.2 * n) +
                'l' +
                (160 - 2.8 * n) +
                ' ' +
                (-56 - n)
              }
              stroke="#81cbbb"
              strokeWidth=".5"
            />
          ))}
          {i < 2 &&
            [166, 231, 307, 377, 437].map((x, j) => (
              <line
                key={j}
                x1={x}
                x2={x}
                y1={[71, 92, 116, 87, 62][j]}
                y2={[129, 150, 174, 145, 120][j]}
                stroke="#029c85"
                strokeWidth=".8"
                strokeDasharray="2 3"
              />
            ))}
          <path d="M424 45l35-22h63" fill="none" stroke="#354860" />
          <circle cx="424" cy="45" r="2" />
          <circle cx="522" cy="23" r="2" />
          <text x="535" y="28" fontSize="15" fontWeight="650" fill="#111e31">
            {['业务应用层', 'AI 能力层', '数据与流程层'][i]}
          </text>
          <text x="535" y="49" fontSize="12" fill="#41536a">
            {['SOP ｜ 对账 ｜ GEO', '知识 ｜ 解析 ｜ 评估', '多源数据 ｜ 规则引擎'][i]}
          </text>
        </g>
      ))}
    </svg>
  )
}
const labels = ['SOP 助手', '多表对账', 'GEO 工作室']
function Preview({ i }: { i: number }) {
  const tabs = [
    ['客户会话', '工单信息', '相关知识'],
    ['对账概览', '明细核对', '规则配置'],
    ['评估矩阵', '内容列表', '优化建议'],
  ][i]
  return (
    <div className="preview" aria-hidden="true">
      <div className="preview-title">
        <Layers />
        {labels[i]}
      </div>
      <div className="mini-layout">
        <aside>
          {[
            ['对话接待', '知识库', '工单管理', 'SOP 流程', '模板配置'],
            ['对账概览', '数据接入', '规则配置', '对账结果', '异常处理'],
            ['品牌诊断', '内容评估', '优化建议', '项目管理', '评估配置'],
          ][i].map((x, n) => {
            const Icon = [MessageSquare, BookOpen, ClipboardList, Network, Settings][n]
            return (
              <span key={x}>
                <Icon />
                {x}
              </span>
            )
          })}
        </aside>
        <div>
          <div className="minitabs">
            {tabs.map((x) => (
              <b key={x}>{x}</b>
            ))}
          </div>
          <div className="minibody">
            {i === 0 ? (
              <>
                <div className="chatdemo">
                  <div>我想咨询一下退货流程？</div>
                  <p>好的，这是退货的标准流程</p>1. 确认订单与售后条件
                  <br />
                  2. 提交申请并上传凭证
                  <br />
                  3. 审核并安排处理
                  <b>
                    <FileText />
                    引用 · 售后服务 SOP
                  </b>
                  <footer>
                    输入问题…
                    <Send />
                  </footer>
                </div>
                <section>
                  <strong>工单信息</strong>工单类型<span>售后处理 ﹀</span>优先级<span>常规 ﹀</span>
                  <b>创建工单</b>
                </section>
              </>
            ) : (
              <>
                <div className="viz">
                  {i === 1 ? (
                    <>
                      <strong>对账进度</strong>
                      <div className="bars">
                        {['订单表', '结算表', '费用表', '回款表'].map((x, j) => (
                          <span key={x}>
                            <i style={{ height: 30 + j * 16 }} />
                            {x}
                          </span>
                        ))}
                      </div>
                    </>
                  ) : (
                    <div className="dots">
                      {['评估维度', '品牌表达', '信息完整性', '语义匹配度', '内容结构'].map((x, j) => (
                        <div key={x}>
                          <b>{x}</b>
                          {['官网', '问答', '内容', '社媒'].map((v, n) =>
                            j ? (
                              <i key={v} style={{ opacity: [1, 0.5, 0.2, 0.7][(n + j * j + j) % 4] }} />
                            ) : (
                              <b key={v}>{v}</b>
                            ),
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <section>
                  <strong>{i === 1 ? '本次对账' : '诊断视图'}</strong>
                  {(i === 1
                    ? ['数据准备', '规则匹配', '自动核对', '结果确认']
                    : ['综合矩阵', '维度分析', '优化清单', '导出报告']
                  ).map((x, j) => (
                    <div key={x}>
                      {j === 0 ? <CheckCircle2 /> : <Circle />}
                      {x}
                    </div>
                  ))}
                </section>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
export default function Portal({ contact }: { contact: (string | undefined)[] }) {
  const { plan } = useSpace(),
    [open, set] = useState(false)
  return (
    <>
      <div className="hero">
        <div>
          <h1>企业 AI 落地工作台</h1>
          <p>
            从客户咨询、订单核算到品牌内容，
            <wbr />
            在线体验三个业务系统。
          </p>
          <div className="flex flex-wrap gap-2">
            {['Next.js', 'Tailwind CSS', 'TypeScript', 'React', 'Drizzle', 'SQLite'].map((x) => (
              <span key={x}>{x}</span>
            ))}
          </div>
        </div>
        <Blueprint />
      </div>
      <div className="grid3 offerings">
        {titles.map((title, i) => {
          const Icon = [MessageSquare, ChartNoAxesColumnIncreasing, Network][i]
          return (
            <section
              className="panel offering"
              key={title}
              style={{ '--tone': ['#00796d', '#157df1', '#7544ed'][i] } as React.CSSProperties}
            >
              <div className="row">
                <h2 className="inline">
                  <Icon />
                  {title}
                </h2>
                <span>0{i + 1}</span>
              </div>
              <p>
                {
                  [
                    '把服务流程和产品规则整理成知识库，自动答疑建单。',
                    '关联订单、采购、物流和结算，逐单核算利润。',
                    '对比多模型的品牌提及情况，找出内容缺口。',
                  ][i]
                }
              </p>
              <a href={prefix + '/apps/' + apps[i]} aria-label={'体验' + title}>
                <Preview i={i} />
              </a>
              <div className="compare">
                <b>Before</b>
                {
                  [
                    '规则分散，重复答疑，靠手工建单。',
                    '费用散落在多张表，逐单核对易出错。',
                    '品牌内容分散，难以判断优化方向。',
                  ][i]
                }
              </div>
              <div className="compare">
                <b>After</b>
                {
                  [
                    '自动引用规则，提取客户需求并推送。',
                    '自动匹配四表，点击订单即可查异常。',
                    '按提问定位缺口，一次生成三平台稿件。',
                  ][i]
                }
              </div>
              <div className="flex items-center gap-4 mt-4">
                <a className="primary btn" href={prefix + '/apps/' + apps[i]}>
                  在线体验 <ArrowRight />
                </a>
                <button className="plan" onClick={() => plan(i)}>
                  <FileText />
                  方案书
                </button>
              </div>
            </section>
          )
        })}
      </div>
      <div className="delivery">
        <div>
          <h2>交付流程</h2>
          <p>支持远程与驻场</p>
        </div>
        {['需求对齐', '方案设计', '配置落地', '上线交付'].map((x, i) => (
          <div key={x}>
            <b>{i + 1}</b>
            <div>
              <h3>{x}</h3>
              <small>
                {
                  [
                    '梳理业务场景与范围',
                    '确认流程和数据口径',
                    '配置商家与外部接口',
                    '验收培训与使用支持',
                  ][i]
                }
              </small>
            </div>
            {i < 3 && <ArrowRight />}
          </div>
        ))}
        <button onClick={() => set(true)}>
          <MessageSquare />
          联系我
        </button>
      </div>
      {open && (
        <Modal title="联系我" close={() => set(false)}>
          {['微信', '邮箱', 'GitHub'].map((k, i) => (
            <div className="rule" key={k}>
              {k}　{contact[i] || '暂未公开'}
            </div>
          ))}
        </Modal>
      )}
    </>
  )
}
