/** Перенос / изменение записи. Передавайте только то, что меняется. */
export class UpdateScheduleDto {
  startsAt?: string;
  durationMin?: number;
  roomId?: number;
  deviceId?: number | null;
}
