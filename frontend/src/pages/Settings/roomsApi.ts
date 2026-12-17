import { API_URL } from '../../services/api';

// Запросы карточки «Кабинеты» (/api/settings/rooms). Текст ошибки сервера показываем врачу как есть.

export interface RoomInfo {
  id: number;
  name: string;
  devicesCount: number;
  appointmentsCount: number;
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}/settings/rooms${path}`, {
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

export const roomsApi = {
  list: () => request<RoomInfo[]>('GET', ''),
  create: (name: string) => request<RoomInfo>('POST', '', { name }),
  rename: (id: number, name: string) => request<RoomInfo>('PATCH', `/${id}`, { name }),
  remove: (id: number) => request<{ deleted: true }>('DELETE', `/${id}`),
};
