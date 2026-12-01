/**
 * Lectura de comprobantes en PDF o imagen.
 *
 * - PDF con texto digital: se extrae el texto directamente con pdf.js.
 * - PDF escaneado o imagen: se renderiza a canvas y se hace OCR local con
 *   tesseract.js. El archivo nunca se sube a un servidor.
 *
 * Las dependencias pesadas se cargan recién cuando el usuario usa la función
 * (dynamic import), así el arranque normal de la app no se ve afectado.
 */

export const MAX_RECEIPT_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_PDF_PAGES = 2;

// Las páginas se rasterizan para OCR. Un canvas demasiado grande (por ejemplo
// 2400x4800) tarda decenas de segundos en dibujarse y consume mucha memoria,
// así que acotamos el lado largo y el total de píxeles. Con ~4 MP alcanza para
// leer bien un comprobante y el render es rápido.
const MAX_CANVAS_LONG_SIDE = 3000;
const MAX_CANVAS_PIXELS = 4_000_000;

const PDF_MIME = 'application/pdf';
const IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const IMAGE_EXT_RE = /\.(png|jpe?g|webp)$/i;
// Datos "fast" de español: ~1,1 MB y buena precisión para comprobantes.
const OCR_LANG_PATH = 'https://tessdata.projectnaptha.com/4.0.0_fast';

export type ReceiptFileKind = 'pdf' | 'image';
export type ReceiptProgress = (message: string, percent?: number) => void;

export interface ReceiptExtraction {
  text: string;
  usedOcr: boolean;
  pages: number;
}

export function receiptFileKind(file: Pick<File, 'name' | 'type'>): ReceiptFileKind | null {
  if (file.type === PDF_MIME || /\.pdf$/i.test(file.name)) return 'pdf';
  if (IMAGE_MIMES.has(file.type) || IMAGE_EXT_RE.test(file.name)) return 'image';
  return null;
}

export function validateReceiptFile(file: Pick<File, 'name' | 'type' | 'size'>): string | null {
  if (!receiptFileKind(file)) return 'Formato no soportado. Usá PDF, PNG, JPG o WEBP.';
  if (file.size <= 0) return 'El archivo está vacío.';
  if (file.size > MAX_RECEIPT_FILE_BYTES) return 'El archivo supera los 10 MB.';
  return null;
}

/** Escala para que el canvas no supere el lado largo ni el total de píxeles. */
export function fitScale(width: number, height: number): number {
  const safeWidth = Math.max(1, width);
  const safeHeight = Math.max(1, height);
  const longSide = Math.max(safeWidth, safeHeight);
  let scale = Math.min(1, MAX_CANVAS_LONG_SIDE / longSide);
  const pixels = safeWidth * scale * safeHeight * scale;
  if (pixels > MAX_CANVAS_PIXELS) {
    scale *= Math.sqrt(MAX_CANVAS_PIXELS / pixels);
  }
  return scale;
}

/** Un PDF con texto útil tiene contenido y al menos un número (Id. op., monto, etc.). */
export function hasUsefulPdfText(text: string): boolean {
  const compact = text.replace(/\s/g, '');
  return compact.length >= 20 && /\d/.test(compact);
}

export async function extractReceiptText(file: File, onProgress?: ReceiptProgress): Promise<ReceiptExtraction> {
  const invalid = validateReceiptFile(file);
  if (invalid) throw new Error(invalid);

  const kind = receiptFileKind(file);
  if (kind === 'image') {
    onProgress?.('Preparando imagen...');
    const canvas = await imageToCanvas(file);
    const text = await ocrImages([canvas], onProgress);
    return { text, usedOcr: true, pages: 1 };
  }

  return extractFromPdf(file, onProgress);
}

async function loadPdfjs() {
  // Build "legacy": funciona en navegadores y celulares más viejos, que es
  // justo el caso de uso (tablet/celular del local).
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfjs;
}

async function extractFromPdf(file: File, onProgress?: ReceiptProgress): Promise<ReceiptExtraction> {
  const pdfjs = await loadPdfjs();
  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjs.getDocument({ data });
  const pdf = await loadingTask.promise;

  try {
    const pages = Math.min(pdf.numPages, MAX_PDF_PAGES);
    const pageTexts: string[] = [];

    for (let i = 1; i <= pages; i++) {
      onProgress?.(`Leyendo PDF (página ${i}/${pages})...`);
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const pageText = content.items
        .map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : ''))
        .join('');
      pageTexts.push(pageText);
    }

    const joined = pageTexts.join('\n').replace(/[ \t]+\n/g, '\n').trim();
    if (hasUsefulPdfText(joined)) {
      return { text: joined, usedOcr: false, pages };
    }

    // El PDF no tiene texto (es una imagen escaneada): renderizamos y hacemos OCR.
    onProgress?.('El PDF es una imagen. Preparando OCR...');
    const canvases: HTMLCanvasElement[] = [];
    for (let i = 1; i <= pages; i++) {
      const page = await pdf.getPage(i);
      const base = page.getViewport({ scale: 1 });
      const scale = fitScale(base.width, base.height);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('No se pudo preparar la imagen del PDF.');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport }).promise;
      canvases.push(canvas);
    }

    const text = await ocrImages(canvases, onProgress);
    return { text, usedOcr: true, pages };
  } finally {
    await loadingTask.destroy();
  }
}

async function imageToCanvas(file: File): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No se pudo abrir la imagen.'));
      el.src = url;
    });

    const maxDim = Math.max(img.naturalWidth, img.naturalHeight);
    // Acotamos el tamaño para que el OCR sea rápido; solo agrandamos si la
    // imagen viene muy chica (capturas recortadas).
    let scale = fitScale(img.naturalWidth, img.naturalHeight);
    if (maxDim < 1000) scale = Math.min(2, 1200 / Math.max(1, maxDim));

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No se pudo preparar la imagen.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

interface OcrWorker {
  recognize: (image: HTMLCanvasElement | File) => Promise<{ data: { text: string } }>;
  terminate: () => Promise<unknown>;
}

type TesseractModule = {
  createWorker: (
    langs?: string | string[],
    oem?: number,
    options?: Record<string, unknown>
  ) => Promise<OcrWorker>;
};

async function ocrImages(
  images: Array<HTMLCanvasElement | File>,
  onProgress?: ReceiptProgress
): Promise<string> {
  onProgress?.('Cargando motor OCR...');
  const mod = (await import('tesseract.js')) as unknown as TesseractModule & { default?: TesseractModule };
  const createWorker = mod.createWorker ?? mod.default?.createWorker;
  if (!createWorker) throw new Error('No se pudo cargar el motor OCR.');

  let worker: OcrWorker;
  try {
    worker = await createWorker('spa', 1, {
      langPath: OCR_LANG_PATH,
      logger: (message: { status: string; progress: number }) => {
        if (message.status === 'recognizing text') {
          const percent = Math.round(message.progress * 100);
          onProgress?.(`Reconociendo texto... ${percent}%`, percent);
        } else if (message.status === 'loading language traineddata') {
          onProgress?.('Descargando idioma español...');
        }
      },
    });
  } catch {
    throw new Error('No se pudo cargar el OCR. Revisá tu conexión a internet e intentá de nuevo.');
  }

  try {
    const texts: string[] = [];
    for (let i = 0; i < images.length; i++) {
      if (images.length > 1) onProgress?.(`Reconociendo página ${i + 1}/${images.length}...`);
      const { data } = await worker.recognize(images[i]);
      texts.push(data.text);
    }
    return texts.join('\n').trim();
  } finally {
    await worker.terminate();
  }
}
