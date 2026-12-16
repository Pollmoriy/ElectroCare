// Формат данных страницы «Настройки» (совпадает с backend/src/settings/settings.types.ts).

export interface UserSettings {
  notifyTimerFinished: boolean;
  notifyMissed: boolean;
  soundEnabled: boolean;
  language: string;
  timeFormat: '24h' | '12h';
  scheduleIntervalMin: 15 | 30 | 60;
}

export interface Limits {
  minCurrentMa: number;
  maxCurrentMa: number;
  minDurationMin: number;
  maxDurationMin: number;
}

export interface SettingsData {
  user: UserSettings;
  limits: Limits;
  defaultLimits: Limits;
  hardLimits: Limits;
  outOfRangeCourses: number;
  lastBackupAt: string | null;
  backupFolder: string;
  version: string;
}

export interface BackupResult {
  createdAt: string;
  fileName: string;
  folder: string;
  records: number;
}

export type TabId = 'general' | 'devices' | 'notifications' | 'interface';
