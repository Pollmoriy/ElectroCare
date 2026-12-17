// Формат данных, который backend отдаёт странице «Расписание».
// Frontend использует такой же набор типов (frontend/src/pages/Schedule/types.ts).

export type AppointmentStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELED' | 'MISSED';

export interface RoomDto {
  id: number;
  name: string;
}

export interface AppointmentDto {
  id: number;
  startsAt: string; // ISO
  durationMin: number;
  status: AppointmentStatus; // «Пропущено» считается по времени: запись прошла, а процедура не начиналась
  procedureNumber: number; // «4» из «4 из 10»
  totalProcedures: number;
  patient: { id: number; shortName: string; fullName: string };
  courseId: number;
  courseName: string;
  room: RoomDto;
  device: { id: number; name: string; code: string } | null;
  sessionStatus: string | null; // состояние процедуры на аппарате (RUNNING, PAUSED, TIME_EXPIRED ...)
}

export interface ScheduleDto {
  appointments: AppointmentDto[];
  rooms: RoomDto[];
}

/** Пациент с активным курсом, на который ещё можно записаться. */
export interface PatientOptionDto {
  patientId: number;
  fullName: string;
  shortName: string;
  courseId: number;
  courseName: string;
  procedureNumber: number; // какая по счёту будет следующая процедура
  totalProcedures: number;
  durationMin: number;
}

export interface DeviceOptionDto {
  id: number;
  name: string;
  code: string;
  roomId: number | null;
}

export interface FormOptionsDto {
  patients: PatientOptionDto[];
  rooms: RoomDto[];
  devices: DeviceOptionDto[];
  /** Допустимая длительность процедуры из «Настройки → Устройства» */
  limits: { minDurationMin: number; maxDurationMin: number };
}
