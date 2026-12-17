import OpenAI from 'openai'
import { z } from 'zod'
import { Config } from '../settings'
import { charge, Problem } from './rate-limit'
export function model(c: Config) {
  charge()
  return new OpenAI({
    apiKey: c.LLM_API_KEY,
    baseURL: c.LLM_BASE_URL || 'https://api.deepseek.com/v1',
    timeout: 45000,
    maxRetries: 0,
  })
}
export async function ask(c: Config, system: string, input: unknown) {
  const res = await model(c).chat.completions.create({
    model: c.LLM_MODEL || 'deepseek-flash',
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: JSON.stringify(input) },
    ],
    max_tokens: 3500,
  })
  return z.string().trim().min(1).parse(res.choices[0]?.message.content)
}
export async function structured<T extends z.ZodTypeAny>(
  c: Config,
  prompt: string,
  input: unknown,
  schema: T,
): Promise<z.infer<T>> {
  const raw = await ask(c, prompt + ' 只返回合法 JSON，不要代码围栏。', input)
  try {
    return schema.parse(JSON.parse(raw.replace(/^```(json)?|\s*```$/gi, '')))
  } catch {
    throw new Problem('模型返回格式不符合约定，请重试或检查模型配置', 502)
  }
}
export async function embed(c: Config, input: string[]) {
  if (!c.EMBEDDING_API_KEY || !c.EMBEDDING_MODEL) return []
  const res = await model({
    ...c,
    LLM_API_KEY: c.EMBEDDING_API_KEY,
    LLM_BASE_URL: c.EMBEDDING_BASE_URL || c.LLM_BASE_URL,
  }).embeddings.create({ model: c.EMBEDDING_MODEL, input })
  return z
    .array(z.array(z.number()).nonempty())
    .length(input.length)
    .parse(res.data.map((d) => d.embedding))
}
