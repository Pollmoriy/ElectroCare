import { API_URL } from '../../services/api';
import type { NotificationsData } from './types';

// Запросы панели уведомлений к backend (/api/notifications/...).

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}/notifications${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error('Нет связи с сервером');
  }
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = (data as { message?: string } | null)?.message;
    throw new Error(message ?? `Ошибка запроса: ${response.status}`);
  }
  return data as T;
}

export const notificationsApi = {
  get: () => request<NotificationsData>('GET', ''),
  setEnabled: (enabled: boolean) => request<NotificationsData>('PATCH', '/settings', { enabled }),
  read: (id: number) => request<{ ok: true }>('PATCH', `/${id}/read`),
  readAll: () => request<{ ok: true }>('POST', '/read-all'),
  clear: () => request<{ ok: true }>('DELETE', ''),
};
