import { useState } from 'react'
import { supabase } from '../lib/supabase'

export default function Login() {
  const [email, setEmail] = useState('')
  const [pass, setPass] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  async function entrar(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null)
    const { error } = await supabase!.auth.signInWithPassword({ email, password: pass })
    setBusy(false)
    if (error) setMsg('No pudimos entrar. Revisa el correo y la contraseña.')
  }
  async function enlace() {
    if (!email) return setMsg('Escribe tu correo primero.')
    setBusy(true)
    const { error } = await supabase!.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: location.href } })
    setBusy(false)
    setMsg(error ? 'Ese correo no tiene acceso al fondo.' : 'Te enviamos un enlace de acceso a tu correo.')
  }
  return (
    <div className="grid min-h-full place-items-center px-4">
      <form onSubmit={entrar} className="card w-full max-w-sm p-8">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-violeta to-cian text-lg font-extrabold text-[#fff] shadow-lg shadow-violeta/30">111</div>
        <h1 className="mt-5 text-center text-xl font-bold text-white">Fondo Familiar</h1>
        <p className="mt-1 text-center text-sm text-ink-400">Acceso solo para miembros autorizados</p>
        <label className="mt-6 block text-xs font-semibold text-ink-300">Correo</label>
        <input value={email} onChange={e => setEmail(e.target.value)} type="email" required className="mt-1 w-full rounded-xl border border-white/10 bg-ink-950/70 px-3 py-2.5 text-sm text-white outline-none focus:border-violeta" />
        <label className="mt-4 block text-xs font-semibold text-ink-300">Contraseña</label>
        <input value={pass} onChange={e => setPass(e.target.value)} type="password" className="mt-1 w-full rounded-xl border border-white/10 bg-ink-950/70 px-3 py-2.5 text-sm text-white outline-none focus:border-violeta" />
        <button disabled={busy} className="mt-6 w-full rounded-xl bg-gradient-to-r from-violeta to-cian py-2.5 text-sm font-bold text-[#fff] shadow-lg shadow-violeta/25 disabled:opacity-60">Entrar</button>
        <button type="button" onClick={enlace} disabled={busy} className="mt-3 w-full text-xs font-semibold text-ink-300 hover:text-white">Prefiero recibir un enlace por correo</button>
        {msg && <p className="mt-4 text-center text-xs text-ambar">{msg}</p>}
      </form>
    </div>
  )
}
