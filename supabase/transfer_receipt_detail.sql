-- ============================================================
-- Dietética Vishal - Datos del comprobante de transferencia
-- Ejecutar en Supabase → SQL Editor. Idempotente.
-- ============================================================
-- Guarda en la venta los datos que se leen del comprobante (OCR o pegado):
--   transfer_cbu         CBU/CVU de origen
--   transfer_cuit        CUIT/CUIL del titular
--   transfer_receipt_at  Fecha/hora de la operación según el comprobante
--
-- El RPC create_sale escribe banco/cuenta/referencia en `payments`, pero no
-- en `sales`. La función set_sale_transfer_detail() copia el detalle a la
-- venta del propio usuario (o a cualquiera si es admin/supervisor), así el
-- vendedor lo ve en el historial aunque no tenga permiso de UPDATE en sales.

ALTER TABLE public.sales   ADD COLUMN IF NOT EXISTS transfer_cbu TEXT;
ALTER TABLE public.sales   ADD COLUMN IF NOT EXISTS transfer_cuit TEXT;
ALTER TABLE public.sales   ADD COLUMN IF NOT EXISTS transfer_receipt_at TIMESTAMPTZ;

ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS transfer_cbu TEXT;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS transfer_cuit TEXT;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS transfer_receipt_at TIMESTAMPTZ;

CREATE OR REPLACE FUNCTION public.set_sale_transfer_detail(
  p_sale_id UUID,
  p_detail JSONB
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;
  IF p_sale_id IS NULL OR p_detail IS NULL THEN
    RETURN FALSE;
  END IF;

  UPDATE public.sales
     SET transfer_bank       = COALESCE(NULLIF(p_detail->>'transfer_bank', ''), transfer_bank),
         transfer_account    = COALESCE(NULLIF(p_detail->>'transfer_account', ''), transfer_account),
         transfer_ref        = COALESCE(NULLIF(p_detail->>'transfer_ref', ''), transfer_ref),
         transfer_cbu        = COALESCE(NULLIF(p_detail->>'transfer_cbu', ''), transfer_cbu),
         transfer_cuit       = COALESCE(NULLIF(p_detail->>'transfer_cuit', ''), transfer_cuit),
         transfer_receipt_at = COALESCE(NULLIF(p_detail->>'transfer_receipt_at', '')::timestamptz, transfer_receipt_at)
   WHERE id = p_sale_id
     AND (user_id = v_uid OR public.user_role() IN ('admin', 'supervisor'));

  -- Copia el detalle nuevo a payments (la fila ya existe desde create_sale).
  UPDATE public.payments
     SET transfer_cbu        = COALESCE(NULLIF(p_detail->>'transfer_cbu', ''), transfer_cbu),
         transfer_cuit       = COALESCE(NULLIF(p_detail->>'transfer_cuit', ''), transfer_cuit),
         transfer_receipt_at = COALESCE(NULLIF(p_detail->>'transfer_receipt_at', '')::timestamptz, transfer_receipt_at)
   WHERE sale_id = p_sale_id;

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.set_sale_transfer_detail(UUID, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_sale_transfer_detail(UUID, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_sale_transfer_detail(UUID, JSONB) TO service_role;

-- Verificación
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'sales'
  AND column_name IN ('transfer_bank', 'transfer_account', 'transfer_ref',
                      'transfer_cbu', 'transfer_cuit', 'transfer_receipt_at')
ORDER BY column_name;
