import { useEffect, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';

export interface AppNotification {
  id: string;
  type: 'low_stock' | 'expiring' | 'offline_queue' | 'goal';
  title: string;
  detail: string;
  severity: 'critical' | 'warning' | 'info';
  tab: string;
}

export function useNotifications() {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchNotifications = async () => {
    setLoading(true);
    try {
      const notifs: AppNotification[] = [];

      // 1. Stock crítico
      const { data: lowStock } = await supabase
        .from('products')
        .select('id, name, stock_quantity, min_stock')
        .eq('is_active', true);

      const critical = (lowStock || []).filter(
        (p: any) => Number(p.stock_quantity) <= Number(p.min_stock || 5)
      );
      if (critical.length > 0) {
        notifs.push({
          id: 'low-stock',
          type: 'low_stock',
          title: `${critical.length} producto${critical.length !== 1 ? 's' : ''} con stock crítico`,
          detail: critical.slice(0, 3).map((p: any) => p.name).join(', ') + (critical.length > 3 ? '…' : ''),
          severity: 'critical',
          tab: 'dashboard',
        });
      }

      // 2. Próximos a vencer (30 días)
      const in30 = new Date();
      in30.setDate(in30.getDate() + 30);
      const { data: expiring } = await supabase
        .from('product_batches')
        .select('id, expiry_date, quantity, products(name)')
        .gt('quantity', 0)
        .lte('expiry_date', in30.toISOString().split('T')[0])
        .order('expiry_date', { ascending: true })
        .limit(10);

      if (expiring && expiring.length > 0) {
        const expired = expiring.filter((b: any) => new Date(b.expiry_date) < new Date());
        notifs.push({
          id: 'expiring',
          type: 'expiring',
          title: expired.length > 0
            ? `${expired.length} lote${expired.length !== 1 ? 's' : ''} vencido${expired.length !== 1 ? 's' : ''}`
            : `${expiring.length} lote${expiring.length !== 1 ? 's' : ''} por vencer`,
          detail: (expiring[0] as any)?.products?.name || 'Ver detalle en dashboard',
          severity: expired.length > 0 ? 'critical' : 'warning',
          tab: 'dashboard',
        });
      }

      // 3. Cola offline pendiente
      try {
        const { getPendingCount } = await import('../../lib/offlineDB');
        const pending = await getPendingCount();
        if (pending > 0) {
          notifs.push({
            id: 'offline-queue',
            type: 'offline_queue',
            title: `${pending} operación${pending !== 1 ? 'es' : ''} pendiente${pending !== 1 ? 's' : ''} de sincronizar`,
            detail: navigator.onLine ? 'Se sincronizarán automáticamente' : 'Sin conexión — se guardan localmente',
            severity: navigator.onLine ? 'info' : 'warning',
            tab: 'dashboard',
          });
        }
      } catch { /* IndexedDB no disponible */ }

      // 4. Meta de ventas diaria cumplida
      try {
        const { data: authData } = await supabase.auth.getUser();
        if (authData.user) {
          const [{ data: settings }, { data: todaySales }] = await Promise.all([
            supabase.from('user_settings').select('daily_goal').eq('user_id', authData.user.id).maybeSingle(),
            supabase
              .from('sales')
              .select('total_amount, created_at, status')
              .gte('created_at', new Date(new Date().setHours(0, 0, 0, 0)).toISOString()),
          ]);
          const goal = Number(settings?.daily_goal || 0);
          const rev = (todaySales || [])
            .filter((s: any) => s.status !== 'cancelled')
            .reduce((acc: number, s: any) => acc + Number(s.total_amount), 0);
          if (goal > 0 && rev >= goal) {
            notifs.push({
              id: 'goal',
              type: 'goal',
              title: '¡Meta diaria cumplida!',
              detail: `$${rev.toLocaleString('es-AR')} de $${goal.toLocaleString('es-AR')} hoy`,
              severity: 'info',
              tab: 'dashboard',
            });
          }
        }
      } catch { /* sin meta definida o sin permiso */ }

      setNotifications(notifs);
    } catch (err) {
      console.error('Error fetching notifications:', err);
    } finally {
      setLoading(false);
    }
  };

  // Ref: la carga inicial es sincronización con Supabase, no un setState en el render.
  const fetchRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    fetchRef.current = () => { void fetchNotifications(); };
  });
  useEffect(() => {
    fetchRef.current?.();
    const id = setInterval(fetchNotifications, 60000);
    window.addEventListener('online', fetchNotifications);
    return () => {
      clearInterval(id);
      window.removeEventListener('online', fetchNotifications);
    };
  }, []);

  return { notifications, loading, refresh: fetchNotifications };
}
