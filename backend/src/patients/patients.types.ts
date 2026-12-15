// Формат данных, который backend отдаёт странице «Пациенты».
// Frontend использует такой же набор типов (frontend/src/pages/Patients/types.ts).

export type CourseStatus = 'ACTIVE' | 'COMPLETED' | 'CANCELED';
export type SessionResult = 'COMPLETED' | 'STOPPED';

/** Курс процедур вместе с назначенными параметрами. */
export interface CourseDto {
  id: number;
  name: string;
  status: CourseStatus;
  totalProcedures: number;
  completedProcedures: number;
  currentMa: number;
  freqMinHz: number;
  freqMaxHz: number;
  durationMin: number;
}

/** Строка таблицы «Пациенты». */
export interface PatientListItemDto {
  id: number;
  lastName: string;
  firstName: string;
  middleName: string | null;
  fullName: string; // «Иванов Иван Иванович»
  birthDate: string; // «1985-05-12»
  course: CourseDto | null; // активный курс, а если его нет — последний
  lastProcedureAt: string | null; // ISO, когда врач подтвердил последнюю процедуру
}

export interface HistoryItemDto {
  id: number;
  startedAt: string | null;
  endedAt: string | null;
  procedureNumber: number | null; // «4» из «4 из 10»
  device: { id: number; name: string; code: string };
  room: string | null;
  currentMa: number;
  freqMinHz: number;
  freqMaxHz: number;
  durationSec: number;
  elapsedSec: number;
  status: SessionResult;
}

export interface UpcomingDto {
  id: number;
  startsAt: string;
  procedureNumber: number;
  totalProcedures: number;
  room: string;
  device: { id: number; name: string; code: string } | null;
}

export interface PatientDevicesDto {
  id: number;
  name: string;
  code: string;
  room: string | null;
  current: boolean; // сейчас привязан к пациенту
}

/** Карточка пациента. */
export interface PatientCardDto {
  id: number;
  lastName: string;
  firstName: string;
  middleName: string | null;
  fullName: string;
  birthDate: string;
  age: number;
  activeCourse: CourseDto | null;
  pastCourses: CourseDto[];
  upcoming: UpcomingDto[];
  devices: PatientDevicesDto[];
  history: HistoryItemDto[];
  /** Что будет удалено вместе с пациентом (для окна подтверждения). */
  related: { courses: number; appointments: number; sessions: number; busyNow: boolean };
}
