import { describe, it, expect } from 'vitest';
import {
  MAX_RECEIPT_FILE_BYTES,
  fitScale,
  hasUsefulPdfText,
  receiptFileKind,
  validateReceiptFile,
} from '../receiptFile';

const fakeFile = (name: string, type: string, size = 100) => ({ name, type, size }) as File;

describe('receiptFileKind', () => {
  it('detecta PDF por MIME o extensión', () => {
    expect(receiptFileKind(fakeFile('comprobante.pdf', 'application/pdf'))).toBe('pdf');
    expect(receiptFileKind(fakeFile('COMPROBANTE.PDF', ''))).toBe('pdf');
  });

  it('detecta imágenes soportadas', () => {
    expect(receiptFileKind(fakeFile('captura.png', 'image/png'))).toBe('image');
    expect(receiptFileKind(fakeFile('foto.jpg', 'image/jpeg'))).toBe('image');
    expect(receiptFileKind(fakeFile('foto.jpeg', ''))).toBe('image');
    expect(receiptFileKind(fakeFile('captura.webp', 'image/webp'))).toBe('image');
  });

  it('rechaza formatos no soportados', () => {
    expect(receiptFileKind(fakeFile('nota.txt', 'text/plain'))).toBeNull();
    expect(receiptFileKind(fakeFile('animacion.gif', 'image/gif'))).toBeNull();
  });
});

describe('validateReceiptFile', () => {
  it('acepta un archivo válido', () => {
    expect(validateReceiptFile(fakeFile('comprobante.pdf', 'application/pdf', 1024))).toBeNull();
  });

  it('rechaza archivos vacíos o demasiado grandes', () => {
    expect(validateReceiptFile(fakeFile('comprobante.pdf', 'application/pdf', 0))).toBe('El archivo está vacío.');
    expect(
      validateReceiptFile(fakeFile('comprobante.pdf', 'application/pdf', MAX_RECEIPT_FILE_BYTES + 1))
    ).toBe('El archivo supera los 10 MB.');
  });

  it('rechaza formatos no soportados', () => {
    expect(validateReceiptFile(fakeFile('nota.txt', 'text/plain', 10))).toContain('Formato no soportado');
  });
});

describe('fitScale', () => {
  it('no agranda imágenes que ya son chicas', () => {
    expect(fitScale(500, 800)).toBe(1);
  });

  it('acota el lado largo a 3000 px', () => {
    const scale = fitScale(1380, 2796);
    expect(scale).toBe(1);
    expect(2796 * scale).toBeLessThanOrEqual(3001);
    expect(1380 * scale * 2796 * scale).toBeLessThanOrEqual(4_000_000 + 1);
  });

  it('acota el total de píxeles en imágenes panorámicas', () => {
    const scale = fitScale(5000, 5000);
    expect(5000 * scale * 5000 * scale).toBeLessThanOrEqual(4_000_000 + 1);
  });
});

describe('hasUsefulPdfText', () => {
  it('considera útil un PDF con contenido y números', () => {
    expect(hasUsefulPdfText('Id. op. f36819de-b4eb-11a6-9dd2-58b32daaf3cd')).toBe(true);
  });

  it('descarta textos vacíos o sin números', () => {
    expect(hasUsefulPdfText('   \n  ')).toBe(false);
    expect(hasUsefulPdfText('Comprobante de transferencia')).toBe(false);
  });
});
