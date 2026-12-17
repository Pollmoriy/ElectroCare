import { useCallback, useEffect, useRef, useState } from 'react';
import { playAlert, showSystemNotification } from './alerts';
import { notificationsApi } from './notificationsApi';
import { KIND_TITLE, type NotificationItem, type NotificationsData } from './types';

const POLL_MS = 4000;
const TOAST_MS = 9000;

export function useNotifications() {
  const [data, setData] = useState<NotificationsData | null>(null);
  const [offline, setOffline] = useState(false);
  const [toasts, setToasts] = useState<NotificationItem[]>([]);
  const lastSeenId = useRef<number | null>(null); // самый большой id, который мы уже видели

  const dismissToast = useCallback((id: number) => {
    setToasts((t) => t.filter((x) => x.id !== id));
  }, []);

  const load = useCallback(async () => {
    try {
      const next = await notificationsApi.get();
      setOffline(false);

      const maxId = next.items.reduce((m, i) => Math.max(m, i.id), 0);
      if (lastSeenId.current === null) {
        lastSeenId.current = maxId; // первая загрузка — старые уведомления не «выстреливают»
      } else {
        const seen = lastSeenId.current;
        const fresh = next.items.filter((i) => i.id > seen && !i.isRead);
        lastSeenId.current = Math.max(seen, maxId);
        if (fresh.length > 0 && next.enabled) {
          setToasts((t) => [...fresh.slice().reverse(), ...t].slice(0, 4));
          fresh.forEach((n) => {
            setTimeout(() => dismissToast(n.id), TOAST_MS);
            showSystemNotification(KIND_TITLE[n.kind], n.message);
          });
          // звук зависит от самого важного нового события: истёкший таймер громче и настойчивее пропуска
          if (next.soundEnabled) void playAlert(fresh.some((n) => n.kind === 'TIMER_FINISHED') ? 'TIMER_FINISHED' : 'MISSED');
        }
      }
      setData(next);
    } catch {
      setOffline(true);
    }
  }, [dismissToast]);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), POLL_MS);
    const onFocus = () => void load();
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(t);
      window.removeEventListener('focus', onFocus);
    };
  }, [load]);

  const setEnabled = useCallback(async (enabled: boolean) => {
    setData((d) => (d ? { ...d, enabled, notifyTimerFinished: enabled, notifyMissed: enabled } : d)); // сразу в интерфейсе
    try {
      setData(await notificationsApi.setEnabled(enabled));
    } catch {
      void load();
    }
  }, [load]);

  const markRead = useCallback(async (id: number) => {
    setData((d) =>
      d
        ? { ...d, unreadCount: Math.max(0, d.unreadCount - 1), items: d.items.map((i) => (i.id === id ? { ...i, isRead: true } : i)) }
        : d,
    );
    setToasts((t) => t.filter((x) => x.id !== id));
    await notificationsApi.read(id).catch(() => undefined);
  }, []);

  const markAllRead = useCallback(async () => {
    setData((d) => (d ? { ...d, unreadCount: 0, items: d.items.map((i) => ({ ...i, isRead: true })) } : d));
    setToasts([]);
    await notificationsApi.readAll().catch(() => undefined);
  }, []);

  const clear = useCallback(async () => {
    setData((d) => (d ? { ...d, unreadCount: 0, items: [] } : d));
    setToasts([]);
    await notificationsApi.clear().catch(() => undefined);
  }, []);

  return { data, offline, toasts, dismissToast, setEnabled, markRead, markAllRead, clear };
}
