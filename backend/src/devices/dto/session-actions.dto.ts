/** Запуск процедуры. Всё необязательно: по умолчанию берутся параметры курса пациента. */
export class StartSessionDto {
  appointmentId?: number;
  currentMa?: number;
  freqMinHz?: number;
  freqMaxHz?: number;
  durationMin?: number;
}

export class AssignDto {
  appointmentId: number;
}
