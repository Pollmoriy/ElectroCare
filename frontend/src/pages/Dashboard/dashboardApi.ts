import { API_URL } from '../../services/api';
import type { DeviceDto, ScheduleDto } from './types';

// Все запросы Главной страницы к backend. Своих адресов у Главной нет — она собирает данные
// из разделов «Устройства» (/api/devices), «Расписание» (/api/schedule) и «Пациенты» (/api/patients).
// Тексты ошибок сервера показываем врачу как есть.

async function request<T>(method: string, path: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, { method });
  } catch {
    throw new Error('Нет связи с сервером. Проверьте, что backend запущен.');
  }
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = (data as { message?: string | string[] } | null)?.message;
    throw new Error(Array.isArray(message) ? message.join('. ') : (message ?? `Ошибка запроса: ${response.status}`));
  }
  return data as T;
}

export const dashboardApi = {
  devices: () => request<DeviceDto[]>('GET', '/devices'),
  schedule: (from: Date, to: Date) =>
    request<ScheduleDto>('GET', `/schedule?from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`),
  /** Сколько всего пациентов в базе (для первой карточки). */
  patientsCount: async () => (await request<unknown[]>('GET', '/patients')).length,

  // Управление процедурой на аппарате
  pause: (deviceId: number) => request<DeviceDto>('POST', `/devices/${deviceId}/session/pause`),
  resume: (deviceId: number) => request<DeviceDto>('POST', `/devices/${deviceId}/session/resume`),
  stop: (deviceId: number) => request<DeviceDto>('POST', `/devices/${deviceId}/session/stop`),
  confirm: (deviceId: number) => request<DeviceDto>('POST', `/devices/${deviceId}/session/confirm`),
};
