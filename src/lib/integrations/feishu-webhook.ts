import { createHmac } from 'node:crypto'
export const sign = (timestamp: string, secret: string) =>
  createHmac('sha256', timestamp + '\n' + secret)
    .update('')
    .digest('base64')
export function card(title: string, text: string, secret?: string) {
  const timestamp = String(Math.floor(Date.now() / 1000))
  return {
    ...(secret ? { timestamp, sign: sign(timestamp, secret) } : {}),
    msg_type: 'interactive',
    card: {
      header: { template: 'turquoise', title: { tag: 'plain_text', content: title } },
      elements: [{ tag: 'div', text: { tag: 'plain_text', content: text.slice(0, 3000) } }],
    },
  }
}
