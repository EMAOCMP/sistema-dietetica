import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { AlertTriangle, CheckCircle2, ClipboardPaste, FileText, Image as ImageIcon, Loader2, ScanText, UploadCloud } from 'lucide-react';
import { ModalShell } from './ModalShell';
import { supabase } from '../../lib/supabase';
import { parseTransferReceipt, type ParsedTransferReceipt } from '../../lib/transferReceipt';
import { extractReceiptText, receiptFileKind, validateReceiptFile } from '../../lib/receiptFile';

export interface TransferReceiptApply {
  reference: string;
  bank: string | null;
  cbu: string | null;
  cuit: string | null;
  amount: number | null;
  date: string | null;
}

interface DuplicateSale {
  id: string;
  receipt_number: string | null;
  created_at: string | null;
  customer_name: string | null;
  status: string | null;
}

interface TransferReceiptModalProps {
  saleTotal: number;
  onClose: () => void;
  onApply: (data: TransferReceiptApply) => void;
}

const money = (value: number) =>
  value.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const saleLabel = (sale: DuplicateSale) =>
  sale.receipt_number ? `N° ${sale.receipt_number}` : `#${sale.id.slice(0, 8).toUpperCase()}`;

export function TransferReceiptModal({ saleTotal, onClose, onApply }: TransferReceiptModalProps) {
  const [text, setText] = useState('');
  const [parsed, setParsed] = useState<ParsedTransferReceipt | null>(null);
  const [referenceDraft, setReferenceDraft] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const [duplicate, setDuplicate] = useState<DuplicateSale | null>(null);
  const [fileBusy, setFileBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [progressPct, setProgressPct] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [sourceKind, setSourceKind] = useState<'pdf' | 'image' | null>(null);
  const [usedOcr, setUsedOcr] = useState(false);
  const [pages, setPages] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handlePaste = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (!clip.trim()) {
        setError('El portapapeles está vacío. Copiá el comprobante desde la app del banco.');
        return;
      }
      setText(clip);
      setError('');
      setParsed(null);
      setDuplicate(null);
      setSourceKind(null);
      setUsedOcr(false);
      setPages(0);
    } catch {
      setError('No se pudo leer el portapapeles. Pegá el texto con Ctrl+V en el cuadro de abajo.');
    }
  };

  const analyzeFile = async (file: File) => {
    const invalid = validateReceiptFile(file);
    if (invalid) {
      setError(invalid);
      return;
    }

    setFileBusy(true);
    setProgress('Abriendo archivo...');
    setProgressPct(null);
    setParsed(null);
    setReferenceDraft('');
    setDuplicate(null);
    setError('');
    setText('');

    try {
      const result = await extractReceiptText(file, (message, percent) => {
        setProgress(message);
        setProgressPct(percent ?? null);
      });
      setText(result.text);
      setUsedOcr(result.usedOcr);
      setPages(result.pages);
      setSourceKind(receiptFileKind(file));

      if (!result.text.trim()) {
        setError('No se pudo reconocer texto en el archivo. Probá con una captura más nítida o pegá el texto.');
        return;
      }

      const parsedResult = parseTransferReceipt(result.text);
      setParsed(parsedResult);
      setReferenceDraft(parsedResult.reference || '');
      if (!parsedResult.reference) {
        setError('Se reconoció el texto, pero no encontré el Id. op. Escribilo a mano o revisá el texto.');
      }
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'No se pudo analizar el archivo.';
      setError(message);
    } finally {
      setFileBusy(false);
      setProgress('');
      setProgressPct(null);
    }
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) void analyzeFile(file);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOver(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void analyzeFile(file);
  };

  const handleDetect = () => {
    if (!text.trim()) {
      setError('Pegá primero el texto del comprobante.');
      return;
    }
    const result = parseTransferReceipt(text);
    setParsed(result);
    setReferenceDraft(result.reference || '');
    setDuplicate(null);
    setError(result.reference ? '' : 'No pude detectar el Id. op. Escribilo a mano en el campo de referencia.');
  };

  const handleApply = async () => {
    const reference = referenceDraft.trim();
    if (!reference) {
      setError('Ingresá el N° de comprobante / referencia.');
      return;
    }
    if (duplicate) {
      onApply({
        reference,
        bank: parsed?.bank ?? null,
        cbu: parsed?.cbu ?? null,
        cuit: parsed?.cuit ?? null,
        amount: parsed?.amount ?? null,
        date: parsed?.date ?? null,
      });
      onClose();
      return;
    }

    setChecking(true);
    setError('');
    try {
      const { data, error: queryError } = await supabase
        .from('sales')
        .select('id, receipt_number, created_at, customer_name, status')
        .ilike('transfer_ref', reference)
        .limit(5);
      if (queryError) throw queryError;

      const alreadyUsed = ((data || []) as DuplicateSale[]).find((s) => s.status !== 'cancelled');
      if (alreadyUsed) {
        setDuplicate(alreadyUsed);
        return;
      }
    } catch {
      // Sin red o sin permisos para consultar: no bloqueamos la carga.
    } finally {
      setChecking(false);
    }

    onApply({
      reference,
      bank: parsed?.bank ?? null,
      cbu: parsed?.cbu ?? null,
      cuit: parsed?.cuit ?? null,
      amount: parsed?.amount ?? null,
      date: parsed?.date ?? null,
    });
    onClose();
  };

  const amountMatches =
    parsed?.amount != null && saleTotal > 0 ? Math.abs(parsed.amount - saleTotal) <= 0.01 : null;

  const footer = (
    <div className="flex w-full items-center justify-end gap-2">
      <button
        onClick={onClose}
        className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/20 text-slate-700 dark:text-white rounded-xl text-sm font-bold cursor-pointer transition"
      >
        Cancelar
      </button>
      <button
        onClick={handleApply}
        disabled={fileBusy || checking || !referenceDraft.trim()}
        className={`px-4 py-2.5 text-white rounded-xl text-sm font-bold shadow transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 ${
          duplicate ? 'bg-red-600 hover:bg-red-700' : 'bg-sky-600 hover:bg-sky-700'
        }`}
      >
        {checking ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
        {checking ? 'Verificando...' : duplicate ? 'Usar igual' : 'Usar estos datos'}
      </button>
    </div>
  );

  return (
    <ModalShell
      onClose={onClose}
      icon={<ScanText size={22} className="text-sky-600" />}
      title="Cargar comprobante de transferencia"
      maxWidth="max-w-lg"
      footer={footer}
    >
      <div className="space-y-4">
        <div className="rounded-2xl bg-sky-50 dark:bg-sky-500/10 border border-sky-200 dark:border-sky-500/30 p-3 text-xs text-sky-900 dark:text-sky-100 space-y-1">
          <p className="font-bold">Cargá el comprobante de una de estas formas</p>
          <p>• <strong>Subí el PDF o una foto:</strong> se analiza en tu dispositivo, sin subirlo a internet.</p>
          <p>• <strong>O copiá el texto:</strong> Compartir → Copiar texto, y pegalo abajo.</p>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          className={`rounded-2xl border-2 border-dashed p-4 text-center transition ${
            dragOver
              ? 'border-sky-500 bg-sky-50 dark:bg-sky-500/10'
              : 'border-slate-300 dark:border-[#3A3A3A] bg-slate-50/60 dark:bg-[#232323]'
          }`}
        >
          <UploadCloud size={28} className="mx-auto text-sky-600 dark:text-sky-400 mb-1" />
          <p className="text-sm font-bold text-slate-800 dark:text-white">Subí el PDF o una imagen</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Arrastrá el archivo acá o elegí uno.</p>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={fileBusy}
            className="mt-2 px-3 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold cursor-pointer transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Elegir archivo
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={handleFileChange}
          />
          <p className="mt-1 text-[9px] text-slate-400 dark:text-slate-500">
            PDF o imagen · hasta 10 MB · primeras 2 páginas · se procesa en tu dispositivo
          </p>
        </div>

        {fileBusy && (
          <div className="rounded-xl bg-sky-50 dark:bg-sky-500/10 border border-sky-200 dark:border-sky-500/30 p-3 space-y-2">
            <p className="flex items-center gap-2 text-xs font-bold text-sky-800 dark:text-sky-200">
              <Loader2 size={14} className="animate-spin" /> {progress || 'Procesando archivo...'}
            </p>
            {progressPct != null && (
              <div className="h-1.5 bg-sky-100 dark:bg-sky-500/20 rounded-full overflow-hidden">
                <div className="h-full bg-sky-600 transition-all" style={{ width: `${progressPct}%` }} />
              </div>
            )}
          </div>
        )}

        {!fileBusy && sourceKind && (
          <p className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            {sourceKind === 'pdf' ? <FileText size={13} /> : <ImageIcon size={13} />}
            {sourceKind === 'pdf' ? 'PDF' : 'Imagen'} de {pages} página{pages === 1 ? '' : 's'} ·{' '}
            {usedOcr ? 'texto reconocido con OCR local' : 'texto extraído del PDF'}
          </p>
        )}

        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor="receipt-text" className="block text-[10px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
              Texto del comprobante
            </label>
            <button
              onClick={handlePaste}
              disabled={fileBusy}
              className="flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/20 text-slate-700 dark:text-white rounded-lg text-[11px] font-bold cursor-pointer transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <ClipboardPaste size={13} /> Pegar del portapapeles
            </button>
          </div>
          <textarea
            id="receipt-text"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setParsed(null);
              setDuplicate(null);
              setError('');
              setSourceKind(null);
              setUsedOcr(false);
              setPages(0);
            }}
            placeholder={'Pegá acá el texto del comprobante...\n\nEjemplo:\nComprobante de transferencia\n$11.500\n23/11/2026 - 21:25 hs\nId. op.\nf36819de-b4eb-11a6-9dd2-58b32daaf3cd'}
            className="w-full h-32 px-3 py-2 border-2 border-slate-200 dark:border-[#333333] rounded-xl text-xs font-mono text-slate-900 dark:text-white bg-white dark:bg-[#232323] focus:outline-none focus:ring-2 focus:ring-sky-500 resize-none"
          />
          <button
            onClick={handleDetect}
            disabled={fileBusy || !text.trim()}
            className="mt-2 w-full py-2.5 bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200 text-white rounded-xl text-sm font-bold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Detectar datos
          </button>
        </div>

        {error && (
          <p className="text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-xl px-3 py-2">
            {error}
          </p>
        )}

        {parsed && (
          <div className="rounded-2xl border border-slate-200 dark:border-[#333333] p-3 space-y-3">
            <div>
              <label htmlFor="receipt-ref" className="block text-[10px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide mb-1">
                N° comprobante / referencia
              </label>
              <input
                id="receipt-ref"
                type="text"
                value={referenceDraft}
                onChange={(e) => {
                  setReferenceDraft(e.target.value.replace(/[^0-9a-zA-Z-]/g, '').slice(0, 40));
                  setDuplicate(null);
                  setError('');
                }}
                placeholder="Id. op. del comprobante"
                className="w-full px-3 py-2 border border-slate-300 dark:border-[#333333] rounded-xl text-sm font-mono font-bold focus:outline-none focus:ring-2 focus:ring-sky-500 text-slate-900 dark:text-white bg-white dark:bg-[#232323]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl bg-slate-50 dark:bg-[#232323] px-2.5 py-2">
                <p className="text-[9px] font-bold uppercase text-slate-500">Monto</p>
                <p className={`font-bold tnum ${amountMatches === false ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-white'}`}>
                  {parsed.amount != null ? `$${money(parsed.amount)}` : 'No detectado'}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-[#232323] px-2.5 py-2">
                <p className="text-[9px] font-bold uppercase text-slate-500">Fecha</p>
                <p className="font-bold text-slate-900 dark:text-white">{parsed.date || 'No detectada'}</p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-[#232323] px-2.5 py-2">
                <p className="text-[9px] font-bold uppercase text-slate-500">CBU / CVU</p>
                <p className="font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200 break-all">{parsed.cbu || '—'}</p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-[#232323] px-2.5 py-2">
                <p className="text-[9px] font-bold uppercase text-slate-500">CUIT / CUIL</p>
                <p className="font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200">{parsed.cuit || '—'}</p>
              </div>
              <div className="col-span-2 rounded-xl bg-slate-50 dark:bg-[#232323] px-2.5 py-2">
                <p className="text-[9px] font-bold uppercase text-slate-500">Banco / billetera</p>
                <p className="font-bold text-slate-900 dark:text-white">{parsed.bank || 'No detectado'}</p>
              </div>
            </div>

            {amountMatches === false && (
              <p className="flex items-start gap-1.5 text-xs font-semibold text-red-600 dark:text-red-400">
                <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                El comprobante dice ${money(parsed.amount as number)} y la venta es ${money(saleTotal)}. Verificá antes de continuar.
              </p>
            )}
            {amountMatches === true && (
              <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 size={14} /> El monto coincide con la venta (${money(saleTotal)}).
              </p>
            )}
          </div>
        )}

        {duplicate && (
          <div className="rounded-2xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 p-3 text-xs text-red-700 dark:text-red-300 space-y-1">
            <p className="flex items-center gap-1.5 font-bold">
              <AlertTriangle size={14} /> Este comprobante ya está cargado
            </p>
            <p>
              Se usó en la venta <strong>{saleLabel(duplicate)}</strong>
              {duplicate.customer_name ? ` (${duplicate.customer_name})` : ''}
              {duplicate.created_at ? ` el ${new Date(duplicate.created_at).toLocaleDateString('es-AR')}` : ''}.
            </p>
            <p>Si estás seguro de que es otro pago, tocá <strong>Usar igual</strong>.</p>
          </div>
        )}
      </div>
    </ModalShell>
  );
}
