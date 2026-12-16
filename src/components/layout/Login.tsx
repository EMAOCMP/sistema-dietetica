import React, { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { Eye, EyeOff, Lock, Mail, User } from 'lucide-react';

type AuthMode = 'signin' | 'signup' | 'forgot';

export function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mode, setMode] = useState<AuthMode>('signin');
  const [fullName, setFullName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(null);

    try {
      if (mode === 'forgot') {
        const redirectTo = `${window.location.origin}${window.location.pathname}`;
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
        if (resetError) throw resetError;
        setSuccess('Si el correo está registrado, vas a recibir un enlace para crear una nueva contraseña. Revisá también spam.');
        return;
      }

      if (mode === 'signup') {
        const { error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              full_name: fullName || 'Usuario',
            },
          },
        });
        if (signUpError) throw signUpError;

        setSuccess('Cuenta creada. Revisá tu correo para confirmarla y pedile al administrador que habilite tu acceso.');
        setMode('signin');
        setPassword('');
        return;
      }

      const { error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (signInError) throw signInError;
    } catch (err: any) {
      const msg = err?.message || 'Ocurrió un error en la autenticación';
      setError(msg === 'Invalid login credentials' ? 'Correo o contraseña incorrectos.' : msg);
    } finally {
      setLoading(false);
    }
  };

  const inputCls =
    'w-full pl-10 pr-4 py-3 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500/40 focus:border-brand-500 focus:outline-none text-slate-900 text-sm shadow-sm placeholder-slate-400 dark:bg-obsidian-900 dark:border-obsidian-600 dark:text-white dark:placeholder-zinc-600';

  return (
    <div
      className="min-h-screen bg-cover bg-center relative flex items-center justify-center p-4"
      style={{
        backgroundImage: `url('https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=1920&q=80')`,
      }}
    >
      <div className="absolute inset-0 bg-white/75 backdrop-blur-sm dark:bg-obsidian-950/85"></div>

      <div className="relative z-10 max-w-md w-full bg-white/80 backdrop-blur-xl rounded-3xl shadow-2xl border border-slate-200/80 ring-1 ring-brand-500/20 overflow-hidden p-6 sm:p-8 dark:bg-obsidian-800/60 dark:border-white/10">
        <div className="text-center mb-6 sm:mb-8">
          <img src="/logo-512.jpg" alt="Vishal Dietética" className="h-16 mx-auto mb-3 object-contain" />
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight dark:text-white">Dietética Vishal</h1>
          <p className="text-slate-500 text-xs font-semibold uppercase tracking-wider mt-1 dark:text-zinc-400">Control de Stock y Ventas</p>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-600 rounded-xl text-sm font-medium dark:bg-red-500/10 dark:border-red-500/30 dark:text-red-400">
            {error}
          </div>
        )}
        {success && (
          <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl text-sm font-medium dark:bg-emerald-500/10 dark:border-emerald-500/30 dark:text-emerald-400">
            {success}
          </div>
        )}

        <form onSubmit={handleAuth} className="space-y-4">
          {mode === 'signup' && (
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wide mb-1 dark:text-zinc-400">Nombre Completo</label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400 dark:text-zinc-400">
                  <User size={18} />
                </span>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className={inputCls}
                  placeholder="Juan Pérez"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wide mb-1 dark:text-zinc-400">Correo Electrónico</label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400 dark:text-zinc-400">
                <Mail size={18} />
              </span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputCls}
                placeholder="admin@dietetica.com"
              />
            </div>
          </div>

          {mode !== 'forgot' && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wide dark:text-zinc-400">Contraseña</label>
                {mode === 'signin' && (
                  <button
                    type="button"
                    onClick={() => { setMode('forgot'); setError(null); setSuccess(null); }}
                    className="text-[11px] font-bold text-brand-600 hover:text-brand-700 dark:text-brand-400 dark:hover:text-brand-300 cursor-pointer"
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                )}
              </div>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400 dark:text-zinc-400">
                  <Lock size={18} />
                </span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={`${inputCls} pr-12`}
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 px-3 flex items-center cursor-pointer"
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                >
                  {showPassword ? <EyeOff size={16} className="text-slate-400 dark:text-zinc-400" /> : <Eye size={16} className="text-slate-400 dark:text-zinc-400" />}
                </button>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 bg-brand-600 hover:bg-brand-500 text-white font-bold rounded-xl shadow-glow-brand transition duration-200 disabled:opacity-50 text-base cursor-pointer"
          >
            {loading ? 'Procesando...' : mode === 'signup' ? 'Crear cuenta' : mode === 'forgot' ? 'Enviar enlace de recuperación' : 'Iniciar Sesión'}
          </button>
        </form>

        <div className="mt-6 text-center space-y-2">
          {mode === 'forgot' ? (
            <>
              <button
                type="button"
                onClick={() => { setMode('signin'); setError(null); setSuccess(null); }}
                className="text-sm text-brand-600 hover:text-brand-700 hover:underline font-bold transition cursor-pointer dark:text-brand-400 dark:hover:text-brand-300"
              >
                Volver a iniciar sesión
              </button>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                Si no recibís el correo, pedile al administrador que revise el usuario en Supabase.
              </p>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setMode(mode === 'signup' ? 'signin' : 'signup');
                  setError(null);
                  setSuccess(null);
                }}
                className="text-sm text-brand-600 hover:text-brand-700 hover:underline font-bold transition cursor-pointer dark:text-brand-400 dark:hover:text-brand-300"
              >
                {mode === 'signup' ? '¿Ya tenés cuenta? Inicia sesión' : '¿Sos nuevo? Creá tu cuenta'}
              </button>
              {mode === 'signup' && (
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  La cuenta queda pendiente hasta que el administrador habilite tu acceso.
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}