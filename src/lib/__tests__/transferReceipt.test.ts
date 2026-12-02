import { describe, it, expect } from 'vitest';
import { parseReceiptAmount, parseTransferReceipt, receiptDateToIso } from '../transferReceipt';

const naranjaXText = `
ualó
Comprobante de transferencia
$11.500
23/11/2026 - 21:25 hs
Destinatario
Cintia Lorena Molina
Naranja X
4530000800013540603060
23-29205120-4
Emisor
Jorge Emanuel Ocampo
3840200500000002222222
23-39298120-9
Motivo
Varios
Id. op.
f36819de-b4eb-11a6-9dd2-58b32daaf3cd
`;

describe('parseReceiptAmount', () => {
  it('interpreta el formato argentino', () => {
    expect(parseReceiptAmount('11.500')).toBe(11500);
    expect(parseReceiptAmount('1.234,56')).toBe(1234.56);
    expect(parseReceiptAmount('15.000,50')).toBe(15000.5);
    expect(parseReceiptAmount('9800')).toBe(9800);
    expect(parseReceiptAmount('11,50')).toBe(11.5);
  });
});

describe('parseTransferReceipt', () => {
  it('extrae los datos del comprobante de Ualá (destino Naranja X)', () => {
    const parsed = parseTransferReceipt(naranjaXText);
    expect(parsed.reference).toBe('f36819de-b4eb-11a6-9dd2-58b32daaf3cd');
    expect(parsed.amount).toBe(11500);
    expect(parsed.date).toBe('23/11/2026 21:25');
    expect(parsed.cbu).toBe('3840200500000002222222');
    expect(parsed.cuit).toBe('23-39298120-9');
    expect(parsed.bank).toBe('Ualá');
  });

  it('detecta un N° de operación numérico con etiqueta', () => {
    const parsed = parseTransferReceipt(`
      Comprobante de transferencia
      N° de operación: 1234567890123
      Monto: $ 15.000,50
      Fecha: 24/11/2026 10:30
      Banco: Mercado Pago
    `);
    expect(parsed.reference).toBe('1234567890123');
    expect(parsed.amount).toBe(15000.5);
    expect(parsed.date).toBe('24/11/2026 10:30');
    expect(parsed.bank).toBe('Mercado Pago');
  });

  it('acepta la etiqueta y el valor en líneas distintas', () => {
    const parsed = parseTransferReceipt('N° comprobante\n001234567890\n$9.800');
    expect(parsed.reference).toBe('001234567890');
    expect(parsed.amount).toBe(9800);
  });

  it('no usa el CUIT ni el CBU como referencia', () => {
    const parsed = parseTransferReceipt(`
      CUIT/CUIL destino 23-29205120-4
      CBU destino 4530000800013540603060
      $11.500
    `);
    expect(parsed.reference).toBeNull();
    expect(parsed.cbu).toBe('4530000800013540603060');
    expect(parsed.cuit).toBe('23-29205120-4');
  });

  it('no confunde el título con una referencia', () => {
    const parsed = parseTransferReceipt('Comprobante de transferencia\n$11.500');
    expect(parsed.reference).toBeNull();
  });

  it('elige el banco del emisor y no el del destinatario', () => {
    const parsed = parseTransferReceipt(`
      Galicia
      Transferencia enviada

      $ 13.400
      26/11/2026 : 17:30 h

      De:

      EDUARDO LUIS DARSIE

      CUIT 23-14365617-9

      CA $ N* 4060386-4 143-2

      Cuenta en Banco Galicia

      Para:

      Jorge Emanuel Ocampo

      CUIT 23-39298120-9

      CBU 3840200500000002222222

      Cuenta en UALA BANK S.A.U

      Concepto

      Varios

      N? de operación

      43531704108
    `);
    expect(parsed.bank).toBe('Galicia');
    expect(parsed.amount).toBe(13400);
    expect(parsed.date).toBe('26/11/2026 17:30');
    expect(parsed.cuit).toBe('23-14365617-9');
    expect(parsed.reference).toBe('43531704108');
  });

  it('prioriza la cuenta del emisor sobre el logo del encabezado', () => {
    const parsed = parseTransferReceipt(`
      Ualá
      Transferencia enviada
      $ 5.000
      26/11/2026 · 17:30 h

      De:
      Juan Pérez
      CUIT 20-12345678-9
      Cuenta en Banco Galicia

      Para:
      Jorge Emanuel Ocampo
      CUIT 23-39298120-9
      Cuenta en UALA BANK S.A.U
    `);
    expect(parsed.bank).toBe('Galicia');
  });

  it('detecta el emisor cuando el destinatario aparece primero (Ualá)', () => {
    const parsed = parseTransferReceipt(`
      ualá
      Comprobante de transferencia
      $ 3.500
      28/11/2026 - 20:35 hs

      Destinatario
      Lucia Luduena
      Cuenta destino
      Mercado Pago
      CVU destino
      0000003100012924831808
      CUIT/CUIL destino
      27-44200954-1

      Emisor
      Jorge Emanuel Ocampo
      CBU emisor
      3840200500000002222222
      CUIT/CUIL emisor
      23-39298120-9

      Motivo
      Varios
      Id. Op.
      7a93c392-d435-ae96-4421-ecb9f1c1f18a
    `);
    expect(parsed.bank).toBe('Ualá');
    expect(parsed.amount).toBe(3500);
    expect(parsed.date).toBe('28/11/2026 20:35');
    expect(parsed.cbu).toBe('3840200500000002222222');
    expect(parsed.cuit).toBe('23-39298120-9');
    expect(parsed.reference).toBe('7a93c392-d435-ae96-4421-ecb9f1c1f18a');
  });

  it('reconstruye el Id. op. si el OCR pierde los guiones', () => {
    const parsed = parseTransferReceipt(`
      Comprobante de transferencia
      $11.500
      Id. Op.
      f36819de b4eb 11a6 9dd2 58b32daaf3cd
    `);
    expect(parsed.reference).toBe('f36819de-b4eb-11a6-9dd2-58b32daaf3cd');
    expect(parsed.amount).toBe(11500);
  });

  it('detecta un CBU agrupado con espacios', () => {
    const parsed = parseTransferReceipt('CBU destino: 4530 0008 0001 3540 6030 60');
    expect(parsed.cbu).toBe('4530000800013540603060');
  });

  it('devuelve nulls cuando el texto no tiene datos', () => {
    const parsed = parseTransferReceipt('Hola, te paso el comprobante');
    expect(parsed.reference).toBeNull();
    expect(parsed.amount).toBeNull();
    expect(parsed.date).toBeNull();
    expect(parsed.cbu).toBeNull();
    expect(parsed.bank).toBeNull();
  });
});

describe('receiptDateToIso', () => {
  it('convierte la fecha del comprobante a ISO conservando fecha y hora', () => {
    const iso = receiptDateToIso('23/11/2026 21:25');
    expect(iso).toBeTruthy();
    const date = new Date(iso as string);
    expect(date.getFullYear()).toBe(2026);
    expect(date.getMonth()).toBe(10);
    expect(date.getDate()).toBe(23);
    expect(date.getHours()).toBe(21);
    expect(date.getMinutes()).toBe(25);
  });

  it('acepta solo fecha (sin hora)', () => {
    const iso = receiptDateToIso('05/01/2026');
    expect(iso).toBeTruthy();
    const date = new Date(iso as string);
    expect(date.getFullYear()).toBe(2026);
    expect(date.getMonth()).toBe(0);
    expect(date.getDate()).toBe(5);
  });

  it('devuelve null si la fecha no se puede interpretar', () => {
    expect(receiptDateToIso(null)).toBeNull();
    expect(receiptDateToIso('')).toBeNull();
    expect(receiptDateToIso('hoy')).toBeNull();
  });
});
