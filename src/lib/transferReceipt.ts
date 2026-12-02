/**
 * Parser de comprobantes de transferencia pegados como texto.
 *
 * La app no se conecta a los bancos: el usuario copia el texto del comprobante
 * (la mayoría de las apps tienen "Compartir → Copiar texto") y acá se extraen
 * los datos útiles para completar el cobro por transferencia.
 *
 * El dato más importante es el "Id. op." / "N° de operación": es único de cada
 * transferencia y sirve para conciliarla y detectar comprobantes repetidos.
 * El CUIT y el CBU/CVU se muestran solo para verificar, no se usan como
 * referencia porque identifican a la persona/cuenta, no a la operación.
 */

export interface ParsedTransferReceipt {
  /** Id. op. / N° de operación / N° de comprobante. */
  reference: string | null;
  /** Monto transferido, en pesos. */
  amount: number | null;
  /** Fecha y hora tal como figuran (dd/mm/aaaa hh:mm). */
  date: string | null;
  /** CBU o CVU de 22 dígitos. */
  cbu: string | null;
  /** CUIT/CUIL con formato xx-xxxxxxxx-x. */
  cuit: string | null;
  /** Banco o billetera detectada (Naranja X, Mercado Pago, etc.). */
  bank: string | null;
}

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

// Etiquetas que suelen preceder al identificador de la operación.
const REFERENCE_LABEL_RE = new RegExp(
  '(?:id\\.?\\s*op\\.?' +
    '|id\\s+de\\s+operaci[oó]n' +
    '|n[°º]\\s*(?:de\\s+)?operaci[oó]n' +
    '|n[uú]mero\\s+de\\s+operaci[oó]n' +
    '|n[°º]\\s*(?:de\\s+)?comprobante' +
    '|nro\\.?\\s*(?:de\\s+)?comprobante' +
    '|comprobante\\s*n[°º]?' +
    '|referencia' +
    '|ref\\.?' +
    '|c[oó]digo\\s+de\\s+autorizaci[oó]n' +
    '|autorizaci[oó]n)' +
    '\\s*[:#-]?\\s*([A-Za-z0-9][A-Za-z0-9-]{5,39})',
  'i'
);

