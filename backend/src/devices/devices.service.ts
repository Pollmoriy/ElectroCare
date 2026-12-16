import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { db } from '../../prisma/db.js';
import { assertWithinLimits } from '../settings/limits.js';
import { CreateDeviceDto } from './dto/create-device.dto.js';
import { UpdateDeviceDto } from './dto/update-device.dto.js';
import { AssignDto, StartSessionDto } from './dto/session-actions.dto.js';
import type {
  AssignmentDto,
  AvailableAppointmentDto,
  DeviceDto,
  HistoryItemDto,
  PatientBrief,
  RoomDto,
  SessionDto,
} from './devices.types.js';

// Незавершённая процедура = всё, что ещё не «Завершено» и не «Остановлено»
const ACTIVE_STATUSES = ['WAITING', 'CONNECTING', 'READY', 'RUNNING', 'PAUSED', 'TIME_EXPIRED'] as const;
const OPEN_APPOINTMENT = ['SCHEDULED', 'IN_PROGRESS'] as const;

type PatientRow = { id: number; lastName: string; firstName: string; middleName: string | null };

function shortName(p: PatientRow): PatientBrief {
  const initials = [p.firstName, p.middleName]
    .filter((s): s is string => !!s)
    .map((s) => `${s[0]}.`)
    .join(' ');
  return { id: p.id, shortName: `${p.lastName} ${initials}`.trim() };
}

type SessionRow = {
  id: number;
  status: string;
  appointmentId: number;
  currentMa: number;
  freqMinHz: number;
  freqMaxHz: number;
  durationSec: number;
  elapsedSec: number;
  lastResumedAt: Date | null;
  endedAt: Date | null;
};

/** Сколько секунд процедура уже идёт (с учётом текущего «забега» таймера). */
function elapsedNow(s: SessionRow): number {
  const running =
    s.status === 'RUNNING' && s.lastResumedAt
      ? Math.floor((Date.now() - s.lastResumedAt.getTime()) / 1000)
      : 0;
  return Math.min(s.durationSec, s.elapsedSec + running);
}

@Injectable()
export class DevicesService {
  // ---------- чтение ----------

  async findAll(): Promise<DeviceDto[]> {
    const devices = await db.orm.public.Device.include('room').orderBy((d) => d.id.asc()).all();
    const [sessions, appointments] = await Promise.all([
      this.activeSessions(),
      db.orm.public.Appointment.where((a) => a.status.in([...OPEN_APPOINTMENT]))
        .where((a) => a.deviceId.isNotNull())
        .include('patient')
        .include('course')
        .orderBy((a) => a.startsAt.asc())
        .all(),
    ]);
    return devices.map((d) => {
      const session = sessions.find((s) => s.deviceId === d.id) ?? null;
      const appt = appointments.find((a) => a.deviceId === d.id) ?? null;
      return this.toDto(d, session, appt);
    });
  }

  async findOne(id: number): Promise<DeviceDto> {
    const all = await this.findAll();
    const found = all.find((d) => d.id === id);
    if (!found) throw new NotFoundException(`Устройство #${id} не найдено`);
    return found;
  }

  async history(id: number): Promise<HistoryItemDto[]> {
    await this.getRow(id);
    const rows = await db.orm.public.Session.where({ deviceId: id })
      .where((s) => s.status.in(['COMPLETED', 'STOPPED']))
      .include('patient')
      .orderBy((s) => s.createdAt.desc())
      .limit(10)
      .all();
    return rows.map((s) => ({
      id: s.id,
      endedAt: s.endedAt?.toISOString() ?? null,
      startedAt: s.startedAt?.toISOString() ?? null,
      patient: shortName(s.patient!),
      currentMa: s.currentMa,
      durationSec: s.durationSec,
      status: s.status,
    }));
  }

  async rooms(): Promise<RoomDto[]> {
    return db.orm.public.Room.orderBy((r) => r.name.asc()).all();
  }

  /** Записи, к которым ещё не привязан аппарат — для окна «Привязать пациента». */
  async availableAppointments(): Promise<AvailableAppointmentDto[]> {
    const rows = await db.orm.public.Appointment.where({ status: 'SCHEDULED' })
      .where((a) => a.deviceId.isNull())
      .include('patient')
      .include('course')
      .include('room')
      .orderBy((a) => a.startsAt.asc())
      .limit(50)
      .all();
    return rows.map((a) => ({ ...this.toAssignment(a), room: a.room!.name }));
  }

