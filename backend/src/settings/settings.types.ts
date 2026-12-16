// Формат данных, который backend отдаёт странице «Настройки».
// Frontend использует такой же набор типов (frontend/src/pages/Settings/types.ts).

export interface UserSettingsDto {
  notifyTimerFinished: boolean;
  notifyMissed: boolean;
  soundEnabled: boolean;
  language: string; // «ru»
  timeFormat: '24h' | '12h';
  scheduleIntervalMin: 15 | 30 | 60;
}

export interface LimitsDto {
  minCurrentMa: number;
  maxCurrentMa: number;
  minDurationMin: number;
  maxDurationMin: number;
}

export interface SettingsDto {
  user: UserSettingsDto;
  limits: LimitsDto;
  defaultLimits: LimitsDto;
  hardLimits: LimitsDto; // за эти границы пределы вынести нельзя
  outOfRangeCourses: number; // сколько активных курсов не укладываются в текущие пределы
  lastBackupAt: string | null;
  backupFolder: string;
  version: string;
}

export interface BackupResultDto {
  createdAt: string;
  fileName: string;
  folder: string;
  records: number;
}
