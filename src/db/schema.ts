import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core'
const base = () => ({ id: text().primaryKey(), createdAt: text().notNull() })
export const merchants = sqliteTable('merchants', {
  ...base(),
  slug: text().notNull().unique(),
  name: text().notNull(),
  industry: text().notNull(),
  logoText: text().notNull(),
  description: text().notNull(),
  primaryColor: text().notNull(),
  systemPrompt: text().notNull(),
  ticketSchemaJson: text().notNull(),
  reconMappingJson: text().notNull(),
  integrationsJson: text().notNull(),
  updatedAt: text().notNull(),
})
const tenant = () => ({
  ...base(),
  merchantId: text()
    .notNull()
    .references(() => merchants.id, { onDelete: 'cascade' }),
})
export const docs = sqliteTable('kb_documents', {
  ...tenant(),
  owner: text().notNull(),
  title: text().notNull(),
  category: text().notNull(),
  sourceType: text().notNull(),
  rawContent: text().notNull(),
  chunkCount: integer().notNull(),
})
export const chunks = sqliteTable('kb_chunks', {
  ...tenant(),
  documentId: text()
    .notNull()
    .references(() => docs.id, { onDelete: 'cascade' }),
  chunkIndex: integer().notNull(),
  content: text().notNull(),
  keywords: text().notNull(),
  embeddingJson: text(),
})
const owned = () => ({ ...tenant(), owner: text().notNull() })
export const tickets = sqliteTable('tickets', {
  ...owned(),
  customerName: text().notNull(),
  contact: text().notNull(),
  summary: text().notNull(),
  urgency: text().notNull(),
  needsHuman: integer({ mode: 'boolean' }).notNull(),
  extractedFieldsJson: text().notNull(),
  conversationSnippet: text().notNull(),
  status: text().notNull(),
  pushStatus: text().notNull(),
  pushResponseJson: text().notNull(),
})
export const logs = sqliteTable('integration_logs', {
  ...tenant(),
  channel: text().notNull(),
  targetId: text().notNull(),
  payloadJson: text().notNull(),
  statusCode: integer().notNull(),
  success: integer({ mode: 'boolean' }).notNull(),
  errorMessage: text().notNull(),
})
export const batches = sqliteTable('recon_batches', {
  ...owned(),
  batchName: text().notNull(),
  summaryJson: text().notNull(),
  recordsJson: text().notNull(),
  anomaliesJson: text().notNull(),
  rawTablesSummaryJson: text().notNull(),
})
export const reports = sqliteTable('geo_reports', {
  ...owned(),
  brandName: text().notNull(),
  industry: text().notNull(),
  sellingPoints: text().notNull(),
  competitorsJson: text().notNull(),
  promptsJson: text().notNull(),
  evaluationJson: text().notNull(),
  generatedContentsJson: text().notNull(),
  complianceReportJson: text().notNull(),
})
export const tables = [merchants, docs, chunks, tickets, logs, batches, reports]
export type Merchant = typeof merchants.$inferSelect
