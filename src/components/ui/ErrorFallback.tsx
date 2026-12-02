/** Pantalla de respaldo cuando un error de render tumba la app. */
export function ErrorFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6 dark:bg-slate-900">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <h1 className="mb-2 text-lg font-semibold text-slate-900 dark:text-slate-100">
          Algo salió mal
        </h1>
        <p className="mb-5 text-sm text-slate-600 dark:text-slate-300">
          La aplicación tuvo un error inesperado y quedó registrado para que podamos revisarlo.
          Probá recargar la página; si vuelve a pasar, avisanos.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
          >
            Recargar página
          </button>
          <button
            type="button"
            onClick={() => window.location.assign('/')}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Ir al inicio
          </button>
        </div>
      </div>
    </div>
  )
}
