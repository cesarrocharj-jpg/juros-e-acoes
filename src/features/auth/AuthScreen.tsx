import { useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'

export function AuthScreen() {
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    if (mode === 'login') {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) setMsg({ ok: false, text: error.message === 'Invalid login credentials' ? 'E-mail ou senha incorretos.' : error.message })
    } else {
      const { data, error } = await supabase.auth.signUp({ email, password })
      if (error) setMsg({ ok: false, text: error.message })
      else if (!data.session) setMsg({ ok: true, text: 'Conta criada. Confirme o e-mail que enviamos e depois entre. O acesso só é liberado pelo administrador.' })
    }
    setBusy(false)
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-4 p-5">
      <h1 className="text-center text-2xl font-bold">📈 Juros &amp; Ações</h1>
      <form onSubmit={submit} className="panel flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{mode === 'login' ? 'Entrar' : 'Criar conta'}</h2>
        <label className="text-sm text-slate-400">E-mail
          <input className="input mt-1" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="text-sm text-slate-400">Senha
          <input className="input mt-1" type="password" required minLength={8} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {msg && <p className={msg.ok ? 'text-sm text-emerald-400' : 'text-sm text-red-400'}>{msg.text}</p>}
        <button className="btn" disabled={busy}>{busy ? 'Aguarde…' : mode === 'login' ? 'Entrar' : 'Criar conta'}</button>
        <button type="button" className="text-sm text-slate-400 underline" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setMsg(null) }}>
          {mode === 'login' ? 'Não tenho conta' : 'Já tenho conta'}
        </button>
      </form>
    </div>
  )
}
