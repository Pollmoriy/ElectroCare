import { useCallback, useEffect, useRef, useState } from 'react';
import { devicesApi } from './devicesApi';
import type { DeviceDto } from './types';

/** Устройство + момент, когда сервер прислал его данные (от него отсчитываем таймер). */
export interface DeviceItem {
  device: DeviceDto;
  at: number;
}

/** Оставшиеся секунды прямо сейчас. У каждого аппарата свой отсчёт — они не зависят друг от друга. */
export function remainingNow(item: DeviceItem, now: number): number {
  const s = item.device.session;
  if (!s) return 0;
  if (s.status !== 'RUNNING') return s.remainingSec;
  return Math.max(0, s.remainingSec - Math.floor((now - item.at) / 1000));
}

const POLL_MS = 5000;

export function useDevices() {
  const [items, setItems] = useState<DeviceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const reloading = useRef(false);

  const reload = useCallback(async () => {
    try {
      const list = await devicesApi.list();
      const at = Date.now();
      setItems(list.map((device) => ({ device, at })));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось загрузить устройства');
    } finally {
      setLoading(false);
    }
  }, []);

  /** Подставить свежий ответ сервера для одного устройства (после действия врача). */
  const apply = useCallback((device: DeviceDto) => {
    const at = Date.now();
    setItems((prev) =>
      prev.some((i) => i.device.id === device.id)
        ? prev.map((i) => (i.device.id === device.id ? { device, at } : i))
        : [...prev, { device, at }],
    );
  }, []);

  const drop = useCallback((id: number) => {
    setItems((prev) => prev.filter((i) => i.device.id !== id));
  }, []);

  // первая загрузка + периодическое обновление (на случай, если данные изменил другой врач или страница)
  useEffect(() => {
    void reload();
    const t = setInterval(() => void reload(), POLL_MS);
    return () => clearInterval(t);
  }, [reload]);

  // тик раз в секунду — перерисовывает все таймеры
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Таймер дошёл до нуля → просим сервер зафиксировать «Время истекло»
  useEffect(() => {
    const expired = items.some(
      (i) => i.device.session?.status === 'RUNNING' && remainingNow(i, now) <= 0,
    );
    if (expired && !reloading.current) {
      reloading.current = true;
      void reload().finally(() => {
        reloading.current = false;
      });
    }
  }, [now, items, reload]);

  return { items, now, loading, error, reload, apply, drop };
}
