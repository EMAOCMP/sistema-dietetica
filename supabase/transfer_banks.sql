-- ============================================================
-- Dietética Vishal - Catálogo de bancos/billeteras (origen de transferencias)
-- Ejecutar en Supabase SQL Editor
-- ============================================================
-- La app detecta el banco desde el comprobante: si no está en el catálogo,
-- lo agrega automáticamente y lo guarda acá. La venta igual guarda el nombre
-- en sales.transfer_bank, aunque este script todavía no se haya ejecutado.

CREATE TABLE IF NOT EXISTS transfer_banks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT UNIQUE NOT NULL,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE transfer_banks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "transfer_banks_select" ON transfer_banks;
CREATE POLICY "transfer_banks_select" ON transfer_banks
  FOR SELECT USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "transfer_banks_write" ON transfer_banks;
CREATE POLICY "transfer_banks_write" ON transfer_banks
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "transfer_banks_update" ON transfer_banks;
CREATE POLICY "transfer_banks_update" ON transfer_banks
  FOR UPDATE USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "transfer_banks_delete" ON transfer_banks;
CREATE POLICY "transfer_banks_delete" ON transfer_banks
  FOR DELETE USING (user_role() = 'admin');

-- Bancos/billeteras iniciales
INSERT INTO transfer_banks (name) VALUES
  ('Galicia'),
  ('Santander'),
  ('Nación'),
  ('Provincia'),
  ('BBVA'),
  ('Macro'),
  ('ICBC'),
  ('Patagonia'),
  ('HSBC'),
  ('Supervielle'),
  ('Mercado Pago'),
  ('Ualá'),
  ('Brubank'),
  ('Naranja X')
ON CONFLICT (name) DO NOTHING;

-- Verificación
SELECT name FROM transfer_banks WHERE is_active ORDER BY name;
