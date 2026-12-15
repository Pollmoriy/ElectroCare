import { API_URL } from '../../services/api';
import type { CourseBody, PatientBody, PatientCard, PatientListItem } from './types';

// Все запросы страницы «Пациенты» к backend (/api/patients/...).
// Данные приходят из PostgreSQL через NestJS. Тексты ошибок сервера («Пациент уже есть» и т.п.)
// показываем врачу как есть.

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}/patients${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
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

export const patientsApi = {
  list: () => request<PatientListItem[]>('GET', ''),
  get: (id: number) => request<PatientCard>('GET', `/${id}`),
  create: (body: PatientBody & { course: CourseBody | null }) => request<PatientCard>('POST', '', body),
  update: (id: number, body: Partial<PatientBody>) => request<PatientCard>('PATCH', `/${id}`, body),
  remove: (id: number) => request<{ deleted: true }>('DELETE', `/${id}`),

  createCourse: (id: number, body: CourseBody) => request<PatientCard>('POST', `/${id}/courses`, body),
  updateCourse: (id: number, courseId: number, body: Partial<CourseBody>) =>
    request<PatientCard>('PATCH', `/${id}/courses/${courseId}`, body),
  cancelCourse: (id: number, courseId: number) =>
    request<PatientCard>('PATCH', `/${id}/courses/${courseId}`, { status: 'CANCELED' }),
};
