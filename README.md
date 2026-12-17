# FDE 企业 AI 落地工作台

[在线体验](https://guangtouqiang.lat/workbench) · [个人作品集](https://guangtouqiang.lat/#fde-workflows) · [部署手册](MERCHANT_DEPLOY.md)

线上入口无需登录，使用演示模型和临时 SQLite 数据库。体验时请只用虚构资料，每张上传表最多 500 行、500 KB。每小时清理超过 23 小时的体验记录，进程重启后数据清空。独立部署默认开启持久化。公开演示的构建和启动均需设置 `NEXT_PUBLIC_SHOWCASE=1` 和 `NEXT_PUBLIC_BASE_PATH=/workbench`，并在反向代理拒绝管理路径，完整保留代理前缀。

一套 Next.js 15 应用，包含知识库建单、订单对账、品牌可见度评测和商家后台。SQLite 默认保存在 `data/fde.db`。未填大模型密钥时可离线体验，测试不会访问真实模型或企业群。商家换标参阅 [五分钟配置手册](MERCHANT_DEPLOY.md)。

![作品集首页](docs/home.png)

## 本地使用

建议 Node.js 24 和 npm。首次从源码包运行时在本目录执行以下命令。已配置的项目请保留现有 .env。

```sh
npm ci
cp -n .env.example .env
npm run dev -- -p 3217
```

| 本地入口 | 推荐体验 |
| --- | --- |
| [作品集](http://127.0.0.1:3217/) | 方案书可复制、打印为 PDF。联系方式从 CONTACT_WECHAT、CONTACT_EMAIL、CONTACT_GITHUB 读取 |
| [SOP 助手](http://127.0.0.1:3217/apps/sop-agent) | 点击咨询报价、留电建单、议价转人工，确认工单并入库 |
| [四表对账](http://127.0.0.1:3217/apps/ecommerce-recon) | 加载 80 单样本，点“缺采购成本”或“高退货率”，再点击订单号核查原表 |
| [GEO 工作室](http://127.0.0.1:3217/apps/geo-studio) | 编辑卖点，生成买家提问、评测和三平台稿件，替换风险词后保存导出 |
| [商家后台](http://127.0.0.1:3217/admin) | 修改品牌与工单、上传知识、测试外部通道、跟进和重推 |
| [健康检查](http://127.0.0.1:3217/api/health) | 模式与凭据配置标志。连通性请另用通道测试或实际调用核验 |

仅开发模式回环访问可留空管理员口令。生产必须设置 ADMIN_ACCESS_TOKEN，否则后台和受保护的接口拒绝访问。管理员口令是实例级凭据，在浏览器标签页的 sessionStorage 留存，退出时清除。线上商家应独立部署和隔离数据库，按需在反向代理增加员工登录。作品集下的商家、已发布知识及字段结构对访客公开，请只放脱敏样例。访客用 HttpOnly Cookie 区分工单、批次、报告及试加的知识，清除 Cookie 或更换浏览器后不可见，数据库仍有记录。管理员能管理当前商家的全部工单。切勿在公开演示配置正式客户群或敏感知识。

## 业务口径

- 知识按标题、自然段和 500 字窗口分片，相邻窗口重叠 80 字。中文 n-gram BM25 结合可选余弦相似度，取前四条，低于 22 分的片段不作为依据。匹配分不是概率。启用向量后新文档入库计算，旧片段每次查询最多补齐 10 条。更换向量模型建议重新上传旧文档。主模型结构化输出通过 Zod 校验后按 SSE 依次发送 citations、delta、extractedTicket 和 needsHuman。报价、佣金、合同等内容须复核。
- 对账支持 UTF-8 CSV 和 XLSX 首个工作表，每文件小于 4 MB，最多 5,000 行、100 列，请求总计小于 12 MB。使用首行表头，订单号设为文本保留前导零。每个订单号对应一个 SKU，多 SKU 请按子订单号拆单。同表同订单多条金额累加，请先去除重复账单。采购、物流、结算和订单字段各自优先读取对应表。
- 外币以 EUR 为基准，最多两位小数。CNY 列按录入的人民币/欧元汇率逐笔转换并四舍五入到分。销售额可从净回款加退款推算。净回款已经扣除退款，不再二次扣减。若无净回款则用销售额减正数退款。核算净利等于净回款减采购和运费，未单列的税费、广告费等应提前计入结算。缺收入、采购或运费的订单从利润与毛利率分母中剔除。毛利率按完整订单净利除以对应销售额。全无可核算订单时汇总显示 0，明细标为待补齐。
- 无退款且亏损且运费超过销售额的 40% 时标注运费异常。退款后亏损单独提示。站点与 SKU 分组至少 5 单、退款订单占比达到 30% 标记整组，退货率以退款为代理。样本有 3 笔缺采购，法国 FR-LINEN 退款 7/20。对账反查只让模型选工具，金额与关联单号由服务器返回。工具接收用户问题，请勿在问题里粘贴敏感资料。
- GEO 基准模拟使用固定模板演示，不能作为市场数据。实测调用配置的模型 API，反映这组提问的文本回复，不代表联网搜索排名。候选首位按目标和已填竞品中谁先出现统计，情感和风险词均为本地规则。稿件、锚点和风险提示需人工审核。主模型或额外模型调用失败会提示错误。主模型启用后才运行附加评测。每个真实模型每个问题一次调用，生成三稿另需三次，请据实调整限额。

| 标准字段 | 常见表头 |
| --- | --- |
| order_id / sku / platform | 线上订单号 / 商家编码 / 站点 |
| sales_eur / payout_eur / refund_eur | 销售额 / 实付金额（净回款） / 退款金额 |
| cost_eur / shipping_eur | 采购成本 / 运费 |
| cost_cny / shipping_cny | 采购成本人民币 / 运费人民币 |

列映射使用标准字段到原始表头的 JSON，如 `{"order_id":"流水编号","shipping_cny":"运单费用"}`。同一费用只填一个币种，同时存在时优先 EUR。

## 工程与接口

- `src/app/api` 中为 App Router 路由，`src/lib` 中为业务服务，`src/db/schema.ts` 定义七张表。所有业务查询由 merchantSlug 或查询参数 merchant 定位，默认使用环境指定的商家。管理员 API 发送 `Authorization: Bearer <口令>`。程序化调用需保存并回送会话 Cookie。
- GET/POST merchants、PATCH/DELETE merchants/{slug}，GET/POST kb、DELETE kb/{id}，POST agent/chat，GET/POST tickets、PATCH tickets/{id}、GET tickets/export，POST integrations/test。知识上传字段 file 或 content、title、category。工单提交 fields、summary、needsHuman，重推使用 `{"retry":true}`。
- POST recon/seed-sample、recon/analyze、recon/query。上传字段 orders_mabang、purchase_1688、logistics_bill、settlement_eu、columnMappingJson、fx。查询传 batchId 和 question。GET recon/batches、recon/batches/{id} 及子路径 trace/{orderId}、export。POST 子路径 push-briefing。
- POST geo/prompts、geo/evaluate、geo/generate-content。按 brandName、industry、sellingPoints、competitors 开始，评测增加 prompts，生成传 reportId。GET geo/reports、geo/reports/{id}、geo/reports/{id}/export?format=md 或 csv。POST geo/reports/{id}/push。
- 默认 `file:./data/fde.db`。也支持通过 DATABASE_URL 选择 postgres://、postgresql:// 或 libsql:// 连接，后者配 LIBSQL_AUTH_TOKEN。驱动只自动创建缺失表和索引，切换连接不会搬迁旧库。已有业务数据请在备份后另行迁移和核对。初次创建时从 config/merchants 载入 JSON，后续以库中设置为准。SQLite 请使用单实例和持久卷。定期备份数据库及环境配置，离线复制 SQLite 前先停服务，连同 WAL 文件一并保留。
- 模型调用为每进程滑动窗口，默认每 IP 每小时 30 次。反向代理须覆盖客户端传入的 X-Forwarded-For 并传递正确的 Host，限制请求体和并发，关闭 SSE 缓冲。TRUST_PROXY=0 时使用共享限额。长期公开演示应设置数据清理计划与网关访问限制。

## 验收与生产运行

```sh
npm run typecheck
npm run test
npm run build
npm start -- -H 127.0.0.1 -p 3000
```

开发与生产请勿同时读写同一 .next 目录。可在开发命令前指定 BUILD_DIR=.qa-dev。Docker 方式见商家部署手册。
