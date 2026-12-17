export function grams(s: string) {
  return (s.toLowerCase().match(/[a-z0-9]+|[\u3400-\u9fff]+/g) || []).flatMap((t) =>
    /^[a-z0-9]/.test(t) || t.length === 1 ? [t] : Array.from(t.slice(1), (_, i) => t.slice(i, i + 2)),
  )
}
function cosine(a: number[], b: number[]) {
  if (!a.length || a.length !== b.length) return 0
  return a.reduce((s, v, i) => s + v * b[i], 0) / (Math.hypot(...a) * Math.hypot(...b) || 1)
}
type Part = { id: string; keywords: string; content: string; embeddingJson: string | null }
export function retrieve<T extends Part>(chunks: T[], query: string, vector: number[] = []) {
  const q = [
    ...new Set(
      grams(query.replace(/多少钱|价格|费用|怎么收费|多钱/g, ' 报价 ').replace(/多久/g, ' 周期 ')),
    ),
  ]
  const docs = chunks.map((c) => grams(c.keywords + ' ' + c.content))
  const avg = docs.reduce((s, d) => s + d.length, 0) / docs.length || 1
  const weights = q.map((w) =>
    Math.log(1 + (docs.length + 1) / (docs.filter((d) => d.includes(w)).length + 0.5)),
  )
  return chunks
    .map((c, i) => {
      let sum = 0
      q.forEach((w, j) => {
        const f = docs[i].filter((x) => x === w).length
        sum += (weights[j] * f * 2.2) / (f + 1.2 * (0.25 + (0.75 * docs[i].length) / avg))
      })
      const bm = 1 - Math.exp(-sum / 3),
        v = cosine(vector, JSON.parse(c.embeddingJson || '[]'))
      return { ...c, score: Math.round(100 * Math.max(bm, bm * 0.45 + Math.max(0, v - 0.45) * 1.4)) }
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
}
