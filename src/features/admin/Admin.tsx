import { useCallback, useEffect, useState } from 'react'
import { supabase, type Profile } from '../../lib/supabase'

const label = { pending: 'Aguardando', active: 'Liberado', blocked: 'Bloqueado' } as const
const tone = { pending: 'text-amber-400', active: 'text-emerald-400', blocked: 'text-red-400' } as const

export function Admin({ selfId }: { selfId: string }) {
  const [rows, setRows] = useState<Profile[]>([])
  const [err, setErr] = useState('')
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('profiles').select('*').order('created_at', { ascending: false })
    if (error) setErr('Não foi possível carregar os usuários.')
    else setRows(data as Profile[])
  }, [])
  useEffect(() => { void load() }, [load])

  async function set(id: string, status: Profile['status']) {
    setErr('')
    const { error } = await supabase.rpc('admin_set_status', { target: id, new_status: status })
    if (error) setErr(error.message)
    void load()
  }
  const count = (s: Profile['status']) => rows.filter((r) => r.status === s).length

  return (
    <section>
      <div className="mb-4 grid grid-cols-3 gap-3">
        {(['pending', 'active', 'blocked'] as const).map((s) => (
          <div key={s} className="panel"><span className="text-xs text-slate-400">{label[s]}</span><b className={`block text-2xl ${tone[s]}`}>{count(s)}</b></div>
        ))}
      </div>
      {err && <p className="mb-2 text-sm text-red-400">{err}</p>}
      <div className="panel overflow-auto">
        <table className="w-full border-collapse text-sm">
          <thead><tr className="text-left text-slate-400"><th className="p-2">E-mail</th><th className="p-2">Status</th><th className="p-2">Cadastro</th><th className="p-2">Último acesso</th><th className="p-2" /></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-slate-700/60">
                <td className="p-2">{r.email}{r.is_admin && <span className="ml-2 text-xs text-blue-400">admin</span>}</td>
                <td className={`p-2 ${tone[r.status]}`}>{label[r.status]}</td>
                <td className="p-2">{new Date(r.created_at).toLocaleDateString('pt-BR')}</td>
                <td className="p-2">{r.last_seen_at ? new Date(r.last_seen_at).toLocaleString('pt-BR') : '–'}</td>
                <td className="space-x-2 p-2 text-right">
                  {r.id !== selfId && (r.status !== 'active' ? <button className="btn-ghost" onClick={() => void set(r.id, 'active')}>Liberar</button> : null)}
                  {r.id !== selfId && (r.status !== 'blocked' ? <button className="btn-ghost" onClick={() => void set(r.id, 'blocked')}>Bloquear</button> : null)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-400">O painel mostra só contas e acesso. As listas e simulações de cada usuário não aparecem aqui.</p>
    </section>
  )
}
