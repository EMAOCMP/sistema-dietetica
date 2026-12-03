import { Clock, LogOut, RefreshCw } from 'lucide-react';
import type { Profile } from '../../types';

interface PendingApprovalProps {
  profile: Profile;
  onLogout: () => void | Promise<void>;
}

/**
 * Pantalla que ve un usuario recién registrado hasta que un administrador
 * habilita su acceso. El bloqueo real vive en la base (RLS): aunque esta
 * pantalla se saltee, las políticas `require_approved` impiden operar.
 */
export function PendingApproval({ profile, onLogout }: PendingApprovalProps) {
  return (
    <div
      className="min-h-screen bg-cover bg-center relative flex items-center justify-center p-4"
      style={{
        backgroundImage: `url('https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=1920&q=80')`,
      }}
    >
      <div className="absolute inset-0 bg-white/75 backdrop-blur-sm dark:bg-obsidian-950/85"></div>

      <div className="relative z-10 max-w-md w-full bg-white/80 backdrop-blur-xl rounded-3xl shadow-2xl border border-slate-200/80 ring-1 ring-brand-500/20 overflow-hidden p-6 sm:p-8 dark:bg-obsidian-800/60 dark:border-white/10 text-center">
        <img src="/logo-512.jpg" alt="Vishal Dietética" className="h-16 mx-auto mb-3 object-contain" />

        <div className="w-14 h-14 rounded-2xl bg-amber-500/15 flex items-center justify-center mx-auto mb-4">
          <Clock size={28} className="text-amber-500" />
        </div>

        <h1 className="text-xl font-extrabold text-slate-900 tracking-tight dark:text-white">
          Cuenta pendiente de habilitación
        </h1>
        <p className="text-sm text-slate-500 mt-2 dark:text-zinc-400">
          Tu cuenta <span className="font-semibold text-slate-700 dark:text-zinc-200">{profile.email}</span> fue
          creada correctamente. Un administrador tiene que habilitarla y asignarte un rol antes de que puedas usar el
          sistema.
        </p>

        <div className="mt-6 space-y-3">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="w-full py-3 bg-brand-600 hover:bg-brand-500 text-white font-bold rounded-xl shadow-glow-brand transition duration-200 text-sm cursor-pointer inline-flex items-center justify-center gap-2"
          >
            <RefreshCw size={16} />
            Ya me habilitaron, reintentar
          </button>
          <button
            type="button"
            onClick={() => void onLogout()}
            className="w-full py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition duration-200 text-sm cursor-pointer dark:bg-white/5 dark:hover:bg-white/10 dark:text-zinc-200 inline-flex items-center justify-center gap-2"
          >
            <LogOut size={16} />
            Cerrar sesión
          </button>
        </div>

        <p className="text-[11px] text-slate-400 mt-5 dark:text-zinc-500">
          Si necesitás ayuda, avisale al administrador del local.
        </p>
      </div>
    </div>
  );
}
