import { useEffect, useState } from 'react';
import { API_URL } from '../../services/api';
import { applyScheduleSettings } from './dateUtils';

/**
 * Подтягивает из «Настройки» интервал сетки и формат времени и применяет их к календарю.
 * Возвращает число, которое меняется после загрузки — оно заставляет страницу перерисоваться.
 */
export function useScheduleSettings(): number {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let alive = true;
    fetch(`${API_URL}/settings`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('settings'))))
      .then((d: { user?: { scheduleIntervalMin?: number; timeFormat?: string } }) => {
        if (!alive || !d.user) return;
        applyScheduleSettings(d.user.scheduleIntervalMin ?? 30, d.user.timeFormat ?? '24h');
        setVersion((v) => v + 1);
      })
      .catch(() => undefined); // нет настроек — работаем со значениями по умолчанию
    return () => {
      alive = false;
    };
  }, []);
  return version;
}
