export class CreateScheduleDto {
  patientId: number;
  courseId?: number; // если не указан — берём единственный активный курс пациента
  roomId: number;
  deviceId?: number | null; // аппарат можно назначить позже
  startsAt: string; // ISO-дата и время начала
  durationMin?: number; // если не указана — берём из курса
}
