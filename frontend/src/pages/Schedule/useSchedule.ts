import { useCallback, useEffect, useRef, useState } from 'react';
import { scheduleApi } from './scheduleApi';
import type { ScheduleDto } from './types';

const POLL_MS = 15000;

/** Загружает записи за период и обновляет их каждые 15 секунд (статусы меняются на странице «Устройства»). */
export function useSchedule(from: Date, to: Date) {
  const [data, setData] = useState<ScheduleDto>({ appointments: [], rooms: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);
  const fromMs = from.getTime();
  const toMs = to.getTime();

  const reload = useCallback(async () => {
    const mine = ++seq.current;
    try {
      const result = await scheduleApi.list(new Date(fromMs), new Date(toMs));
      if (mine !== seq.current) return; // пришёл устаревший ответ — игнорируем
      setData(result);
      setError(null);
    } catch (e) {
      if (mine !== seq.current) return;
      setError(e instanceof Error ? e.message : 'Не удалось загрузить расписание');
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }, [fromMs, toMs]);

  useEffect(() => {
    void reload();
    const t = setInterval(() => void reload(), POLL_MS);
    return () => clearInterval(t);
  }, [reload]);

  return { ...data, loading, error, reload };
}
