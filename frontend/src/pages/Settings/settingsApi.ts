import { API_URL } from '../../services/api';
import type { BackupResult, Limits, SettingsData, UserSettings } from './types';

// Все запросы страницы «Настройки» к backend (/api/settings/...).
// Текст ошибки сервера показываем врачу как есть.

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}/settings${path}`, {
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

export const settingsApi = {
  get: () => request<SettingsData>('GET', ''),
  update: (patch: Partial<UserSettings>) => request<SettingsData>('PATCH', '', patch),
  saveLimits: (limits: Limits) => request<SettingsData>('PUT', '/limits', limits),
  backup: () => request<BackupResult>('POST', '/backup'),
};
