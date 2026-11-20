import { useState } from 'react';
import { Bell, Warning, Clock, CloudSlash, CheckCircle } from '@phosphor-icons/react';
import { useNotifications } from './useNotifications';

interface NotificationsPanelProps {
  onNavigate: (tab: string) => void;
}

export function NotificationsPanel({ onNavigate }: NotificationsPanelProps) {
  const { notifications, loading, refresh } = useNotifications();
  const [open, setOpen] = useState(false);

  const severityStyles: Record<string, string> = {
    critical: 'bg-red-100 text-red-700 dark:bg-red-500/10 dark:text-red-400',
    warning: 'bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400',
    info: 'bg-sky-100 text-sky-700 dark:bg-sky-500/10 dark:text-sky-400',
  };

  const severityIcon = (s: string) => {
    if (s === 'critical') return <Warning size={18} weight="fill" />;
    if (s === 'warning') return <Clock size={18} weight="fill" />;
    return <CloudSlash size={18} weight="fill" />;
  };

  return (
    <div data-tour="notifications" className="relative">
      <button
        onClick={() => { setOpen((o) => !o); if (!open) refresh(); }}
        className="relative p-2 rounded-full text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer dark:text-zinc-400 dark:hover:text-white dark:hover:bg-white/5"
        title="Notificaciones"
        aria-label="Notificaciones"
        aria-expanded={open}
      >
        {/* Mismo latido que el ícono de Stock Crítico cuando hay alertas pendientes. */}
        <Bell size={19} weight="fill" className={notifications.length > 0 ? 'pulse-alert' : ''} />
        {notifications.length > 0 && (
          <span className="absolute top-0.5 right-0.5 bg-accent-orange text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full border-2 border-[#f4f7f6] dark:border-obsidian-950">
            {notifications.length}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full mt-2 z-50 w-80 max-w-[calc(100vw-1rem)] origin-top-right animate-in fade-in-0 zoom-in-95 duration-200">
            <div className="bg-white dark:bg-[#1F1F1F] rounded-2xl shadow-xl border border-slate-200 dark:border-[#333333] overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-[#333333]">
                <h4 className="font-bold text-slate-900 dark:text-white text-sm">Notificaciones</h4>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 dark:bg-white/5 dark:text-slate-400">
                  {notifications.length}
                </span>
              </div>

              <div className="max-h-80 overflow-y-auto">
                {loading ? (
                  <div className="p-4 space-y-2">
                    {[0, 1].map((i) => (
                      <div key={i} className="h-14 bg-slate-100 dark:bg-white/5 rounded-xl animate-pulse" />
                    ))}
                  </div>
                ) : notifications.length === 0 ? (
                  <div className="p-6 text-center">
                    <CheckCircle size={32} weight="fill" className="mx-auto text-emerald-500 mb-2" />
                    <p className="font-bold text-slate-800 dark:text-white text-sm">Todo al día</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">No hay alertas pendientes</p>
                  </div>
                ) : (
                  notifications.map((n) => (
                    <button
                      key={n.id}
                      onClick={() => { setOpen(false); onNavigate(n.tab); }}
                      className="w-full flex items-start gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-white/5 transition text-left cursor-pointer border-b border-slate-50 dark:border-white/5 last:border-0"
                    >
                      <span className={`p-2 rounded-xl shrink-0 ${severityStyles[n.severity]}`}>
                        {severityIcon(n.severity)}
                      </span>
                      <span className="min-w-0">
                        <span className="block font-bold text-slate-800 dark:text-white text-sm">{n.title}</span>
                        <span className="block text-xs text-slate-500 dark:text-slate-400 truncate">{n.detail}</span>
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
