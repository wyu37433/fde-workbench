# 商家五分钟改标与上线手册

五分钟指环境和账号均已就绪时的配置操作。下载依赖、企业应用审核和数据核对另计。准备好 Docker Compose 或 Node.js 24，以及一家商家的脱敏资料。先在测试群联调。

## 1　选模板并启动

在项目目录复制 `.env.example` 为 `.env`，为实例生成一个独立的长随机口令，例如运行 `openssl rand -hex 32`。将结果填入下方口令项，妥善保管。不要把真实密钥写入 NEXT_PUBLIC 开头的变量、商家样例、版本库或截图。

```dotenv
NEXT_PUBLIC_SITE_MODE=merchant
NEXT_PUBLIC_DEFAULT_MERCHANT=demo-edu
ADMIN_ACCESS_TOKEN=替换为本实例的随机口令
DATABASE_URL=file:./data/fde.db
```

选择 demo-b2b、demo-edu 或 demo-ecommerce。推荐每家客户独立目录、数据库和口令。要使用自己的标识，可在新库首次启动前复制 config/merchants 下的 JSON，改文件名和内部 slug。文档项按“标题|正文”填写。已有库请在 portfolio 模式登录后台新增商家，记下 slug 后再切换 merchant，重启即可。不要通过清空数据库改标。

```sh
docker compose config -q
docker compose up -d --build
docker compose ps
curl -fsS http://127.0.0.1:3000/api/health
```

Compose 使用具名卷 fde_data。环境变量修改后运行 `docker compose up -d --force-recreate`。不要执行带 -v 的 down，避免移除数据卷。本地没有 Docker 时用下列方式启动，后续修改 .env 需重启服务。

```sh
npm ci
npm run build
npm start -- -H 127.0.0.1 -p 3000
```

## 2　替换品牌和规则

