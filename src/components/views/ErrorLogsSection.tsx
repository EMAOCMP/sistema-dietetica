import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import type { Profile } from '../../types';
import { isAdmin } from '../../lib/permissions';
import { AlertTriangle, Check, ChevronDown, Loader2, RefreshCw, Trash2 } from 'lucide-react';

type Filter = 'pending' | 'all' | 'resolved';

interface ErrorLogRow {
  id: number;
  created_at: string;
  source: string;
  message: string;
  stack: string | null;
  url: string | null;
  app_version: string | null;
  context: Record<string, unknown> | null;
  resolved: boolean;
  profile: { email: string | null; full_name: string | null; role: string | null } | null;
}

const SOURCE_LABEL: Record<string, string> = {
  render: 'Pantalla',
  promise: 'Promesa',
  window: 'Ventana',
  manual: 'Manual',
};

const SOURCE_STYLE: Record<string, string> = {
  render: 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300',
  promise: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  window: 'bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300',
  manual: 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-zinc-300',
};

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Sección de Configuración: errores registrados en `public.error_logs`.
 * Solo se muestra a administradores (coincide con la RLS de la tabla).
 */
export function ErrorLogsSection({
  currentUser,
  showToast,
}: {
  currentUser: Profile | null;
  showToast?: (msg: string, kind?: 'info' | 'success' | 'warning' | 'error') => void;
}) {
  const admin = isAdmin(currentUser?.role);
  const [logs, setLogs] = useState<ErrorLogRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<Filter>('pending');
  const [expanded, setExpanded] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!admin) return;
    setLoading(true);
    let query = supabase
      .from('error_logs')
      .select('*, profile:profiles(email, full_name, role)')
      .order('created_at', { ascending: false })
      .limit(50);

    if (filter === 'pending') query = query.eq('resolved', false);
    if (filter === 'resolved') query = query.eq('resolved', true);

    const { data, error } = await query;
    setLoading(false);

    if (error) {
      showToast?.(`No se pudieron cargar los errores: ${error.message}`, 'error');
      return;
    }
    setLogs((data ?? []) as unknown as ErrorLogRow[]);
  }, [admin, filter, showToast]);

  useEffect(() => {
    // La carga es asíncrona y actualiza estado externo (Supabase).
    // eslint-disable-next-line react/set-state-in-effect
    void load();
  }, [load]);

  if (!admin) return null;

  const toggleResolved = async (row: ErrorLogRow) => {
    setBusy(true);
    const { error } = await supabase
      .from('error_logs')
      .update({ resolved: !row.resolved })
      .eq('id', row.id);
    setBusy(false);
    if (error) {
      showToast?.(`No se pudo actualizar: ${error.message}`, 'error');
      return;
    }
    void load();
  };

  const removeOne = async (row: ErrorLogRow) => {
    if (!window.confirm('¿Borrar este error? No se puede deshacer.')) return;
    setBusy(true);
    const { error } = await supabase.from('error_logs').delete().eq('id', row.id);
    setBusy(false);
    if (error) {
      showToast?.(`No se pudo borrar: ${error.message}`, 'error');
      return;
    }
    showToast?.('Error borrado.', 'success');
    void load();
  };

  const clearResolved = async () => {
    if (!window.confirm('¿Borrar todos los errores marcados como resueltos?')) return;
    setBusy(true);
    const { error } = await supabase.from('error_logs').delete().eq('resolved', true);
    setBusy(false);
    if (error) {
      showToast?.(`No se pudo limpiar: ${error.message}`, 'error');
      return;
    }
    showToast?.('Errores resueltos eliminados.', 'success');
    void load();
  };

  return (
    <section className="bg-white dark:bg-[#1F1F1F] rounded-3xl border border-slate-200 dark:border-[#333333] p-4 sm:p-5 space-y-3 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
          <AlertTriangle size={14} /> Errores de la aplicación
        </p>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            title="Actualizar"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-white/10 transition cursor-pointer disabled:opacity-40"
          >
            {loading ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
          </button>
          <button
            type="button"
            onClick={() => void clearResolved()}
            disabled={busy}
            className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10 transition cursor-pointer disabled:opacity-40"
          >
            Borrar resueltos
          </button>
        </div>
      </div>

      <p className="text-xs text-slate-500 dark:text-zinc-400">
        Errores que la app registró sola: fallos de pantalla, promesas sin manejar y errores
        del navegador. Se ven acá y también en la tabla <b>error_logs</b> de Supabase.
      </p>

      <div className="flex flex-wrap gap-1.5">
        {([
          { id: 'pending', label: 'Sin resolver' },
          { id: 'all', label: 'Todos' },
          { id: 'resolved', label: 'Resueltos' },
        ] as const).map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => setFilter(option.id)}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
              filter === option.id
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/10 dark:text-zinc-300 dark:hover:bg-white/15'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {loading && logs.length === 0 ? (
        <p className="text-sm text-slate-400 text-center py-4">Cargando…</p>
      ) : logs.length === 0 ? (
        <p className="text-sm text-slate-400 text-center py-4">
          {filter === 'pending' ? 'No hay errores sin resolver. 🎉' : 'Sin errores para mostrar.'}
        </p>
      ) : (
        <div className="space-y-2">
          {logs.map((row) => {
            const isOpen = expanded === row.id;
            return (
              <div
                key={row.id}
                className={`rounded-xl border p-3 text-sm transition ${
                  row.resolved
                    ? 'border-slate-100 bg-slate-50 dark:border-[#333333] dark:bg-[#232323]'
                    : 'border-red-200 bg-red-50/60 dark:border-red-500/30 dark:bg-red-500/5'
                }`}
              >
                <div className="flex flex-wrap items-center gap-1.5 mb-1">
                  <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-black uppercase ${SOURCE_STYLE[row.source] ?? SOURCE_STYLE.manual}`}>
                    {SOURCE_LABEL[row.source] ?? row.source}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-400">
                    {formatDate(row.created_at)}
                  </span>
                  {row.profile?.email && (
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 truncate max-w-[220px]">
                      {row.profile.email}
                      {row.profile.role ? ` · ${row.profile.role}` : ''}
                    </span>
                  )}
                  {!row.profile?.email && (
                    <span className="text-[11px] font-semibold text-slate-400">visitante</span>
                  )}
                  {row.resolved && (
                    <span className="px-1.5 py-0.5 rounded-md text-[10px] font-black uppercase bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                      Resuelto
                    </span>
                  )}
                </div>

                <p className="font-semibold text-slate-800 dark:text-slate-100 break-words">
                  {row.message}
                </p>

                <div className="flex flex-wrap items-center gap-2 mt-1.5">
                  <button
                    type="button"
                    onClick={() => setExpanded(isOpen ? null : row.id)}
                    className="text-[11px] font-bold text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white flex items-center gap-0.5 cursor-pointer"
                  >
                    <ChevronDown size={13} className={isOpen ? 'rotate-180 transition-transform' : 'transition-transform'} />
                    {isOpen ? 'Ocultar detalle' : 'Ver detalle'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggleResolved(row)}
                    disabled={busy}
                    className="text-[11px] font-bold text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 flex items-center gap-0.5 cursor-pointer disabled:opacity-40"
                  >
                    <Check size={13} /> {row.resolved ? 'Reabrir' : 'Marcar resuelto'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeOne(row)}
                    disabled={busy}
                    className="text-[11px] font-bold text-red-500 hover:text-red-700 flex items-center gap-0.5 cursor-pointer disabled:opacity-40"
                  >
                    <Trash2 size={13} /> Borrar
                  </button>
                </div>

                {isOpen && (
                  <div className="mt-2 space-y-1.5">
                    {row.url && (
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 break-all">
                        <b>URL:</b> {row.url}
                      </p>
                    )}
                    {row.app_version && (
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                        <b>Versión:</b> {row.app_version}
                      </p>
                    )}
                    {row.stack && (
                      <pre className="text-[10px] leading-tight bg-slate-900 text-slate-100 rounded-lg p-2 overflow-x-auto whitespace-pre-wrap break-words max-h-56">
                        {row.stack}
                      </pre>
                    )}
                    {row.context && (
                      <pre className="text-[10px] leading-tight bg-slate-100 dark:bg-[#1a1a1a] text-slate-600 dark:text-zinc-300 rounded-lg p-2 overflow-x-auto whitespace-pre-wrap break-words max-h-40">
                        {JSON.stringify(row.context, null, 2)}
                      </pre>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
