import { requireActive } from './_auth.js'
import { chart } from './_yahoo.js'
import { one, type Req, type Res } from './_http.js'

export default async function handler(req: Req, res: Res) {
  try {
    if (!(await requireActive(req))) return res.status(401).json({ error: 'Faça login e aguarde a liberação do acesso.' })
    const data = await chart(one(req.query.symbol), one(req.query.range) || '1y')
    res.setHeader('Cache-Control', 'private, max-age=10')
    res.status(200).json(data)
  } catch (e) {
    res.status(502).json({ error: e instanceof Error ? e.message : 'Erro' })
  }
}
