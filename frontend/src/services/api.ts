// Единое место для запросов к backend (NestJS). Пока backend отдаёт заглушки.
export const API_URL = 'http://localhost:3000/api';

export async function apiGet<T>(path: string): Promise<T> {
  const response = await fetch(`${API_URL}${path}`);
  if (!response.ok) throw new Error(`Ошибка запроса: ${response.status}`);
  return response.json() as Promise<T>;
}

export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Ошибка запроса: ${response.status}`);
  return response.json() as Promise<T>;
}
