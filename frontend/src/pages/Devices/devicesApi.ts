import { API_URL, apiGet } from '../../services/api';
import type {
  AvailableAppointmentDto,
  DeviceDto,
  HistoryItemDto,
  RoomDto,
} from './types';

// Все запросы страницы «Устройства» к backend (/api/devices/...).
// Данные приходят из PostgreSQL через NestJS — на фронтенде ничего не хранится.

/** apiGet/apiPost выбрасывают только код ошибки, а нам нужен текст от сервера. */
async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${API_URL}/devices${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = (data as { message?: string } | null)?.message;
    throw new Error(message ?? `Ошибка запроса: ${response.status}`);
  }
  return data as T;
}



/** Кнопки пульта. Приложение пересылает нажатие, а как реагировать — решает прибор. */
export type RemoteCommand = 'START' | 'TIME' | 'RANGE' | 'PLUS' | 'MINUS' | 'STOP' | 'SET_CURRENT' | 'PATIENT_CONNECT' | 'PATIENT_DISCONNECT';

export const devicesApi = {
  list: () => apiGet<DeviceDto[]>('/devices'),
  rooms: () => apiGet<RoomDto[]>('/devices/rooms'),
  availableAppointments: () => apiGet<AvailableAppointmentDto[]>('/devices/appointments/available'),
  history: (id: number) => apiGet<HistoryItemDto[]>(`/devices/${id}/history`),

  create: (body: { name: string; code: string; roomId: number | null }) =>
    request<DeviceDto>('POST', '', body),
  update: (id: number, body: { name?: string; code?: string; roomId?: number | null }) =>
    request<DeviceDto>('PATCH', `/${id}`, body),
  remove: (id: number) => request<{ deleted: true }>('DELETE', `/${id}`),

  connect: (id: number) => request<DeviceDto>('POST', `/${id}/connect`),
  disconnect: (id: number) => request<DeviceDto>('POST', `/${id}/disconnect`),
  assign: (id: number, appointmentId: number) =>
    request<DeviceDto>('POST', `/${id}/assign`, { appointmentId }),
  unassign: (id: number, appointmentId: number) =>
    request<DeviceDto>('POST', `/${id}/unassign`, { appointmentId }),

  /** Нажатие кнопки на пульте. fast — «+»/«−» удерживается дольше 2 секунд (ток растёт быстрее). */
  command: (id: number, command: RemoteCommand, fast = false, targetMa?: number) =>
    request<DeviceDto>('POST', `/${id}/command`, { command, fast, targetMa }),
  stop: (id: number) => request<DeviceDto>('POST', `/${id}/session/stop`),
  confirm: (id: number) => request<DeviceDto>('POST', `/${id}/session/confirm`),
};

