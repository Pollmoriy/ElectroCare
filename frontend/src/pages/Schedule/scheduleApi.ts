import { API_URL } from '../../services/api';
import type { AppointmentDto, FormOptionsDto, ScheduleDto } from './types';

// Все запросы страницы «Расписание» к backend (/api/schedule/...).
// Ошибки сервера (например, «Аппарат занят») приходят текстом — показываем их врачу как есть.

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}/schedule${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error('Нет связи с сервером');
  }
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = (data as { message?: string | string[] } | null)?.message;
    throw new Error(Array.isArray(message) ? message.join('. ') : (message ?? `Ошибка запроса: ${response.status}`));
  }
  return data as T;
}

export interface CreateBody {
  patientId: number;
  courseId: number;
  roomId: number;
  deviceId: number | null;
  startsAt: string;
  durationMin: number;
}

export interface UpdateBody {
  startsAt?: string;
  durationMin?: number;
  roomId?: number;
  deviceId?: number | null;
}

export const scheduleApi = {
  list: (from: Date, to: Date) =>
    request<ScheduleDto>('GET', `?from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`),
  options: () => request<FormOptionsDto>('GET', '/options'),
  create: (body: CreateBody) => request<AppointmentDto>('POST', '', body),
  update: (id: number, body: UpdateBody) => request<AppointmentDto>('PATCH', `/${id}`, body),
  cancel: (id: number) => request<AppointmentDto>('POST', `/${id}/cancel`),
};
