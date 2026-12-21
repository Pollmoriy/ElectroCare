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

/** Состояние пульта: что выставлено кнопками и что сейчас происходит на приборе. */
export interface RemoteDto {
  range: 5 | 50; // диапазон тока, мА
  stepMa: number; // шаг одного нажатия «+» / «−»
  maxMa: number; // до какого тока можно поднять (диапазон и предел из «Настроек»)
  started: boolean; // нажимали «Старт» (таймер установки времени включён)
  interval: number | null; // 0 — «по часам врача», 10–30 — минуты, null — не выбрано
  allowedIntervals: number[]; // какие минуты можно выбрать кнопкой «Время» для этой записи
  infiniteAllowed: boolean; // доступен ли режим «по часам врача»
  circuit: boolean; // цепь замкнута (пациент подключён)
  currentMa: number; // ток на выходе прямо сейчас
  setMa: number; // установленное значение тока (помнит прибор при обрыве цепи)
  atLimit: boolean; // ток дошёл до предела
  circuitBroken: boolean; // обрыв цепи во время процедуры
  targetMa: number | null; // до какого тока сейчас плавно поднимается ток (если врач задал число)
  infinite: boolean; // идёт процедура «по часам врача»
  sound: 'short' | 'long' | 'finish' | null; // сигнал, который подал прибор в ответ на последнее нажатие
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
  remote: RemoteDto;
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
