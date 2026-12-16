import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { db } from '../../prisma/db.js';
import { UpdateLimitsDto, UpdateSettingsDto } from './dto/update-settings.dto.js';
import { DEFAULT_LIMITS, HARD, getLimits, getSetting, saveLimits, setSetting, type Limits } from './limits.js';
import type { BackupResultDto, SettingsDto, UserSettingsDto } from './settings.types.js';

const APP_VERSION = '1.0.0';
const LANGUAGES = ['ru'];
const TIME_FORMATS = ['24h', '12h'];
const INTERVALS = [15, 30, 60];

const DEFAULT_USER_SETTINGS: UserSettingsDto = {
  notifyTimerFinished: true,
  notifyMissed: true,
  soundEnabled: false,
  language: 'ru',
  timeFormat: '24h',
  scheduleIntervalMin: 30,
};

@Injectable()
export class SettingsService {
  async get(): Promise<SettingsDto> {
    const [user, limits, lastBackupAt] = await Promise.all([this.loadUserSettings(), getLimits(), getSetting('lastBackupAt')]);
    return this.build(user, limits, lastBackupAt);
  }

  async update(dto: UpdateSettingsDto): Promise<SettingsDto> {
    const userId = await this.currentUserId();
    if (userId === null) throw new ConflictException('В базе нет ни одного врача — настройки сохранить некуда');
    await this.loadUserSettings(); // создаст строку настроек, если её ещё нет

    const data: Partial<UserSettingsDto> = {};
    for (const key of ['notifyTimerFinished', 'notifyMissed', 'soundEnabled'] as const) {
      const v = dto[key];
      if (v === undefined) continue;
      if (typeof v !== 'boolean') throw new BadRequestException('Неверное значение переключателя');
      data[key] = v;
    }
    if (dto.language !== undefined) {
      if (!LANGUAGES.includes(dto.language)) throw new BadRequestException('Этот язык пока недоступен');
      data.language = dto.language;
    }
    if (dto.timeFormat !== undefined) {
      if (!TIME_FORMATS.includes(dto.timeFormat)) throw new BadRequestException('Неверный формат времени');
      data.timeFormat = dto.timeFormat as '24h' | '12h';
    }
    if (dto.scheduleIntervalMin !== undefined) {
      if (!INTERVALS.includes(dto.scheduleIntervalMin)) throw new BadRequestException('Интервал расписания: 15, 30 или 60 минут');
      data.scheduleIntervalMin = dto.scheduleIntervalMin as 15 | 30 | 60;
    }
    if (Object.keys(data).length > 0) {
      await db.orm.public.UserSettings.where({ userId }).update(data);
    }
    return this.get();
  }

  async saveLimits(dto: UpdateLimitsDto): Promise<SettingsDto> {
    await saveLimits({
      minCurrentMa: Number(dto?.minCurrentMa),
      maxCurrentMa: Number(dto?.maxCurrentMa),
      minDurationMin: Number(dto?.minDurationMin),
      maxDurationMin: Number(dto?.maxDurationMin),
    });
    return this.get();
  }

  /** Резервная копия: все данные приложения одним JSON-файлом в папке backend/backups. */
  async createBackup(): Promise<BackupResultDto> {
    const [users, userSettings, patients, courses, rooms, devices, appointments, sessions, notifications] = await Promise.all([
      db.orm.public.User.orderBy((x) => x.id.asc()).all(),
      db.orm.public.UserSettings.orderBy((x) => x.id.asc()).all(),
      db.orm.public.Patient.orderBy((x) => x.id.asc()).all(),
      db.orm.public.Course.orderBy((x) => x.id.asc()).all(),
      db.orm.public.Room.orderBy((x) => x.id.asc()).all(),
      db.orm.public.Device.orderBy((x) => x.id.asc()).all(),
      db.orm.public.Appointment.orderBy((x) => x.id.asc()).all(),
      db.orm.public.Session.orderBy((x) => x.id.asc()).all(),
      db.orm.public.Notification.orderBy((x) => x.id.asc()).all(),
    ]);

    const now = new Date();
    const tables = {
      // пароли в копию не попадают
      users: users.map(({ passwordHash: _omit, ...rest }) => rest),
      userSettings,
      patients,
      courses,
      rooms,
      devices,
      appointments,
      sessions,
      notifications,
      limits: await getLimits(),
    };
    const records = Object.entries(tables).reduce((sum, [name, rows]) => sum + (name === 'limits' ? 0 : (rows as unknown[]).length), 0);

    const folder = this.backupFolder();
    await mkdir(folder, { recursive: true });
    const stamp = `${now.getFullYear()}-${this.p(now.getMonth() + 1)}-${this.p(now.getDate())}_${this.p(now.getHours())}-${this.p(now.getMinutes())}-${this.p(now.getSeconds())}`;
    const fileName = `electrocare-backup-${stamp}.json`;
    await writeFile(join(folder, fileName), JSON.stringify({ app: 'ElectroCare', version: APP_VERSION, createdAt: now.toISOString(), tables }, null, 2), 'utf8');

    await setSetting('lastBackupAt', now.toISOString());
    return { createdAt: now.toISOString(), fileName, folder, records };
  }

  // ---------- внутреннее ----------

  private p = (n: number) => String(n).padStart(2, '0');

  private backupFolder() {
    return resolve(process.cwd(), 'backups');
  }

  /** Пока нет авторизации, настройки принадлежат первому врачу. Когда появятся учётные записи — заменить. */
  private async currentUserId(): Promise<number | null> {
    const u = await db.orm.public.User.orderBy((x) => x.id.asc()).first();
    return u?.id ?? null;
  }

  private async loadUserSettings(): Promise<UserSettingsDto> {
    const userId = await this.currentUserId();
    if (userId === null) return { ...DEFAULT_USER_SETTINGS };
    let row = await db.orm.public.UserSettings.where({ userId }).first();
    if (!row) row = await db.orm.public.UserSettings.create({ userId });
    return {
      notifyTimerFinished: row.notifyTimerFinished,
      notifyMissed: row.notifyMissed,
      soundEnabled: row.soundEnabled,
      language: row.language,
      timeFormat: row.timeFormat === '12h' ? '12h' : '24h',
      scheduleIntervalMin: INTERVALS.includes(row.scheduleIntervalMin) ? (row.scheduleIntervalMin as 15 | 30 | 60) : 30,
    };
  }

  private async build(user: UserSettingsDto, limits: Limits, lastBackupAt: string | null): Promise<SettingsDto> {
    const active = await db.orm.public.Course.where({ status: 'ACTIVE' }).all();
    const outOfRange = active.filter(
      (c) =>
        c.currentMa < limits.minCurrentMa ||
        c.currentMa > limits.maxCurrentMa ||
        c.durationMin < limits.minDurationMin ||
        c.durationMin > limits.maxDurationMin,
    ).length;
    return {
      user,
      limits,
      defaultLimits: { ...DEFAULT_LIMITS },
      hardLimits: { ...HARD },
      outOfRangeCourses: outOfRange,
      lastBackupAt,
      backupFolder: this.backupFolder(),
      version: APP_VERSION,
    };
  }
}