  // ---------- CRUD устройства ----------

  async create(dto: CreateDeviceDto): Promise<DeviceDto> {
    const name = dto.name?.trim();
    const code = dto.code?.trim();
    if (!name || !code) throw new BadRequestException('Укажите название и код устройства');
    await this.assertCodeFree(code);
    const created = await db.orm.public.Device.create({
      name,
      code,
      roomId: dto.roomId ?? null,
      isSimulated: dto.isSimulated ?? true,
    });
    return this.findOne(created.id);
  }

  async update(id: number, dto: UpdateDeviceDto): Promise<DeviceDto> {
    await this.getRow(id);
    const data: { name?: string; code?: string; roomId?: number | null } = {};
    if (dto.name !== undefined) {
      if (!dto.name.trim()) throw new BadRequestException('Название не может быть пустым');
      data.name = dto.name.trim();
    }
    if (dto.code !== undefined) {
      const code = dto.code.trim();
      if (!code) throw new BadRequestException('Код не может быть пустым');
      await this.assertCodeFree(code, id);
      data.code = code;
    }
    if (dto.roomId !== undefined) data.roomId = dto.roomId;
    if (Object.keys(data).length > 0) {
      await db.orm.public.Device.where({ id }).update(data);
    }
    return this.findOne(id);
  }

  async remove(id: number): Promise<{ deleted: true }> {
    await this.getRow(id);
    if (await db.orm.public.Session.where({ deviceId: id }).first()) {
      throw new ConflictException('У устройства есть история процедур — удалить нельзя');
    }
    await db.transaction(async (tx) => {
      await tx.orm.public.Appointment.where({ deviceId: id }).updateAll({ deviceId: null });
      await tx.orm.public.Device.where({ id }).delete();
    });
    return { deleted: true };
  }

  // ---------- подключение (демо: меняем только статус в БД) ----------

  async connect(id: number): Promise<DeviceDto> {
    await this.getRow(id);
    await db.orm.public.Device.where({ id }).update({ connectionStatus: 'CONNECTED' });
    return this.findOne(id);
  }

  async disconnect(id: number): Promise<DeviceDto> {
    await this.getRow(id);
    const s = await this.currentSession(id);
    if (s && (s.status === 'RUNNING' || s.status === 'PAUSED' || s.status === 'TIME_EXPIRED')) {
      throw new ConflictException('Нельзя отключить аппарат, пока процедура не завершена');
    }
    await db.orm.public.Device.where({ id }).update({ connectionStatus: 'DISCONNECTED' });
    return this.findOne(id);
  }

  // ---------- привязка пациента ----------

  async assign(id: number, dto: AssignDto): Promise<DeviceDto> {
    await this.getRow(id);
    const appt = await db.orm.public.Appointment.where({ id: dto.appointmentId }).first();
    if (!appt) throw new NotFoundException('Запись не найдена');
    if (appt.status !== 'SCHEDULED') {
      throw new ConflictException('Привязать аппарат можно только к запланированной записи');
    }
    await db.orm.public.Appointment.where({ id: appt.id }).update({ deviceId: id });
    return this.findOne(id);
  }

  async unassign(id: number, dto: AssignDto): Promise<DeviceDto> {
    await this.getRow(id);
    const appt = await db.orm.public.Appointment.where({ id: dto.appointmentId }).first();
    if (!appt || appt.deviceId !== id) throw new NotFoundException('Запись не привязана к этому аппарату');
    if (appt.status !== 'SCHEDULED') {
      throw new ConflictException('Нельзя отвязать аппарат от записи, которая уже идёт');
    }
    await db.orm.public.Appointment.where({ id: appt.id }).update({ deviceId: null });
    return this.findOne(id);
  }

  // ---------- процедура на аппарате ----------

