export function split(raw: string) {
  const parts: { content: string; index: number; heading: string }[] = []
  let heading = ''
  for (const [i, p] of raw
    .replace(/\r/g, '')
    .split(/\n\s*\n|\n(?=#)/)
    .entries()) {
    const title = p.match(/^#+\s*([^\n]+)/)
    if (title) heading = title[1].slice(0, 100)
    if (!p.trim()) continue
    for (let n = 0; n < p.length; n += 420) {
      parts.push({ content: p.slice(n, n + 500).trim(), heading, index: i + 1 })
      if (n + 500 >= p.length) break
    }
  }
  return parts
}