const AMOUNT_SYMBOL_RE = /(?:\$|ars)\s*([\d][\d.,]*)/i;
const AMOUNT_LABEL_RE = /(?:monto|importe|total)\s*:?\s*\$?\s*([\d][\d.,]*)/i;
const DATE_RE = /\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})(?:\s*[-·,:]?\s*(\d{1,2}):(\d{2}))?/;
const ISO_DATE_RE = /\b(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/;

const BANKS: Array<[RegExp, string]> = [
  [/naranja\s*x/i, 'Naranja X'],
  [/mercado\s*pago|\bmp\b/i, 'Mercado Pago'],
  [/\bual[aáoó](?![a-z0-9])/i, 'Ualá'],
  [/brubank/i, 'Brubank'],
  [/banco\s*naci[oó]n|\bnaci[oó]n\b/i, 'Nación'],
  [/galicia/i, 'Galicia'],
  [/santander/i, 'Santander'],
  [/bbva|banco\s*franc[eé]s/i, 'BBVA'],
  [/banco\s*macro|\bmacro\b/i, 'Macro'],
  [/banco\s*provincia|cuenta\s*dni/i, 'Provincia'],
  [/icbc/i, 'ICBC'],
  [/patagonia/i, 'Patagonia'],
  [/hsbc/i, 'HSBC'],
  [/supervielle/i, 'Supervielle'],
  [/personal\s*pay/i, 'Personal Pay'],
  [/lemon/i, 'Lemon'],
];

// Etiquetas que separan los datos del emisor (origen) y del destinatario.
const ORIGIN_MARK_RE = /(?:^|\n)\s*(?:de\b\s*:?|emisor\b)/i;
const DEST_MARK_RE = /(?:^|\n)\s*(?:para\b\s*:?|destinatario\b)/i;

/** Convierte "11.500", "1.234,56" o "9800" a número. */
export function parseReceiptAmount(raw: string): number | null {
  const cleaned = raw.replace(/[^\d.,]/g, '');
  if (!cleaned) return null;

  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');
  let normalized = cleaned;

  if (hasComma && hasDot) {
    normalized =
      cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')
        ? cleaned.replace(/\./g, '').replace(',', '.')
        : cleaned.replace(/,/g, '');
  } else if (hasComma) {
    const parts = cleaned.split(',');
    normalized = parts.length === 2 && parts[1].length <= 2 ? cleaned.replace(',', '.') : cleaned.replace(/,/g, '');
  } else if (hasDot) {
    const parts = cleaned.split('.');
    normalized = parts.length === 2 && parts[1].length <= 2 ? cleaned : cleaned.replace(/\./g, '');
  }

  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

function findAmount(text: string): number | null {
  const symbol = text.match(AMOUNT_SYMBOL_RE);
  if (symbol) {
    const value = parseReceiptAmount(symbol[1]);
    if (value !== null) return value;
  }
  const label = text.match(AMOUNT_LABEL_RE);
  return label ? parseReceiptAmount(label[1]) : null;
}

function findDate(text: string): string | null {
  const iso = text.match(ISO_DATE_RE);
  if (iso) {
    const [, y, m, d, hh, mm] = iso;
    return `${d}/${m}/${y} ${hh}:${mm}`;
  }
  const local = text.match(DATE_RE);
  if (!local) return null;
  const [, d, m, y, hh, mm] = local;
  const day = d.padStart(2, '0');
  const month = m.padStart(2, '0');
  const year = y.length === 2 ? `20${y}` : y;
  return hh && mm ? `${day}/${month}/${year} ${hh.padStart(2, '0')}:${mm}` : `${day}/${month}/${year}`;
}

function cbuFromLines(section: string): string | null {
  // Línea que dice CBU/CVU: ahí está el número seguro.
  for (const line of section.split(/\n+/)) {
    if (/(?:cbu|cvu)/i.test(line)) {
      const digits = line.replace(/\D/g, '');
      const match = digits.match(/\d{22}/);
      if (match) return match[0];
    }
  }
  return null;
}

function findCbu(text: string): string | null {
  const origin = originSection(text);
  // 1) CBU/CVU con etiqueta en la sección del emisor.
  const labeledOrigin = cbuFromLines(origin);
  if (labeledOrigin) return labeledOrigin;

  // 2) 22 dígitos en la sección del emisor (comprobantes sin etiqueta).
  const originDigits = origin.match(/(?<!\d)(?:\d[ \t-]*){22}(?!\d)/);
  if (originDigits) return originDigits[0].replace(/\D/g, '');

  // 3) Respaldo: CBU/CVU con etiqueta en todo el texto.
  const labeled = cbuFromLines(text);
  if (labeled) return labeled;

  // 4) Respaldo: 22 dígitos en cualquier parte, aunque tengan espacios.
  const match = text.match(/(?<!\d)(?:\d[ \t-]*){22}(?!\d)/);
  return match ? match[0].replace(/\D/g, '') : null;
}

function cuitFromLines(section: string): string | null {
  const line = section.split(/\n+/).find((l) => /cuit|cuil/i.test(l));
  if (!line) return null;
  const digits = line.replace(/\D/g, '');
  const match = digits.match(/\d{11}/);
  if (!match) return null;
  return `${match[0].slice(0, 2)}-${match[0].slice(2, 10)}-${match[0].slice(10)}`;
}

function findCuit(text: string): string | null {
  const origin = originSection(text);
  // 1) CUIT con guiones en la sección del emisor.
  const dashedOrigin = origin.match(/\b\d{2}-\d{8}-\d\b/);
  if (dashedOrigin) return dashedOrigin[0];

  // 2) Línea CUIT/CUIL en la sección del emisor.
  const fromOrigin = cuitFromLines(origin);
  if (fromOrigin) return fromOrigin;

  // 3) Respaldo: primer CUIT con guiones de todo el texto.
  const dashed = text.match(/\b\d{2}-\d{8}-\d\b/);
  if (dashed) return dashed[0];

  // 4) Respaldo: primera línea CUIT/CUIL de todo el texto.
  return cuitFromLines(text);
}

/**
 * Busca el primer banco por posición en el texto (no por orden de la lista).
 * Si dos patrones coinciden en el mismo lugar, gana el más largo.
 */
function firstBankMatch(text: string): string | null {
  let best: { index: number; length: number; name: string } | null = null;
  for (const [pattern, name] of BANKS) {
    const match = text.match(pattern);
    if (!match || match.index === undefined) continue;
    const candidate = { index: match.index, length: match[0].length, name };
    if (
      !best ||
      candidate.index < best.index ||
      (candidate.index === best.index && candidate.length > best.length)
    ) {
      best = candidate;
    }
  }
  return best?.name ?? null;
}

/**
 * Recorta la parte del comprobante que corresponde al emisor (origen).
 * Muchos comprobantes muestran primero los datos del que envía y después
 * "Para:" / "Destinatario" con el banco del que recibe. Si tomáramos el
 * primer banco de todo el texto podríamos quedarnos con el banco destino.
 */
function originSection(text: string): string {
  const origin = text.search(ORIGIN_MARK_RE);
  const dest = text.search(DEST_MARK_RE);

  if (origin >= 0) {
    // Emisor antes que destinatario: desde el inicio (incluye el logo/banco
    // del encabezado) hasta "Para:".
    if (dest >= 0 && dest > origin) return text.slice(0, dest);
    // Destinatario primero: desde "De:"/"Emisor" hasta el final.
    return text.slice(origin);
  }
  // Sin etiqueta de emisor: todo lo anterior a "Para:"/"Destinatario".
  if (dest >= 0) return text.slice(0, dest);
  return text;
}

/** Encabezado del comprobante: lo que aparece antes de "De:" o "Para:". */
function headerSection(text: string): string {
  const marks = [text.search(ORIGIN_MARK_RE), text.search(DEST_MARK_RE)].filter((i) => i >= 0);
  if (marks.length === 0) return text;
  return text.slice(0, Math.min(...marks));
}

/**
 * Busca el banco en la línea "Cuenta en ..." de una sección. Es el dato más
 * confiable: identifica la cuenta del emisor aunque el encabezado del
 * comprobante muestre otra marca.
 */
function bankInCuentaLine(section: string): string | null {
  for (const line of section.split(/\n+/)) {
    if (!/cuenta\s+en/i.test(line)) continue;
    const bank = firstBankMatch(line);
    if (bank) return bank;
  }
  return null;
}

function findBank(text: string): string | null {
  // 1) "Cuenta en <banco>" dentro de la sección del emisor (De:/Emisor).
  // 2) Banco del encabezado (la app/banco que emitió el comprobante).
  // 3) Primer banco de la sección del emisor.
  // 4) Respaldo: primer banco de todo el texto.
  const origin = originSection(text);
  return (
    bankInCuentaLine(origin) ??
    firstBankMatch(headerSection(text)) ??
    firstBankMatch(origin) ??
    firstBankMatch(text)
  );
}

/** Un ID de operación siempre tiene al menos un dígito. */
function isLikelyReference(value: string): boolean {
  return value.length >= 6 && /\d/.test(value);
}

/** Evita confundir una fecha compacta (23112026) con una referencia. */
function looksLikeCompactDate(value: string): boolean {
  if (!/^\d{8}$/.test(value)) return false;
  const day = Number(value.slice(0, 2));
  const month = Number(value.slice(2, 4));
  const year = Number(value.slice(4));
  return day >= 1 && day <= 31 && month >= 1 && month <= 12 && year >= 1900 && year <= 2100;
}

/**
 * Convierte la fecha del comprobante ("dd/mm/aaaa hh:mm" o "dd/mm/aaaa") a
 * ISO para guardarla en Supabase. Devuelve null si no se puede interpretar.
 */
export function receiptDateToIso(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = value.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2}))?$/);
  if (!match) return null;
  const [, day, month, year, hours = '00', minutes = '00'] = match;
  const date = new Date(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hours),
    Number(minutes)
  );
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function parseTransferReceipt(raw: string): ParsedTransferReceipt {
  const text = raw
    .replace(/\u00a0/g, ' ')
    .replace(/\r/g, '')
    // El OCR a veces pierde los guiones del Id. op. (UUID): los reconstruimos.
    .replace(
      /\b([0-9a-f]{8})\s+([0-9a-f]{4})\s+([0-9a-f]{4})\s+([0-9a-f]{4})\s+([0-9a-f]{12})\b/gi,
      '$1-$2-$3-$4-$5'
    )
    .trim();
  const cbu = findCbu(text);
  const cuit = findCuit(text);

  let reference: string | null = null;
  const uuid = text.match(UUID_RE);
  if (uuid) reference = uuid[0].toLowerCase();

  if (!reference) {
    const labelled = text.match(REFERENCE_LABEL_RE);
    if (labelled && isLikelyReference(labelled[1])) {
      reference = labelled[1].replace(/[.,;:]+$/, '');
    }
  }

  if (!reference) {
    // Último recurso: un número largo que no sea CBU, CUIT ni una fecha.
    // Se descartan las líneas de CUIT/CBU y los patrones de fecha/monto para
    // no tomar un pedazo de esos números como si fuera la referencia.
    const fallbackText = text
      .split(/\n+/)
      .filter((line) => !/cuit|cuil|cbu|cvu/i.test(line))
      .join('\n')
      .replace(/\b\d{2}-\d{8}-\d\b/g, ' ')
      .replace(/\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/g, ' ')
      .replace(/\b\d{4}-\d{2}-\d{2}\b/g, ' ')
      .replace(/(?:\$|ars)\s*[\d.,]+/gi, ' ');

    const candidates = fallbackText.match(/\b\d{8,20}\b/g) || [];
    for (const candidate of candidates) {
      if (looksLikeCompactDate(candidate)) continue;
      reference = candidate;
      break;
    }
  }

  return {
    reference,
    amount: findAmount(text),
    date: findDate(text),
    cbu,
    cuit,
    bank: findBank(text),
  };
}
