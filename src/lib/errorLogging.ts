import { supabase } from './supabase';

/**
 * Registro de errores en Supabase (`public.error_logs`).
 *
 * - No depende de servicios externos.
 * - Nunca rompe la app: si no hay red o falla el insert, se guarda en una cola
 *   local y se reintenta al volver la conexión.
 * - Deduplica por mensaje para no llenar la tabla con el mismo error repetido.
 */

const QUEUE_KEY = 'dv-error-queue';
const SEEN_KEY = 'dv-error-seen';
const MAX_PER_SESSION = 20;
const MAX_QUEUE = 20;

type ErrorPayload = {
  source: string;
  message: string;
  stack: string | null;
  url: string | null;
  user_agent: string | null;
  app_version: string | null;
  context: Record<string, unknown> | null;
};

let sentThisSession = 0;
let installed = false;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* sin storage: se ignora */
  }
}

/** Convierte cualquier cosa lanzada en un mensaje + stack legibles. */
export function normalizeError(error: unknown): { message: string; stack: string | null } {
  if (error instanceof Error) {
    return { message: error.message || error.name, stack: error.stack ?? null };
  }
  if (typeof error === 'string') {
    return { message: error, stack: null };
  }
  if (error && typeof error === 'object') {
    const obj = error as Record<string, unknown>;
    const message =
      typeof obj.message === 'string'
        ? obj.message
        : (() => {
            try {
              return JSON.stringify(obj);
            } catch {
              return 'Error desconocido';
            }
          })();
    const stack = typeof obj.stack === 'string' ? obj.stack : null;
    return { message, stack };
  }
  return { message: String(error), stack: null };
}

function buildPayload(
  error: unknown,
  source: string,
  context?: Record<string, unknown>,
): ErrorPayload {
  const { message, stack } = normalizeError(error);
  return {
    source,
    message: message.slice(0, 2000),
    stack: stack ? stack.slice(0, 20000) : null,
    url: typeof window !== 'undefined' ? window.location.href.slice(0, 500) : null,
    user_agent: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 500) : null,
    app_version: (import.meta.env.VITE_APP_VERSION || '').slice(0, 50) || null,
    context: context ?? null,
  };
}

function signature(payload: ErrorPayload) {
  return `${payload.source}:${payload.message.slice(0, 160)}`;
}

async function send(payload: ErrorPayload) {
  const { error } = await supabase.from('error_logs').insert(payload);
  return !error;
}

function enqueue(payload: ErrorPayload) {
  const queue = readJson<ErrorPayload[]>(QUEUE_KEY, []);
  queue.push(payload);
  writeJson(QUEUE_KEY, queue.slice(-MAX_QUEUE));
}

/** Reintenta los errores que quedaron pendientes por falta de conexión. */
export async function flushErrorQueue() {
  const queue = readJson<ErrorPayload[]>(QUEUE_KEY, []);
  if (queue.length === 0) return;
  const pending: ErrorPayload[] = [];
  for (const payload of queue) {
    const ok = await send(payload).catch(() => false);
    if (!ok) pending.push(payload);
  }
  writeJson(QUEUE_KEY, pending);
}

/**
 * Registra un error. `source` identifica el origen: render, promise, window,
 * manual, etc.
 */
export async function logError(
  error: unknown,
  options: { source?: string; context?: Record<string, unknown> } = {},
) {
  try {
    const payload = buildPayload(error, options.source || 'manual', options.context);
    const sig = signature(payload);

    // Solo la primera aparición de cada error por sesión.
    const seen = readJson<string[]>(SEEN_KEY, []);
    if (seen.includes(sig)) return;
    if (sentThisSession >= MAX_PER_SESSION) return;

    seen.push(sig);
    writeJson(SEEN_KEY, seen.slice(-100));
    sentThisSession += 1;

    const ok = await send(payload).catch(() => false);
    if (!ok) enqueue(payload);
  } catch (loggingError) {
    console.error('[errorLogging] no se pudo registrar el error', loggingError);
  }
}

/** Captura errores globales de la ventana y promesas no controladas. */
export function installGlobalErrorLogging() {
  if (installed || typeof window === 'undefined') return;
  installed = true;

  window.addEventListener('error', (event) => {
    // Los errores de carga de recursos no traen `error`; se ignoran.
    if (!event.error) return;
    void logError(event.error, {
      source: 'window',
      context: { file: event.filename, line: event.lineno, column: event.colno },
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    void logError(event.reason, { source: 'promise' });
  });

  window.addEventListener('online', () => {
    void flushErrorQueue();
  });

  void flushErrorQueue();
}
