// Типы данных Главной страницы. Повторяют ответы backend:
//  - устройства: backend/src/devices/devices.types.ts
//  - расписание: backend/src/schedule/schedule.types.ts
// Если меняете там — меняйте и здесь.

export type ConnectionStatus = 'DISCONNECTED' | 'CONNECTING' | 'CONNECTED';

export type SessionStatus =
  | 'WAITING'
  | 'CONNECTING'
  | 'READY'
  | 'RUNNING'
  | 'PAUSED'
  | 'TIME_EXPIRED'
  | 'COMPLETED'
  | 'STOPPED';

export interface PatientBrief {
  id: number;
  shortName: string; // «Иванов И. И.»
}

export interface ProcedureParams {
  currentMa: number;
  freqMinHz: number;
  freqMaxHz: number;
  durationSec: number;
}

export interface SessionDto extends ProcedureParams {
  id: number;
  status: SessionStatus;
  patient: PatientBrief;
  appointmentId: number;
  elapsedSec: number;
  remainingSec: number; // сервер считает его на момент ответа
}

export interface AssignmentDto extends ProcedureParams {
  appointmentId: number;
  patient: PatientBrief;
  startsAt: string;
  procedureNumber: number;
  totalProcedures: number;
}

export interface DeviceDto {
  id: number;
  name: string;
  code: string;
  isSimulated: boolean;
  connectionStatus: ConnectionStatus;
  room: { id: number; name: string } | null;
  session: SessionDto | null; // текущая (незавершённая) процедура
  assignment: AssignmentDto | null; // ближайшая запись, привязанная к аппарату
  remote?: { range: 5 | 50; currentMa: number; intervalMin: number | null; patientConnected: boolean }; // состояние пульта
}

export type AppointmentStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELED' | 'MISSED';

export interface AppointmentDto {
  id: number;
  startsAt: string;
  durationMin: number;
  status: AppointmentStatus;
  procedureNumber: number;
  totalProcedures: number;
  patient: { id: number; shortName: string; fullName: string };
  courseId: number;
  courseName: string;
  room: { id: number; name: string };
  device: { id: number; name: string; code: string } | null;
  sessionStatus: string | null;
}

export interface ScheduleDto {
  appointments: AppointmentDto[];
  rooms: { id: number; name: string }[];
}

/** Устройство + момент, когда сервер прислал его данные (от него отсчитываем таймер). */
export interface DeviceItem {
  device: DeviceDto;
  at: number;
}
