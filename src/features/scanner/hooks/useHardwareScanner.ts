import { useEffect, useState } from 'react';
import { HardwareScannerEngine } from '../engines/HardwareScannerEngine';

/**
 * Captura lectores USB/Bluetooth que emulan teclado (código + ENTER).
 * Delega en HardwareScannerEngine; API del hook sin cambios.
 */
export function useHardwareScanner(onScan: (code: string) => void, enabled = false) {
  // El engine se crea una sola vez en el estado, sin leer refs durante el render.
  const [engine] = useState(() => new HardwareScannerEngine({ onDetected: () => {} }));

  // El callback siempre es el más reciente, sin reescribir nada en el render.
  useEffect(() => {
    engine.setCallbacks({ onDetected: onScan });
  }, [engine, onScan]);

  useEffect(() => {
    if (!enabled) {
      engine.stop();
      return;
    }
    engine.start();
    return () => engine.stop();
  }, [enabled, engine]);
}
