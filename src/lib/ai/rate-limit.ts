import { AsyncLocalStorage } from 'node:async_hooks'
const state = globalThis as typeof globalThis & { fdeCalls?: Map<string, number[]> }
const calls = (state.fdeCalls ??= new Map<string, number[]>())
export const scope = new AsyncLocalStorage<string>()
export class Problem extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message)
  }
}
export function charge(bucket = 'model', limit = Number(process.env.API_RATE_LIMIT_PER_HOUR) || 30) {
  const key = bucket + ':' + (scope.getStore() || 'local'),
    now = Date.now()
  if (calls.size > 5000) for (const [k, v] of calls) if (v.at(-1)! < now - 3600000) calls.delete(k)
  const times = (calls.get(key) || []).filter((n) => n > now - 3600000)
  if (times.length >= limit) throw new Problem('本小时调用次数已达上限，请稍后再试', 429)
  calls.set(key, [...times, now])
}
