// Формат данных страницы «Расписание» (совпадает с backend/src/schedule/schedule.types.ts).

export type AppointmentStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELED' | 'MISSED';

export interface RoomDto {
  id: number;
  name: string;
}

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
  room: RoomDto;
  device: { id: number; name: string; code: string } | null;
  sessionStatus: string | null;
}

export interface ScheduleDto {
  appointments: AppointmentDto[];
  rooms: RoomDto[];
}

export interface PatientOptionDto {
  patientId: number;
  fullName: string;
  shortName: string;
  courseId: number;
  courseName: string;
  procedureNumber: number;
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

export type ViewMode = 'day' | 'week' | 'month';
