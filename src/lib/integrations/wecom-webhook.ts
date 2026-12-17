export function wecom(title: string, body: string) {
  return {
    msgtype: 'markdown',
    markdown: { content: '## ' + title + '\n' + body.replace(/[<>@]/g, '').slice(0, 1100) },
  }
}
