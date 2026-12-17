import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { db } from '../../prisma/db.js';
import { getLimits } from '../settings/limits.js';
import { CreateScheduleDto } from './dto/create-schedule.dto.js';
import { UpdateScheduleDto } from './dto/update-schedule.dto.js';
import type {
  AppointmentDto,
  AppointmentStatus,
  FormOptionsDto,
  PatientOptionDto,
  ScheduleDto,
} from './schedule.types.js';

// Записи, которые ещё «живые» (можно конфликтовать по времени)
const OPEN = ['SCHEDULED', 'IN_PROGRESS'] as const;
// Записи, которые занимают номер в курсе (отменённые и пропущенные — нет)
const COUNTED = ['COMPLETED', 'SCHEDULED', 'IN_PROGRESS'] as const;
// Что показываем в календаре (отменённые скрываем)
const VISIBLE = ['SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'MISSED'] as const;
const ACTIVE_SESSION = ['WAITING', 'CONNECTING', 'READY', 'RUNNING', 'PAUSED', 'TIME_EXPIRED'] as const;

// Запись «просрочена»: время прошло, а процедура так и не началась (пациент не пришёл)
const PRE_START = ['WAITING', 'CONNECTING', 'READY'] as const;
const isStale = (a: { status: string; startsAt: Date; durationMin: number }) =>
  a.status === 'SCHEDULED' && a.startsAt.getTime() + a.durationMin * 60000 < Date.now();

type PatientRow = { id: number; lastName: string; firstName: string; middleName: string | null };

type ApptRow = {
  id: number;
  startsAt: Date;
  durationMin: number;
  procedureNumber: number;
  status: string;
  courseId: number;
  patient: PatientRow | null;
  course: { name: string; totalProcedures: number } | null;
  room: { id: number; name: string } | null;
  device: { id: number; name: string; code: string } | null;
};

function shortName(p: PatientRow): string {
  const initials = [p.firstName, p.middleName]
    .filter((s): s is string => !!s)
    .map((s) => `${s[0]}.`)
    .join(' ');
  return `${p.lastName} ${initials}`.trim();
}

const fullName = (p: PatientRow) => [p.lastName, p.firstName, p.middleName].filter(Boolean).join(' ');

const hhmm = (d: Date) => d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

@Injectable()
export class ScheduleService {
  // ---------- чтение ----------

  /** Все записи за период + кабинеты. Период необязателен (без него вернётся всё). */
  async list(fromIso?: string, toIso?: string): Promise<ScheduleDto> {
    const from = fromIso ? this.parseDate(fromIso, 'from') : null;
    const to = toIso ? this.parseDate(toIso, 'to') : null;

    const [rows, rooms, sessions] = await Promise.all([
      db.orm.public.Appointment.where((a) => a.status.in([...VISIBLE]))
        .include('patient')
        .include('course')
        .include('room')
        .include('device')
        .orderBy((a) => a.startsAt.asc())
        .all(),
      db.orm.public.Room.orderBy((r) => r.name.asc()).all(),
      db.orm.public.Session.where((s) => s.status.in([...ACTIVE_SESSION])).all(),
    ]);

    // Период отбираем здесь, а не в запросе: данных в демо немного, а код проще и надёжнее.
    const inRange = rows.filter((a) => {
      const t = a.startsAt.getTime();
      return (!from || t >= from.getTime()) && (!to || t < to.getTime());
    });
    const sessionByAppointment = new Map<number, string>();
    for (const s of sessions) sessionByAppointment.set(s.appointmentId, s.status);

    return {
      appointments: inRange.map((a) => this.toDto(a, sessionByAppointment.get(a.id) ?? null)),
      rooms: rooms.map((r) => ({ id: r.id, name: r.name })),
    };
  }

  /** Всё, что нужно окну «Записать на процедуру». */
  async options(): Promise<FormOptionsDto> {
    const [patients, courses, counted, devices, rooms] = await Promise.all([
      db.orm.public.Patient.orderBy((p) => p.lastName.asc()).all(),
      db.orm.public.Course.where({ status: 'ACTIVE' }).all(),
      db.orm.public.Appointment.where((a) => a.status.in([...COUNTED])).all(),
      db.orm.public.Device.orderBy((d) => d.code.asc()).all(),
      db.orm.public.Room.orderBy((r) => r.name.asc()).all(),
    ]);

    const booked = new Map<number, number>();
    for (const a of counted) {
      if (isStale(a)) continue; // просроченная запись номер процедуры не занимает
      booked.set(a.courseId, (booked.get(a.courseId) ?? 0) + 1);
    }
    const limits = await getLimits();

    const options: PatientOptionDto[] = [];
    for (const p of patients) {
      for (const c of courses.filter((c) => c.patientId === p.id)) {
        const used = booked.get(c.id) ?? 0;
        if (used >= c.totalProcedures) continue; // курс уже полностью записан
        options.push({
          patientId: p.id,
          fullName: fullName(p),
          shortName: shortName(p),
          courseId: c.id,
          courseName: c.name,
          procedureNumber: used + 1,
          totalProcedures: c.totalProcedures,
          durationMin: c.durationMin,
        });
      }
    }

    return {
      patients: options,
      rooms: rooms.map((r) => ({ id: r.id, name: r.name })),
      devices: devices.map((d) => ({ id: d.id, name: d.name, code: d.code, roomId: d.roomId })),
      limits: { minDurationMin: limits.minDurationMin, maxDurationMin: limits.maxDurationMin },
    };
  }

  // ---------- запись / перенос / отмена ----------

  async create(dto: CreateScheduleDto): Promise<AppointmentDto> {
    if (!dto.patientId) throw new BadRequestException('Выберите пациента');
    if (!dto.roomId) throw new BadRequestException('Выберите кабинет');
    const startsAt = this.parseDate(dto.startsAt, 'startsAt');

    const patient = await db.orm.public.Patient.where({ id: dto.patientId }).first();
    if (!patient) throw new NotFoundException('Пациент не найден');

    const course = await this.pickCourse(dto.patientId, dto.courseId);
    const durationMin = await this.checkDuration(dto.durationMin ?? course.durationMin);

    const used = (
      await db.orm.public.Appointment.where({ courseId: course.id })
        .where((a) => a.status.in([...COUNTED]))
        .all()
    ).filter((a) => !isStale(a)); // просроченные записи («не пришёл») в счёт курса не идут
    if (used.length >= course.totalProcedures) {
      throw new ConflictException('Все процедуры этого курса уже назначены');
    }

    const deviceId = dto.deviceId ?? null;
    await this.assertRefs(dto.roomId, deviceId);
    this.assertNotPast(startsAt, durationMin);
    await this.assertNoConflicts({ startsAt, durationMin, patientId: patient.id, deviceId });

    const created = await db.orm.public.Appointment.create({
      patientId: patient.id,
      courseId: course.id,
      roomId: dto.roomId,
      deviceId,
      startsAt,
      durationMin,
      procedureNumber: used.length + 1,
      status: 'SCHEDULED',
    });
    // Пациента перезаписали: старые просроченные записи этого курса помечаем «Пропущено» и освобождаем аппарат
    await this.markMissed(course.id, created.id);
    await this.renumber(course.id);
    return this.getDto(created.id);
  }

  async update(id: number, dto: UpdateScheduleDto): Promise<AppointmentDto> {
    const appt = await this.getRow(id);
    if (appt.status !== 'SCHEDULED' && appt.status !== 'MISSED') {
      throw new ConflictException('Изменить можно только запланированную или пропущенную запись');
    }

    const startsAt = dto.startsAt !== undefined ? this.parseDate(dto.startsAt, 'startsAt') : appt.startsAt;
    const durationMin = await this.checkDuration(dto.durationMin ?? appt.durationMin);
    const roomId = dto.roomId ?? appt.roomId;
    const deviceId = dto.deviceId === undefined ? appt.deviceId : dto.deviceId;

    await this.assertRefs(roomId, deviceId);
    this.assertNotPast(startsAt, durationMin);
    await this.assertNoConflicts({
      startsAt,
      durationMin,
      patientId: appt.patientId,
      deviceId,
      excludeId: id,
    });

    await this.releaseWaiting(id); // прежняя «заготовка» процедуры на старом аппарате больше не нужна
    await db.orm.public.Appointment.where({ id }).update({
      startsAt,
      durationMin,
      roomId,
      deviceId,
      ...(appt.status === 'MISSED' ? { status: 'SCHEDULED' as const } : {}), // перезаписали пропущенную
    });
    await this.renumber(appt.courseId);
    return this.getDto(id);
  }

  /** Отмена: запись исчезает из календаря, в курс не засчитывается, номера остальных процедур пересчитываются. */
  async cancel(id: number): Promise<AppointmentDto> {
    const appt = await this.getRow(id);
    if (appt.status === 'IN_PROGRESS') {
      throw new ConflictException('Процедура уже идёт — остановите её на странице «Устройства»');
    }
    if (appt.status !== 'SCHEDULED') {
      throw new ConflictException('Отменить можно только запланированную запись');
    }
    await this.releaseWaiting(id);
    await db.orm.public.Appointment.where({ id }).update({ status: 'CANCELED' });
    await this.renumber(appt.courseId);
    return this.getDto(id);
  }

  // ---------- внутренние помощники ----------

  private parseDate(value: string | undefined, field: string): Date {
    const d = new Date(value ?? '');
    if (!value || Number.isNaN(d.getTime())) throw new BadRequestException(`Неверная дата (${field})`);
    return d;
  }

  /** Длительность записи должна укладываться в пределы из «Настройки → Устройства» — иначе процедуру не запустить. */
  private async checkDuration(min: number): Promise<number> {
    const l = await getLimits();
    if (!Number.isInteger(min) || min < l.minDurationMin || min > l.maxDurationMin) {
      throw new BadRequestException(
        `Длительность процедуры — от ${l.minDurationMin} до ${l.maxDurationMin} мин (пределы задаются в «Настройки → Устройства»)`,
      );
    }
    return min;
  }

  /** Удаляем «заготовки» процедур записи, которые так и не запускались, — они держали аппарат за пациентом. */
  private async releaseWaiting(appointmentId: number) {
    const rows = await db.orm.public.Session.where({ appointmentId })
      .where((s) => s.status.in([...PRE_START]))
      .all();
    for (const s of rows) await db.orm.public.Session.where({ id: s.id }).delete();
  }

  /** Просроченные записи курса → «Пропущено», аппарат освобождается. */
  private async markMissed(courseId: number, exceptId: number) {
    const rows = await db.orm.public.Appointment.where({ courseId }).where({ status: 'SCHEDULED' }).all();
    for (const a of rows) {
      if (a.id === exceptId || !isStale(a)) continue;
      await this.releaseWaiting(a.id);
      await db.orm.public.Appointment.where({ id: a.id }).update({ status: 'MISSED', deviceId: null });
    }
  }

  private assertNotPast(startsAt: Date, durationMin: number) {
    if (startsAt.getTime() + durationMin * 60000 <= Date.now()) {
      throw new BadRequestException('Нельзя записать на время, которое уже прошло');
    }
  }

  private async assertRefs(roomId: number, deviceId: number | null) {
    if (!(await db.orm.public.Room.where({ id: roomId }).first())) throw new NotFoundException('Кабинет не найден');
    if (deviceId !== null && !(await db.orm.public.Device.where({ id: deviceId }).first())) {
      throw new NotFoundException('Аппарат не найден');
    }
  }

  /** Пациент не может быть в двух местах сразу, а у аппарата не может быть двух пациентов одновременно. */
  private async assertNoConflicts(p: {
    startsAt: Date;
    durationMin: number;
    patientId: number;
    deviceId: number | null;
    excludeId?: number;
  }) {
    const open = await db.orm.public.Appointment.where((a) => a.status.in([...OPEN]))
      .include('patient')
      .include('device')
      .all();
    const start = p.startsAt.getTime();
    const end = start + p.durationMin * 60000;
    for (const o of open) {
      if (o.id === p.excludeId) continue;
      const os = o.startsAt.getTime();
      const oe = os + o.durationMin * 60000;
      if (os >= end || oe <= start) continue; // по времени не пересекаются
      if (o.patientId === p.patientId) {
        throw new ConflictException(`У пациента уже есть запись на это время (${hhmm(o.startsAt)})`);
      }
      if (p.deviceId !== null && o.deviceId === p.deviceId) {
        const who = o.patient ? ` — пациент ${shortName(o.patient)}` : '';
        throw new ConflictException(`Аппарат ${o.device?.code ?? ''} в это время занят${who}`);
      }
    }
  }

  private async pickCourse(patientId: number, courseId?: number) {
    if (courseId) {
      const c = await db.orm.public.Course.where({ id: courseId }).first();
      if (!c || c.patientId !== patientId) throw new NotFoundException('Курс не найден');
      if (c.status !== 'ACTIVE') throw new ConflictException('Этот курс уже завершён или отменён');
      return c;
    }
    const active = await db.orm.public.Course.where({ patientId }).where({ status: 'ACTIVE' }).all();
    if (active.length === 0) throw new ConflictException('У пациента нет активного курса процедур');
    if (active.length > 1) throw new BadRequestException('У пациента несколько курсов — выберите нужный');
    return active[0]!;
  }

  /** Номера процедур в курсе всегда идут по порядку дат: 1, 2, 3 ... (после переноса и отмены тоже). */
  private async renumber(courseId: number) {
    const rows = await db.orm.public.Appointment.where({ courseId })
      .where((a) => a.status.in([...COUNTED]))
      .orderBy((a) => a.startsAt.asc())
      .all();
    let n = 1;
    for (const r of rows) {
      if (isStale(r)) continue;
      if (r.procedureNumber !== n) {
        await db.orm.public.Appointment.where({ id: r.id }).update({ procedureNumber: n });
      }
      n += 1;
    }
  }

  private async getRow(id: number) {
    const a = await db.orm.public.Appointment.where({ id }).first();
    if (!a) throw new NotFoundException(`Запись #${id} не найдена`);
    return a;
  }

  private async getDto(id: number): Promise<AppointmentDto> {
    const a = await db.orm.public.Appointment.where({ id })
      .include('patient')
      .include('course')
      .include('room')
      .include('device')
      .first();
    if (!a) throw new NotFoundException(`Запись #${id} не найдена`);
    const session = await db.orm.public.Session.where({ appointmentId: id })
      .where((s) => s.status.in([...ACTIVE_SESSION]))
      .first();
    return this.toDto(a, session?.status ?? null);
  }

  private toDto(a: ApptRow, sessionStatus: string | null): AppointmentDto {
    const endsAt = a.startsAt.getTime() + a.durationMin * 60000;
    // Запись прошла, а процедура так и не началась — показываем как «Пропущено»
    const status = (a.status === 'SCHEDULED' && endsAt < Date.now() ? 'MISSED' : a.status) as AppointmentStatus;
    return {
      id: a.id,
      startsAt: a.startsAt.toISOString(),
      durationMin: a.durationMin,
      status,
      procedureNumber: a.procedureNumber,
      totalProcedures: a.course?.totalProcedures ?? 0,
      patient: {
        id: a.patient?.id ?? 0,
        shortName: a.patient ? shortName(a.patient) : '—',
        fullName: a.patient ? fullName(a.patient) : '—',
      },
      courseId: a.courseId,
      courseName: a.course?.name ?? 'Электрофорез',
      room: { id: a.room?.id ?? 0, name: a.room?.name ?? '—' },
      device: a.device ? { id: a.device.id, name: a.device.name, code: a.device.code } : null,
      sessionStatus,
    };
  }
}
