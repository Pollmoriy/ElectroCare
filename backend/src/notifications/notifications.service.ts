import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { db } from '../../prisma/db.js';
import { DevicesService } from '../devices/devices.service.js';
import type { NotificationItemDto, NotificationKind, NotificationsDto } from './notifications.types.js';

// Уведомление хранится в таблице Notification. Поле type = «ВИД:id» (например «TIMER_FINISHED:12»):
// по нему мы не создаём одно и то же уведомление дважды, не меняя схему БД.
// «Очистить» не удаляет строки, а добавляет к type суффикс «:cleared»: уведомление исчезает из списка,
// но система помнит, что о нём уже сообщала (иначе после очистки оно появилось бы снова).
const MISSED_WINDOW_MS = 3 * 60 * 60 * 1000; // о пропуске говорим, пока с записи прошло не больше 3 часов
const LIST_LIMIT = 30;
const CLEARED = ':cleared';

type PatientRow = { lastName: string; firstName: string; middleName: string | null };

function shortName(p: PatientRow): string {
  const initials = [p.firstName, p.middleName]
    .filter((s): s is string => !!s)
    .map((s) => `${s[0]}.`)
    .join(' ');
  return `${p.lastName} ${initials}`.trim();
}

const hhmm = (d: Date) => d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

@Injectable()
export class NotificationsService {
  private syncing: Promise<void> | null = null;

  constructor(private readonly devices: DevicesService) {}

  // ---------- чтение ----------

  async list(): Promise<NotificationsDto> {
    await this.sync();
    const prefs = await this.prefs();
    const rows = (await db.orm.public.Notification.orderBy((n) => n.id.desc()).limit(300).all()).filter(
      (n) => !n.type.endsWith(CLEARED),
    );
    return {
      enabled: prefs.notifyTimerFinished || prefs.notifyMissed,
      ...prefs,
      unreadCount: rows.filter((n) => !n.isRead).length,
      items: rows.slice(0, LIST_LIMIT).map((n) => this.toDto(n)),
    };
  }

  // ---------- действия ----------

  async markRead(id: number): Promise<{ ok: true }> {
    const row = await db.orm.public.Notification.where({ id }).first();
    if (!row) throw new NotFoundException('Уведомление не найдено');
    await db.orm.public.Notification.where({ id }).update({ isRead: true });
    return { ok: true };
  }

  async markAllRead(): Promise<{ ok: true }> {
    await db.orm.public.Notification.where({ isRead: false }).updateAll({ isRead: true });
    return { ok: true };
  }

  async clear(): Promise<{ ok: true }> {
    const rows = await db.orm.public.Notification.orderBy((n) => n.id.desc()).limit(300).all();
    for (const n of rows) {
      if (n.type.endsWith(CLEARED)) continue;
      await db.orm.public.Notification.where({ id: n.id }).update({ type: n.type + CLEARED, isRead: true });
    }
    return { ok: true };
  }

  /** Включить или выключить все уведомления сразу (те же настройки, что на странице «Настройки»). */
  async setEnabled(enabled: boolean): Promise<NotificationsDto> {
    const userId = await this.currentUserId();
    if (userId === null) throw new ConflictException('В базе нет ни одного врача — настройки сохранить некуда');
    await this.prefs(); // создаст строку настроек, если её ещё нет
    await db.orm.public.UserSettings.where({ userId }).update({
      notifyTimerFinished: enabled,
      notifyMissed: enabled,
    });
    return this.list();
  }

  // ---------- создание уведомлений ----------

  /** Проверяем, не случилось ли что-то новое, и создаём уведомления. Параллельные вызовы ждут один и тот же проход. */
  private async sync(): Promise<void> {
    if (!this.syncing) {
      this.syncing = this.doSync()
        .catch(() => undefined) // сбой проверки не должен ломать показ уже созданных уведомлений
        .finally(() => {
          this.syncing = null;
        });
    }
    return this.syncing;
  }

  private async doSync(): Promise<void> {
    await this.devices.syncExpired(); // таймеры, дошедшие до нуля, → «Время истекло»
    const prefs = await this.prefs();
    if (!prefs.notifyTimerFinished && !prefs.notifyMissed) return;

    const userId = await this.currentUserId();
    const existing = new Set(
      (await db.orm.public.Notification.orderBy((n) => n.id.desc()).limit(500).all()).map((n) =>
        n.type.endsWith(CLEARED) ? n.type.slice(0, -CLEARED.length) : n.type,
      ),
    );

    if (prefs.notifyTimerFinished) {
      const expired = await db.orm.public.Session.where({ status: 'TIME_EXPIRED' })
        .include('patient')
        .include('device', (d) => d.include('room'))
        .all();
      for (const s of expired) {
        const type = `TIMER_FINISHED:${s.id}`;
        if (existing.has(type)) continue;
        const parts = [shortName(s.patient!), s.device!.room?.name, s.device!.code].filter(Boolean);
        await db.orm.public.Notification.create({ userId, type, message: parts.join(' · ') });
      }
    }

    if (prefs.notifyMissed) {
      const now = Date.now();
      const scheduled = await db.orm.public.Appointment.where({ status: 'SCHEDULED' })
        .include('patient')
        .include('room')
        .all();
      for (const a of scheduled) {
        const endsAt = a.startsAt.getTime() + a.durationMin * 60_000;
        if (endsAt >= now || now - endsAt > MISSED_WINDOW_MS) continue;
        const type = `MISSED:${a.id}`;
        if (existing.has(type)) continue;
        const parts = [shortName(a.patient!), a.room?.name, `запись на ${hhmm(a.startsAt)}`].filter(Boolean);
        await db.orm.public.Notification.create({ userId, type, message: parts.join(' · ') });
      }
    }
  }

  // ---------- помощники ----------

  private async currentUserId(): Promise<number | null> {
    const u = await db.orm.public.User.orderBy((x) => x.id.asc()).first();
    return u?.id ?? null;
  }

  private async prefs() {
    const userId = await this.currentUserId();
    if (userId === null) return { notifyTimerFinished: true, notifyMissed: true, soundEnabled: false };
    let row = await db.orm.public.UserSettings.where({ userId }).first();
    if (!row) row = await db.orm.public.UserSettings.create({ userId });
    return {
      notifyTimerFinished: row.notifyTimerFinished,
      notifyMissed: row.notifyMissed,
      soundEnabled: row.soundEnabled,
    };
  }

  private toDto(n: { id: number; type: string; message: string; isRead: boolean; createdAt: Date }): NotificationItemDto {
    return {
      id: n.id,
      kind: n.type.split(':')[0] as NotificationKind,
      message: n.message,
      isRead: n.isRead,
      createdAt: n.createdAt.toISOString(),
    };
  }
}
