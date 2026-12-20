import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { configured, supabase, type Profile } from './lib/supabase'
import { AuthScreen } from './features/auth/AuthScreen'
import { Market } from './features/market/Market'
import { Calculator } from './features/calc/Calculator'
import { Plan } from './features/plan/Plan'
import { Portfolio } from './features/portfolio/Portfolio'
import { Admin } from './features/admin/Admin'
import type { CalcParams } from './lib/calc'

type Tab = 'mercado' | 'carteira' | 'plano' | 'calc' | 'admin'

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined)
  const [tab, setTab] = useState<Tab>('mercado')
  const [seed, setSeed] = useState<Partial<CalcParams> | null>(null)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const uid = session?.user.id
  useEffect(() => {
    if (!uid) { setProfile(session === null ? null : undefined); return }
    supabase.from('profiles').select('*').eq('id', uid).maybeSingle().then(({ data }) => {
      setProfile((data as Profile | null) ?? null)
      if (data?.status === 'active') void supabase.rpc('touch_last_seen')
    })
  }, [uid, session])

  if (!configured) {
    return <p className="p-6 text-red-400">Configure VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY (veja .env.example).</p>
  }
  if (session === undefined || (session && profile === undefined)) return <p className="p-6 text-slate-400">Carregando…</p>
  if (!session) return <AuthScreen />

  const signOut = () => void supabase.auth.signOut()
  if (!profile || profile.status !== 'active') {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 p-5 text-center">
        <h1 className="text-2xl font-bold">📈 Juros &amp; Ações</h1>
        <div className="panel">
          {profile?.status === 'blocked'
            ? <p>Seu acesso está bloqueado. Fale com o administrador.</p>
            : <p>Cadastro recebido. Seu acesso será liberado pelo administrador. Volte em breve.</p>}
        </div>
        <button className="btn-ghost" onClick={signOut}>Sair</button>
      </div>
    )
  }

  const tabs: [Tab, string][] = [['mercado', 'Mercado'], ['carteira', 'Carteira'], ['plano', 'Meu plano'], ['calc', 'Calculadora'], ...(profile.is_admin ? ([['admin', 'Admin']] as [Tab, string][]) : [])]
  return (
    <>
      <header className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b border-slate-700/60 bg-[#0b1220] px-5 py-3">
        <h1 className="text-lg font-bold">📈 Juros &amp; Ações</h1>
        <nav className="flex items-center gap-1.5">
          {tabs.map(([k, label]) => (
            <button key={k} onClick={() => setTab(k)} className={`rounded-lg border px-3.5 py-2 text-sm ${tab === k ? 'border-blue-500 bg-blue-500 text-white' : 'border-slate-700/60 text-slate-400'}`}>{label}</button>
          ))}
          <button className="btn-ghost ml-2" onClick={signOut}>Sair</button>
        </nav>
      </header>
      <main className="mx-auto max-w-6xl p-4 md:p-5">
        {tab === 'mercado' && <Market userId={profile.id} onSimulate={(p) => { setSeed(p); setTab('calc') }} />}
        {tab === 'carteira' && <Portfolio userId={profile.id} />}
        {tab === 'plano' && <Plan />}
        {tab === 'calc' && <Calculator userId={profile.id} seed={seed} />}
        {tab === 'admin' && profile.is_admin && <Admin selfId={profile.id} />}
      </main>
    </>
  )
}