  async startSession(id: number, dto: StartSessionDto): Promise<DeviceDto> {
    const device = await this.getRow(id);
    if (device.connectionStatus !== 'CONNECTED') {
      throw new ConflictException('Сначала подключите аппарат');
    }
    if (await this.currentSession(id)) {
      throw new ConflictException('На аппарате уже есть незавершённая процедура');
    }

    const open = await db.orm.public.Appointment.where((a) => a.status.in([...OPEN_APPOINTMENT]))
      .where({ deviceId: id })
      .include('course')
      .orderBy((a) => a.startsAt.asc())
      .all();
    const appt = dto.appointmentId ? open.find((a) => a.id === dto.appointmentId) : open[0];
    if (!appt) throw new BadRequestException('К аппарату не привязан пациент');

    const busy = await db.orm.public.Session.where({ patientId: appt.patientId })
      .where((s) => s.status.in([...ACTIVE_STATUSES]))
      .first();
    if (busy) throw new ConflictException('У пациента уже идёт процедура на другом аппарате');

    const params = {
      currentMa: dto.currentMa ?? appt.course!.currentMa,
      freqMinHz: dto.freqMinHz ?? appt.course!.freqMinHz,
      freqMaxHz: dto.freqMaxHz ?? appt.course!.freqMaxHz,
      durationSec: Math.round((dto.durationMin ?? appt.course!.durationMin) * 60),
    };
    await this.validateParams(params);

    const now = new Date();
    await db.transaction(async (tx) => {
      await tx.orm.public.Session.create({
        appointmentId: appt.id,
        patientId: appt.patientId,
        courseId: appt.courseId,
        deviceId: id,
        status: 'RUNNING',
        ...params,
        elapsedSec: 0,
        startedAt: now,
        lastResumedAt: now,
      });
      await tx.orm.public.Appointment.where({ id: appt.id }).update({ status: 'IN_PROGRESS' });
    });
    return this.findOne(id);
  }

  async pauseSession(id: number): Promise<DeviceDto> {
    const s = await this.requireSession(id, ['RUNNING'], 'Поставить на паузу можно только идущую процедуру');
    await db.orm.public.Session.where({ id: s.id }).update({
      status: 'PAUSED',
      elapsedSec: elapsedNow(s),
      lastResumedAt: null,
    });
    return this.findOne(id);
  }

  async resumeSession(id: number): Promise<DeviceDto> {
    const s = await this.requireSession(id, ['PAUSED'], 'Продолжить можно только процедуру на паузе');
    await db.orm.public.Session.where({ id: s.id }).update({
      status: 'RUNNING',
      lastResumedAt: new Date(),
    });
    return this.findOne(id);
  }

  /** Досрочная остановка. В курс не засчитывается, запись снова становится «запланированной». */
  async stopSession(id: number): Promise<DeviceDto> {
    const s = await this.requireSession(
      id,
      ['RUNNING', 'PAUSED', 'TIME_EXPIRED'],
      'Остановить можно только идущую процедуру',
    );
    await db.transaction(async (tx) => {
      await tx.orm.public.Session.where({ id: s.id }).update({
        status: 'STOPPED',
        elapsedSec: elapsedNow(s),
        lastResumedAt: null,
        endedAt: new Date(),
      });
      await tx.orm.public.Appointment.where({ id: s.appointmentId }).update({ status: 'SCHEDULED' });
    });
    return this.findOne(id);
  }

  /** Врач подтверждает, что процедура фактически завершена → курс получает +1. */
  async confirmSession(id: number): Promise<DeviceDto> {
    const s = await this.requireSession(
      id,
      ['TIME_EXPIRED'],
      'Подтвердить можно только процедуру, у которой истекло время',
    );
    await db.transaction(async (tx) => {
      const session = await tx.orm.public.Session.where({ id: s.id }).firstOrThrow();
      await tx.orm.public.Session.where({ id: s.id }).update({
        status: 'COMPLETED',
        confirmedAt: new Date(),
      });
      await tx.orm.public.Appointment.where({ id: s.appointmentId }).update({ status: 'COMPLETED' });
      const course = await tx.orm.public.Course.where({ id: session.courseId }).firstOrThrow();
      const done = course.completedProcedures + 1;
      await tx.orm.public.Course.where({ id: course.id }).update({
        completedProcedures: done,
        status: done >= course.totalProcedures ? 'COMPLETED' : course.status,
      });
    });
    return this.findOne(id);
  }

  /** Перевести в «Время истекло» все процедуры, у которых таймер дошёл до нуля (нужно для уведомлений). */
  async syncExpired(): Promise<void> {
    await this.activeSessions();
  }

  // ---------- внутренние помощники ----------

