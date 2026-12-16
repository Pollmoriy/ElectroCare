/** Личные настройки врача. Передавайте только то, что меняется. */
export class UpdateSettingsDto {
  notifyTimerFinished?: boolean;
  notifyMissed?: boolean;
  soundEnabled?: boolean;
  language?: string;
  timeFormat?: string;
  scheduleIntervalMin?: number;
}

export class UpdateLimitsDto {
  minCurrentMa: number;
  maxCurrentMa: number;
  minDurationMin: number;
  maxDurationMin: number;
}
