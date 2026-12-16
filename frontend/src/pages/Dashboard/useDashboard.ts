import { useCallback, useEffect, useRef, useState } from 'react';
import { dashboardApi } from './dashboardApi';
import { addDays, startOfDay } from './format';
import type { AppointmentDto, DeviceDto, DeviceItem } from './types';

/** Сколько секунд осталось прямо сейчас. У каждого аппарата свой отсчёт — они не зависят друг от друга. */
export function remainingNow(item: DeviceItem, now: number): number {
  const s = item.device.session;
  if (!s) return 0;
  if (s.status !== 'RUNNING') return s.status === 'TIME_EXPIRED' ? 0 : s.remainingSec;
  // now может быть чуть раньше момента ответа сервера — отрицательную разницу не берём
  return Math.max(0, s.remainingSec - Math.max(0, Math.floor((now - item.at) / 1000)));
}

const DEVICES_MS = 5000; // устройства обновляются часто — это живые таймеры
const SCHEDULE_MS = 15000;
const PATIENTS_MS = 60000;

/** Все данные Главной: устройства, расписание выбранного дня и число пациентов. */
export function useDashboard(day: Date) {
  const [items, setItems] = useState<DeviceItem[]>([]);
  const [appointments, setAppointments] = useState<AppointmentDto[]>([]);
  const [patientCount, setPatientCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const seq = useRef(0);
  const reloadingExpired = useRef(false);

  const fromMs = startOfDay(day).getTime();
  const toMs = addDays(startOfDay(day), 1).getTime();

  const reloadDevices = useCallback(async () => {
    try {
      const list = await dashboardApi.devices();
      const at = Date.now();
      setItems(list.map((device) => ({ device, at })));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось загрузить устройства');
    } finally {
      setLoading(false);
    }
  }, []);

  const reloadSchedule = useCallback(async () => {
    const mine = ++seq.current;
    try {
      const result = await dashboardApi.schedule(new Date(fromMs), new Date(toMs));
      if (mine === seq.current) setAppointments(result.appointments);
    } catch {
      /* ошибку связи уже показывает загрузка устройств */
    }
  }, [fromMs, toMs]);

  const reloadPatients = useCallback(async () => {
    try {
      setPatientCount(await dashboardApi.patientsCount());
    } catch {
      setPatientCount(null); // карточка покажет «—»
    }
  }, []);

  /** Подставить свежий ответ сервера для одного устройства (сразу после действия врача). */
  const apply = useCallback((device: DeviceDto) => {
    const at = Date.now();
    setItems((prev) => prev.map((i) => (i.device.id === device.id ? { device, at } : i)));
  }, []);

  useEffect(() => {
    void reloadDevices();
    const t = setInterval(() => void reloadDevices(), DEVICES_MS);
    return () => clearInterval(t);
  }, [reloadDevices]);

  useEffect(() => {
    void reloadSchedule();
    const t = setInterval(() => void reloadSchedule(), SCHEDULE_MS);
    return () => clearInterval(t);
  }, [reloadSchedule]);

  useEffect(() => {
    void reloadPatients();
    const t = setInterval(() => void reloadPatients(), PATIENTS_MS);
    return () => clearInterval(t);
  }, [reloadPatients]);

  // тик раз в секунду — перерисовывает все таймеры
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Таймер дошёл до нуля → просим сервер зафиксировать «Время истекло» (и обновляем расписание)
  useEffect(() => {
    const expired = items.some((i) => i.device.session?.status === 'RUNNING' && remainingNow(i, now) <= 0);
    if (expired && !reloadingExpired.current) {
      reloadingExpired.current = true;
      void Promise.all([reloadDevices(), reloadSchedule()]).finally(() => {
        reloadingExpired.current = false;
      });
    }
  }, [now, items, reloadDevices, reloadSchedule]);

  return { items, appointments, patientCount, loading, error, now, apply, reloadDevices, reloadSchedule };
}