打开 [管理后台](http://127.0.0.1:3000/admin) 输入口令。第一栏修改商家名称、Logo 短文字、主色、行业、业务简介、助手人设与工单字段。联系方式和姓名建议保留这两个字段名。对账列映射可在对账页直接编辑保存。完成后刷新首页，应进入 SOP 助手，看不到作品集导航和方案书。

![品牌设置](docs/brand.png)

在“知识库管理”删除演示政策，上传 UTF-8 的 .md、.txt、.csv 或粘贴文本，单文件不超过 250 KB，最多 500 个片段。用正常询价、折扣、超出知识库的提问逐一检查。工作台会向访问者展示知识片段，请勿上传内部凭据、客户清单和保密资料。

![独立部署效果](docs/merchant.png)

## 3　接通模型

可在“外部通道与 API”逐项保存，也可填写 .env。后台设置按商家覆盖环境变量，留空不变，输入单个减号并保存可恢复全局值。后台保存的凭据存放在服务端数据库中，未做字段级加密，需限制数据库、备份和服务器的访问权限。各商家使用不同群时请把环境里的全局通道留空。

![通道配置](docs/integrations.png)

任选一组作为主模型。根据账户开放的型号修改 LLM_MODEL，数字反查需要支持 Chat Completions 工具调用的模型。模型和群机器人各自独立配置，没填模型密钥也可能真实推送到已经配置的群。

[DeepSeek 配置参考](https://api-docs.deepseek.com/zh-cn/)

```dotenv
LLM_BASE_URL=https://api.deepseek.com/v1
LLM_API_KEY=替换为DeepSeek密钥
LLM_MODEL=deepseek-flash
```

[豆包火山方舟配置参考](https://docs.volcengine.com/docs/ark/models-api?lang=zh)

```dotenv
LLM_BASE_URL=https://ark.cn-beijing.volces.com/api/v3
LLM_API_KEY=替换为方舟密钥
LLM_MODEL=替换为已开通的模型或接入点ID
```

需要向量检索时同时配置 EMBEDDING_BASE_URL、EMBEDDING_API_KEY、EMBEDDING_MODEL。已有 Dify 聊天应用可填 DIFY_API_BASE_URL（含 /v1）和 DIFY_API_KEY，Coze 需 COZE_API_BASE_URL、COZE_BOT_ID 和 COZE_API_TOKEN，随后在 SOP 助手切换提供方。

GEO 附加模型可分别配置 GEO_MODEL_DEEPSEEK_KEY、GEO_MODEL_KIMI_KEY、GEO_MODEL_QWEN_KEY。豆包还需同时配置 GEO_MODEL_DOUBAO_KEY、GEO_MODEL_DOUBAO_BASE_URL、GEO_MODEL_DOUBAO_MODEL。默认限额按真实调用次数计算。一个主模型加四个附加模型，每轮 8 个问题连同生成问题和三份稿件共 44 次请求，可在受控实例将 API_RATE_LIMIT_PER_HOUR 调至 60 或更高。测试按钮与向量请求也计入限额。

## 4　连接飞书、企微与多维表格

[飞书群自定义机器人](https://open.feishu.cn/document/client-docs/bot-v3/add-custom-bot) 在目标群添加后复制完整 Webhook。启用签名校验时同步填写签名密钥，服务器需保持正确时间。企微请填写目标群机器人的完整 Webhook，保留地址中的 key 参数。通用通道向指定 HTTPS 地址 POST 对象，包含 targetId、title、body 和 fields，接收端可按 targetId 去重。

```dotenv
FEISHU_WEBHOOK_URL=https://open.feishu.cn/open-apis/bot/v2/hook/替换为机器人标识
FEISHU_WEBHOOK_SECRET=仅启用签名时填写
WECOM_WEBHOOK_URL=https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=替换为机器人密钥
GENERIC_WEBHOOK_URL=
```

写入多维表格请按以下顺序配置。

1. 在飞书开放平台创建企业自建应用，记录 App ID 与 App Secret。按[新增记录接口](https://open.feishu.cn/document/server-docs/docs/bitable-v1/app-table-record/create)申请应用身份可用的写入权限，例如多维表格编辑管理权限 bitable:app，按租户要求发布并完成审核。
2. 在目标多维表格的分享或文档应用设置中，为该应用授予编辑权。若启用高级权限，还需允许向目标表新增记录。
3. 创建三个**文本列**，列名严格使用 **标题**、**内容**、**关联ID**。将常规表格地址 /base/ 后的标识填为 App Token，table= 后的 tbl 开头标识填为 Table ID。知识库中的表格请先获取实际多维表格的 app_token。
4. 保存四项凭据，再点“发送测试消息”。系统先换取 tenant_access_token 再新增一条实际记录。核对记录及日志。权限错误请分别检查应用授权和目标文档授权，字段错误请检查列名、大小写及列类型。

```dotenv
FEISHU_APP_ID=cli_替换
FEISHU_APP_SECRET=替换
FEISHU_BITABLE_APP_TOKEN=替换
FEISHU_BITABLE_TABLE_ID=tbl替换
```

## 5　验收与发布

- 健康接口仅显示凭据是否已填。保存后逐个点击测试按钮，检查平台中的实际消息或记录，并用一条脱敏咨询验证回答、引用、工单和重推。
- 用小批量已人工复核的交易核对净回款、退款和汇率。查看三张导出表。GEO 仅采信标有实测且成功的结果，检查风险词与品牌事实后再发布。
- 外部通道未配置时工单仅本地入库。部分通道失败时先确认对方没有重复收件，再在“工单与推送日志”重推。日报和 GEO 多维表格推送需要同一标签页先登录后台。
- 默认只监听本机。面向员工使用时请通过受控网络或带身份认证的 HTTPS 反向代理提供访问，保留原 Host，覆盖 X-Forwarded-For，限制上传大小，并为流式响应和多模型请求设置足够超时。先完成数据授权、备份与恢复演练。