  private async getRow(id: number) {
    const d = await db.orm.public.Device.where({ id }).first();
    if (!d) throw new NotFoundException(`Устройство #${id} не найдено`);
    return d;
  }

  private async assertCodeFree(code: string, exceptId?: number) {
    const same = await db.orm.public.Device.where({ code }).first();
    if (same && same.id !== exceptId) throw new ConflictException(`Код «${code}» уже занят`);
  }

  private async validateParams(p: { currentMa: number; freqMinHz: number; freqMaxHz: number; durationSec: number }) {
    if (!(p.currentMa > 0 && p.currentMa <= 50)) throw new BadRequestException('Ток должен быть от 0 до 50 мА');
    if (!(p.freqMinHz > 0 && p.freqMinHz < p.freqMaxHz)) throw new BadRequestException('Неверный диапазон частот');
    if (!(p.durationSec >= 60 && p.durationSec <= 60 * 60)) throw new BadRequestException('Время — от 1 до 60 минут');
    // Пределы тока и таймера из «Настройки → Устройства» (врач может ужесточить аппаратные границы)
    await assertWithinLimits(p.currentMa, p.durationSec / 60);
  }

  /** Все незавершённые процедуры. Если таймер уже истёк — переводим в «Время истекло». */
  private async activeSessions() {
    const rows = await db.orm.public.Session.where((s) => s.status.in([...ACTIVE_STATUSES]))
      .include('patient')
      .all();
    for (const s of rows) {
      if (s.status === 'RUNNING' && elapsedNow(s) >= s.durationSec) {
        const endedAt = new Date();
        await db.orm.public.Session.where({ id: s.id }).update({
          status: 'TIME_EXPIRED',
          elapsedSec: s.durationSec,
          lastResumedAt: null,
          endedAt,
        });
        s.status = 'TIME_EXPIRED';
        s.elapsedSec = s.durationSec;
        s.lastResumedAt = null;
      }
    }
    return rows;
  }

  private async currentSession(deviceId: number) {
    return (await this.activeSessions()).find((s) => s.deviceId === deviceId) ?? null;
  }

  private async requireSession(deviceId: number, allowed: string[], message: string) {
    await this.getRow(deviceId);
    const s = await this.currentSession(deviceId);
    if (!s) throw new NotFoundException('На аппарате нет активной процедуры');
    if (!allowed.includes(s.status)) throw new ConflictException(message);
    return s;
  }

  private toAssignment(a: {
    id: number;
    startsAt: Date;
    procedureNumber: number;
    patient: PatientRow | null;
    course: { totalProcedures: number; currentMa: number; freqMinHz: number; freqMaxHz: number; durationMin: number } | null;
  }): AssignmentDto {
    return {
      appointmentId: a.id,
      patient: shortName(a.patient!),
      startsAt: a.startsAt.toISOString(),
      procedureNumber: a.procedureNumber,
      totalProcedures: a.course!.totalProcedures,
      currentMa: a.course!.currentMa,
      freqMinHz: a.course!.freqMinHz,
      freqMaxHz: a.course!.freqMaxHz,
      durationSec: a.course!.durationMin * 60,
    };
  }

  private toDto(
    d: { id: number; name: string; code: string; isSimulated: boolean; connectionStatus: string; room: { id: number; name: string } | null },
    s: (SessionRow & { patient: PatientRow | null }) | null,
    a: Parameters<DevicesService['toAssignment']>[0] | null,
  ): DeviceDto {
    const session: SessionDto | null = s
      ? {
          id: s.id,
          status: s.status as SessionDto['status'],
          patient: shortName(s.patient!),
          appointmentId: s.appointmentId,
          currentMa: s.currentMa,
          freqMinHz: s.freqMinHz,
          freqMaxHz: s.freqMaxHz,
          durationSec: s.durationSec,
          elapsedSec: elapsedNow(s),
          remainingSec: Math.max(0, s.durationSec - elapsedNow(s)),
        }
      : null;
    return {
      id: d.id,
      name: d.name,
      code: d.code,
      isSimulated: d.isSimulated,
      connectionStatus: d.connectionStatus as DeviceDto['connectionStatus'],
      room: d.room ? { id: d.room.id, name: d.room.name } : null,
      session,
      assignment: a ? this.toAssignment(a) : null,
    };
  }
}
