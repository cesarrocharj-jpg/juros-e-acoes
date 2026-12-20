import { requireActive } from './_auth.js'
import { search } from './_yahoo.js'
import { one, type Req, type Res } from './_http.js'

export default async function handler(req: Req, res: Res) {
  try {
    if (!(await requireActive(req))) return res.status(401).json({ error: 'Faça login e aguarde a liberação do acesso.' })
    res.setHeader('Cache-Control', 'private, max-age=60')
    res.status(200).json(await search(one(req.query.q)))
  } catch (e) {
    res.status(502).json({ error: e instanceof Error ? e.message : 'Erro' })
  }
}
