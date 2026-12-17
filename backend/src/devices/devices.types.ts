// Формат данных, который backend отдаёт странице «Устройства».
// Frontend использует такой же набор типов (frontend/src/pages/Devices/types.ts).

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
  procedureNumber: number; // «4» из «4 из 10»
  totalProcedures: number;
  // durationSec здесь — длительность записи из расписания: это и значение по умолчанию, и потолок для таймера
}

/** Пределы из «Настройки → Устройства» — фронтенд подсказывает их в полях ввода. */
export interface LimitsDto {
  minCurrentMa: number;
  maxCurrentMa: number;
  minDurationMin: number;
  maxDurationMin: number;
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
  limits: LimitsDto;
}

export interface HistoryItemDto {
  id: number;
  endedAt: string | null;
  startedAt: string | null;
  patient: PatientBrief;
  currentMa: number;
  durationSec: number;
  status: SessionStatus;
}

export interface RoomDto {
  id: number;
  name: string;
}

export interface AvailableAppointmentDto extends AssignmentDto {
  room: string;
}
