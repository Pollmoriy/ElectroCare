// Типы данных страницы «Пациенты» (совпадают с ответами backend: /api/patients,
// см. backend/src/patients/patients.types.ts).

export type CourseStatus = 'ACTIVE' | 'COMPLETED' | 'CANCELED';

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

export interface PatientListItem {
  id: number;
  lastName: string;
  firstName: string;
  middleName: string | null;
  fullName: string;
  birthDate: string; // «1985-05-12»
  course: CourseDto | null;
  lastProcedureAt: string | null;
}

export interface HistoryItem {
  id: number;
  startedAt: string | null;
  endedAt: string | null;
  procedureNumber: number | null;
  device: { id: number; name: string; code: string };
  room: string | null;
  currentMa: number;
  freqMinHz: number;
  freqMaxHz: number;
  durationSec: number;
  elapsedSec: number;
  status: 'COMPLETED' | 'STOPPED';
}

export interface Upcoming {
  id: number;
  startsAt: string;
  procedureNumber: number;
  totalProcedures: number;
  room: string;
  device: { id: number; name: string; code: string } | null;
}

export interface PatientDevice {
  id: number;
  name: string;
  code: string;
  room: string | null;
  current: boolean;
}

export interface PatientCard {
  id: number;
  lastName: string;
  firstName: string;
  middleName: string | null;
  fullName: string;
  birthDate: string;
  age: number;
  activeCourse: CourseDto | null;
  pastCourses: CourseDto[];
  upcoming: Upcoming[];
  devices: PatientDevice[];
  history: HistoryItem[];
  related: { courses: number; appointments: number; sessions: number; busyNow: boolean };
}

/** Что отправляем при создании/изменении пациента и курса. */
export interface CourseBody {
  totalProcedures: number;
  currentMa: number;
  freqMinHz: number;
  freqMaxHz: number;
  durationMin: number;
}

export interface PatientBody {
  lastName: string;
  firstName: string;
  middleName: string | null;
  birthDate: string;
}
