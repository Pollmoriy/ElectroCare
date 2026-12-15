// Общие типы приложения. Если меняете — сообщите второму разработчику.

/** Статусы процедуры (раздел 5 ТЗ) */
export type ProcedureStatus =
  | 'waiting' // Ожидает
  | 'connecting' // Подключение
  | 'ready' // Готово
  | 'running' // Выполняется
  | 'paused' // Пауза
  | 'timeExpired' // Время истекло — нужно подтверждение врача
  | 'completed' // Завершено
  | 'stopped'; // Остановлено

export const PROCEDURE_STATUS_LABELS: Record<ProcedureStatus, string> = {
  waiting: 'Ожидает',
  connecting: 'Подключение',
  ready: 'Готово',
  running: 'Выполняется',
  paused: 'Пауза',
  timeExpired: 'Время истекло',
  completed: 'Завершено',
  stopped: 'Остановлено',
};

export interface Patient {
  id: number;
  fullName: string;
  birthDate: string; // ISO-дата
}

export interface Device {
  id: number;
  name: string; // например "ЭФ-001"
  room: string; // кабинет
  connected: boolean;
  patientId?: number;
}
