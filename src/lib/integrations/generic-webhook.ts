export function redact(s: string) {
  return s
    .replace(/https?:\/\/\S+|[\w.-]+@[\w.-]+|(?:sk-|Bearer )[\w.-]+/gi, '***')
    .replace(/(1\d{2})\d{4}(\d{4})/g, '$1****$2')
}
export async function post(url: string, body: object, token?: string) {
  const r = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  })
  const data = await r.json().catch(() => ({}))
  return { statusCode: r.status, ok: r.ok, data }
}
